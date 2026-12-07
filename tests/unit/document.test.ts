import { describe, expect, it } from 'vitest';
import {
  createEmptyDocument,
  createEmptyLibrary,
  createNode,
  DEFAULT_DOCUMENT_TITLE,
  getDocumentTitleError,
  LIBRARY_VERSION,
  migrateLegacyDocument,
  nextDefaultDocumentTitle,
  normalizeDocumentTitle,
  textContent,
  validateLegacyDocument,
  validateLibrary,
  type DocumentLibrary,
} from '../../src/model/document';

function libraryFixture(): DocumentLibrary {
  return {
    version: LIBRARY_VERSION,
    documents: [
      {
        id: 'one',
        title: 'First document',
        items: [
          {
            id: 'parent',
            content: [
              { type: 'text', text: 'See ' },
              { type: 'reference', targetDocumentId: 'two' },
            ],
            children: [
              {
                id: 'child',
                content: textContent('Child'),
                children: [],
              },
            ],
          },
        ],
      },
      { id: 'two', title: 'Second document', items: [] },
    ],
    activeDocumentId: 'two',
  };
}

describe('document libraries', () => {
  it('creates nodes and a fresh library with stable IDs and one empty item', () => {
    const first = createNode('First');
    const second = createNode('Second');

    expect(first).toMatchObject({ content: textContent('First'), children: [] });
    expect(first.id).not.toBe(second.id);
    expect(first.id).toMatch(/^[0-9a-f-]{36}$/);

    const document = createEmptyDocument('Notes', 'document-id', 'item-id');
    expect(document).toEqual({
      id: 'document-id',
      title: 'Notes',
      items: [{ id: 'item-id', content: textContent(''), children: [] }],
    });

    const library = createEmptyLibrary();
    expect(library.version).toBe(2);
    expect(library.documents).toHaveLength(1);
    expect(library.documents[0].title).toBe(DEFAULT_DOCUMENT_TITLE);
    expect(library.activeDocumentId).toBe(library.documents[0].id);
  });

  it('validates and deeply clones documents, inline segments, and references', () => {
    const stored = libraryFixture();
    const restored = validateLibrary(stored);

    expect(restored).toEqual(stored);
    expect(restored).not.toBe(stored);
    expect(restored.documents[0]).not.toBe(stored.documents[0]);
    expect(restored.documents[0].items[0]).not.toBe(stored.documents[0].items[0]);
    expect(restored.documents[0].items[0].content[0]).not.toBe(
      stored.documents[0].items[0].content[0],
    );
  });

  it('allows zero-item documents and reference-free empty items', () => {
    const library = libraryFixture();
    library.documents[0].items = [
      { id: 'empty', content: [], children: [] },
      { id: 'empty-text', content: textContent(''), children: [] },
    ];

    expect(validateLibrary(library).documents[1].items).toEqual([]);
    expect(validateLibrary(library).documents[0].items).toHaveLength(2);
  });

  it.each([
    ['duplicate document IDs', (library: DocumentLibrary) => {
      library.documents[1].id = 'one';
    }],
    ['duplicate normalized titles', (library: DocumentLibrary) => {
      library.documents[1].title = '  first DOCUMENT ';
      library.documents[0].title = 'First document';
    }],
    ['an invalid active selection', (library: DocumentLibrary) => {
      library.activeDocumentId = 'missing';
    }],
    ['an empty active selection', (library: DocumentLibrary) => {
      library.activeDocumentId = '';
    }],
    ['a missing reference target', (library: DocumentLibrary) => {
      library.documents[0].items[0].content[1] = {
        type: 'reference',
        targetDocumentId: 'missing',
      };
    }],
    ['an unknown segment type', (library: DocumentLibrary) => {
      library.documents[0].items[0].content[0] = {
        type: 'unknown',
      } as never;
    }],
    ['malformed text', (library: DocumentLibrary) => {
      library.documents[0].items[0].content[0] = {
        type: 'text',
        text: 42,
      } as never;
    }],
    ['multiline text', (library: DocumentLibrary) => {
      library.documents[0].items[0].content[0] = {
        type: 'text',
        text: 'two\nlines',
      };
    }],
    ['a missing reference ID', (library: DocumentLibrary) => {
      library.documents[0].items[0].content[1] = {
        type: 'reference',
        targetDocumentId: '',
      };
    }],
    ['malformed content', (library: DocumentLibrary) => {
      library.documents[0].items[0].content = null as never;
    }],
  ])('rejects %s', (_description, invalidate) => {
    const library = libraryFixture();
    invalidate(library);
    expect(() => validateLibrary(library)).toThrow(/Invalid document library/);
  });

  it('rejects untrimmed, blank, and duplicate node data', () => {
    const untrimmed = libraryFixture();
    untrimmed.documents[0].title = ' First document ';
    expect(() => validateLibrary(untrimmed)).toThrow(/Invalid document library/);

    const blank = libraryFixture();
    blank.documents[0].title = '   ';
    expect(() => validateLibrary(blank)).toThrow(/Invalid document library/);

    const duplicateNode = libraryFixture();
    duplicateNode.documents[0].items.push(duplicateNode.documents[0].items[0]);
    expect(() => validateLibrary(duplicateNode)).toThrow(/Invalid document library/);
  });

  it('rejects cyclic restored data', () => {
    const library = libraryFixture();
    const node = library.documents[0].items[0];
    node.children = [node];

    expect(() => validateLibrary(library)).toThrow(/Invalid document library/);
  });
});

describe('document titles', () => {
  it('normalizes Unicode and case without changing display-title spacing', () => {
    expect(normalizeDocumentTitle('  ＦＯＯ  Bär  ')).toBe('foo  bär');
  });

  it('chooses the first available default title', () => {
    expect(nextDefaultDocumentTitle([])).toBe('Untitled document');
    expect(
      nextDefaultDocumentTitle([
        { title: 'untitled DOCUMENT' },
        { title: 'Untitled document 2' },
        { title: 'Untitled document 4' },
      ]),
    ).toBe('Untitled document 3');
  });

  it('validates blank and case-insensitively duplicate titles, excluding itself', () => {
    const documents = libraryFixture().documents;
    expect(getDocumentTitleError(' \t ', documents, 'one')).toBe('blank');
    expect(getDocumentTitleError(' second DOCUMENT ', documents, 'one')).toBe(
      'duplicate',
    );
    expect(getDocumentTitleError(' First document ', documents, 'one')).toBeNull();
    expect(getDocumentTitleError(' New title ', documents, 'one')).toBeNull();
  });
});

describe('version 1 document validation and migration', () => {
  it('retains strict legacy validation at the migration boundary', () => {
    const stored = {
      version: 1,
      items: [
        {
          id: 'parent',
          text: 'Parent',
          children: [{ id: 'child', text: 'Child', children: [] }],
        },
      ],
    };
    const restored = validateLegacyDocument(stored);

    expect(restored).toEqual(stored);
    expect(restored).not.toBe(stored);
    expect(restored.items[0]).not.toBe(stored.items[0]);
    expect(() =>
      validateLegacyDocument({
        version: 1,
        items: [{ id: 'bad', text: 'two\nlines', children: [] }],
      }),
    ).toThrow(/Invalid outline document/);
  });

  it('converts every legacy node without changing IDs, text, hierarchy, or order', () => {
    const legacy = {
      version: 1 as const,
      items: [
        {
          id: 'parent',
          text: 'Parent @ remains literal',
          children: [
            { id: 'first', text: 'First', children: [] },
            {
              id: 'second',
              text: '',
              children: [{ id: 'grandchild', text: 'Grandchild', children: [] }],
            },
          ],
        },
        { id: 'last', text: 'Last', children: [] },
      ],
    };
    const original = structuredClone(legacy);

    const library = migrateLegacyDocument(legacy, 'migrated-document');

    expect(library).toEqual({
      version: 2,
      documents: [
        {
          id: 'migrated-document',
          title: 'Untitled document',
          items: [
            {
              id: 'parent',
              content: textContent('Parent @ remains literal'),
              children: [
                { id: 'first', content: textContent('First'), children: [] },
                {
                  id: 'second',
                  content: textContent(''),
                  children: [
                    {
                      id: 'grandchild',
                      content: textContent('Grandchild'),
                      children: [],
                    },
                  ],
                },
              ],
            },
            { id: 'last', content: textContent('Last'), children: [] },
          ],
        },
      ],
      activeDocumentId: 'migrated-document',
    });
    expect(legacy).toEqual(original);
  });

  it('preserves a zero-item legacy outline', () => {
    const library = migrateLegacyDocument(
      { version: 1, items: [] },
      'empty-document',
    );

    expect(library.documents).toHaveLength(1);
    expect(library.documents[0].items).toEqual([]);
    expect(library.activeDocumentId).toBe('empty-document');
  });

  it('does not repeat migration when an existing library is validated again', () => {
    const migrated = migrateLegacyDocument(
      {
        version: 1,
        items: [{ id: 'item', text: 'Original', children: [] }],
      },
      'only-document',
    );
    migrated.documents[0].title = 'Renamed after migration';

    const restoredAgain = validateLibrary(validateLibrary(migrated));

    expect(restoredAgain.documents).toHaveLength(1);
    expect(restoredAgain.documents[0].title).toBe('Renamed after migration');
    expect(restoredAgain.activeDocumentId).toBe('only-document');
  });
});
