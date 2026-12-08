import { describe, expect, it } from 'vitest';
import type {
  InlineSegment,
  OutlineDocument,
  OutlineNode,
} from '../../src/model/document';
import {
  exportFilenameForTitle,
  importedDocumentTitle,
  parseMarkdownItems,
  serializeDocumentToMarkdown,
} from '../../src/model/markdown';

function segmentText(value: string): InlineSegment[] {
  return [{ type: 'text', text: value }];
}

function reference(id: string): InlineSegment {
  return { type: 'reference', targetDocumentId: id };
}

function node(
  id: string,
  content: InlineSegment[],
  children: OutlineNode[] = [],
): OutlineNode {
  return { id, content, children };
}

function shape(items: OutlineNode[]): unknown {
  return items.map((item) => ({
    content: item.content,
    children: shape(item.children),
  }));
}

function documentTitles(
  titles: readonly string[],
): OutlineDocument[] {
  return titles.map((title) => ({ id: title.toLowerCase(), title, items: [] }));
}

describe('markdown export filename', () => {
  it('appends the markdown extension to a plain title', () => {
    expect(exportFilenameForTitle('Roadmap')).toBe('Roadmap.md');
  });

  it('replaces filename-hostile characters with dashes', () => {
    expect(exportFilenameForTitle('Q4/road \\ plan')).toBe(
      'Q4-road - plan.md',
    );
    expect(exportFilenameForTitle('chime\u0007bell')).toBe('chime-bell.md');
    expect(exportFilenameForTitle('delete\u007f')).toBe('delete-.md');
  });

  it('never yields an empty title portion', () => {
    expect(exportFilenameForTitle('///')).toBe('---.md');
    expect(exportFilenameForTitle('/\\/')).toBe('---.md');
  });
});

describe('markdown serialization', () => {
  it('emits nested bullets with two-space indents in sibling order', () => {
    const document: OutlineDocument = {
      id: 'doc',
      title: 'Doc',
      items: [
        node('a', segmentText('First'), [
          node('ab', segmentText('Nested'), [
            node('abb', segmentText('Deep')),
          ]),
        ]),
        node('b', segmentText('')),
        node('c', segmentText('Third')),
      ],
    };

    expect(serializeDocumentToMarkdown(document, [])).toBe(
      ['- First', '  - Nested', '    - Deep', '-', '- Third'].join('\n'),
    );
  });

  it('writes references as the target document display title', () => {
    const documents = documentTitles(['Alpha notes', 'Beta']);
    const document: OutlineDocument = {
      id: 'doc',
      title: 'Doc',
      items: [
        node('a', [
          { type: 'text', text: 'See ' },
          reference('alpha notes'),
          { type: 'text', text: ' and ' },
          reference('beta'),
          { type: 'text', text: ' notes' },
        ]),
      ],
    };

    expect(serializeDocumentToMarkdown(document, documents)).toBe(
      '- See @Alpha notes and @Beta notes',
    );
  });

  it('leaves markdown inline markers untouched without trailing whitespace', () => {
    const document: OutlineDocument = {
      id: 'doc',
      title: 'Doc',
      items: [
        node('a', segmentText('**bold** and [a link](https://example.com) ')),
      ],
    };

    expect(serializeDocumentToMarkdown(document, [])).toBe(
      '- **bold** and [a link](https://example.com)',
    );
  });
});

describe('markdown structural parsing', () => {
  it('nests bullets by relative indent regardless of marker or width', () => {
    const items = parseMarkdownItems(
      ['- One', '    * Two', '  + Three', '2. Ordered'].join('\n'),
      [],
    );

    expect(shape(items)).toEqual([
      {
        content: segmentText('One'),
        children: [
          { content: segmentText('Two'), children: [] },
          { content: segmentText('Three'), children: [] },
        ],
      },
      { content: segmentText('Ordered'), children: [] },
    ]);
  });

  it('nests headings under the nearest shallower heading, collapsing level skips', () => {
    const items = parseMarkdownItems(
      ['# Alpha', '### Beta', '## Gamma', '# Delta'].join('\n'),
      [],
    );

    expect(shape(items)).toEqual([
      {
        content: segmentText('Alpha'),
        children: [
          { content: segmentText('Beta'), children: [] },
          { content: segmentText('Gamma'), children: [] },
        ],
      },
      { content: segmentText('Delta'), children: [] },
    ]);
  });

  it('imports plain lines as root items and drops blank lines', () => {
    const items = parseMarkdownItems(
      ['First line', '', '   ', 'Second line'].join('\n'),
      [],
    );

    expect(shape(items)).toEqual([
      { content: segmentText('First line'), children: [] },
      { content: segmentText('Second line'), children: [] },
    ]);
  });

  it('handles mixed dialects through one relative stack', () => {
    const items = parseMarkdownItems(
      ['Intro', '# Heading', '- bullet', '  - nested'].join('\n'),
      [],
    );

    expect(shape(items)).toEqual([
      { content: segmentText('Intro'), children: [] },
      { content: segmentText('Heading'), children: [] },
      {
        content: segmentText('bullet'),
        children: [{ content: segmentText('nested'), children: [] }],
      },
    ]);
  });

  it('keeps bullet nesting across dropped blank lines', () => {
    const items = parseMarkdownItems('- a\n\n  - b\n', []);

    expect(shape(items)).toEqual([
      {
        content: segmentText('a'),
        children: [{ content: segmentText('b'), children: [] }],
      },
    ]);
  });

  it('counts a tab as one indent unit', () => {
    const items = parseMarkdownItems('\t- Tabbed\n  - Spaced', []);

    expect(shape(items)).toEqual([
      {
        content: segmentText('Tabbed'),
        children: [{ content: segmentText('Spaced'), children: [] }],
      },
    ]);
  });

  it('yields one empty item for files with nothing importable', () => {
    expect(shape(parseMarkdownItems('', []))).toEqual([
      { content: segmentText(''), children: [] },
    ]);
    expect(shape(parseMarkdownItems('   \n\n', []))).toEqual([
      { content: segmentText(''), children: [] },
    ]);
  });
});

describe('markdown reference resolution', () => {
  it('matches titles case-insensitively with normalization', () => {
    const items = parseMarkdownItems('- @security NOTES', documentTitles(['Security Notes']));

    expect(items[0].content).toEqual([reference('security notes')]);
  });

  it('leaves unmatched tokens as literal text', () => {
    const items = parseMarkdownItems('- @todo today', documentTitles(['Security Notes']));

    expect(items[0].content).toEqual(segmentText('@todo today'));
  });

  it('resolves multiple tokens in one item', () => {
    const items = parseMarkdownItems(
      '- See @Alpha notes and @Beta',
      documentTitles(['Alpha', 'Beta']),
    );

    expect(items[0].content).toEqual([
      { type: 'text', text: 'See ' },
      reference('alpha'),
      { type: 'text', text: ' notes and ' },
      reference('beta'),
    ]);
  });

  it('only ever creates references to existing documents', () => {
    const items = parseMarkdownItems(
      '- @Alpha and @Missing',
      documentTitles(['Alpha']),
    );

    expect(items[0].content).toEqual([
      reference('alpha'),
      { type: 'text', text: ' and @Missing' },
    ]);
  });

  it('round-trips references that share a line with literal text', () => {
    const documents = documentTitles(['Alpha']);
    const exported = serializeDocumentToMarkdown(
      {
        id: 'doc',
        title: 'Doc',
        items: [
          node('a', [
            { type: 'text', text: 'See ' },
            reference('alpha'),
            { type: 'text', text: ' notes' },
          ]),
        ],
      },
      documents,
    );

    expect(exported).toBe('- See @Alpha notes');
    expect(shape(parseMarkdownItems(exported, documents))).toEqual([
      {
        content: [
          { type: 'text', text: 'See ' },
          reference('alpha'),
          { type: 'text', text: ' notes' },
        ],
        children: [],
      },
    ]);
  });
});

describe('imported document title', () => {
  it('strips the final extension and trims', () => {
    expect(importedDocumentTitle('Roadmap.md', [])).toBe('Roadmap');
    expect(importedDocumentTitle(' archive.tar.md ', [])).toBe('archive.tar');
    expect(importedDocumentTitle('notes', [])).toBe('notes');
  });

  it('numbers case-insensitive collisions past existing titles', () => {
    expect(importedDocumentTitle('Roadmap.md', documentTitles(['roadmap']))).toBe(
      'Roadmap 2',
    );
    expect(
      importedDocumentTitle('Roadmap.md', documentTitles(['Roadmap', 'roadmap 2'])),
    ).toBe('Roadmap 3');
  });

  it('falls back to the default title rule when the filename is unusable', () => {
    expect(importedDocumentTitle('', [])).toBe('Untitled document');
    expect(importedDocumentTitle('   ', [])).toBe('Untitled document');
    expect(importedDocumentTitle('.md', documentTitles(['Untitled document']))).toBe(
      'Untitled document 2',
    );
  });
});
