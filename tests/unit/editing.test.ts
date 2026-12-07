import { beforeEach, describe, expect, it } from 'vitest';
import {
  createEmptyDocument,
  textContent,
  type InlineSegment,
  type OutlineDocument,
} from '../../src/model/document';
import {
  deleteEmptyLeaf,
  insertSiblingAfter,
  updateNodeContent,
  updateNodeText,
} from '../../src/model/operations';

let document: OutlineDocument;
let original: OutlineDocument;

beforeEach(() => {
  document = {
    id: 'document',
    title: 'Document',
    items: [
      {
        id: 'a',
        content: textContent('A'),
        children: [
          {
            id: 'a1',
            content: textContent('A1'),
            children: [
              { id: 'a1i', content: textContent('A1i'), children: [] },
            ],
          },
        ],
      },
      {
        id: 'b',
        content: textContent('B'),
        children: [{ id: 'b1', content: textContent(''), children: [] }],
      },
      { id: 'c', content: textContent('C'), children: [] },
    ],
  };
  original = structuredClone(document);
});

describe('structured content editing', () => {
  it('immutably updates text without moving the node or its descendants', () => {
    const result = updateNodeText(document, 'a1', 'Updated');

    expect(result.changed).toBe(true);
    expect(result.focusId).toBe('a1');
    expect(result.document.items[0].children[0]).toMatchObject({
      id: 'a1',
      content: textContent('Updated'),
      children: [{ id: 'a1i', content: textContent('A1i'), children: [] }],
    });
    expect(result.document.items[0].children[0].children[0]).toBe(
      document.items[0].children[0].children[0],
    );
    expect(document).toEqual(original);
  });

  it('updates mixed text and reference segments without flattening them', () => {
    const content: InlineSegment[] = [
      { type: 'text', text: 'Before ' },
      { type: 'reference', targetDocumentId: 'target' },
      { type: 'text', text: ' after' },
    ];
    const result = updateNodeContent(document, 'a1', content);

    expect(result.document.items[0].children[0].content).toEqual(content);
    expect(result.document.items[0].children[0].children).toBe(
      document.items[0].children[0].children,
    );
    expect(document).toEqual(original);
  });

  it('returns unchanged state for missing IDs and identical content', () => {
    expect(updateNodeText(document, 'missing', 'Text').document).toBe(document);
    expect(updateNodeText(document, 'a', 'A').document).toBe(document);
    expect(
      updateNodeContent(document, 'a', textContent('A')).document,
    ).toBe(document);
  });
});

describe('sibling insertion', () => {
  it('inserts after a complete subtree at the same level', () => {
    const result = insertSiblingAfter(document, 'a', {
      id: 'new',
      content: textContent(''),
      children: [],
    });

    expect(result.document.items.map((item) => item.id)).toEqual([
      'a',
      'new',
      'b',
      'c',
    ]);
    expect(result.document.items[0].children).toBe(document.items[0].children);
    expect(result.focusId).toBe('new');
    expect(result.changed).toBe(true);
    expect(document).toEqual(original);
  });

  it('inserts after a nested item within its own sibling array', () => {
    const result = insertSiblingAfter(document, 'a1', {
      id: 'new-child',
      content: textContent(''),
      children: [],
    });

    expect(result.document.items[0].children.map((item) => item.id)).toEqual([
      'a1',
      'new-child',
    ]);
    expect(result.document.items[0].children[0].children[0].id).toBe('a1i');
    expect(document).toEqual(original);
  });
});

describe('empty-leaf deletion', () => {
  it('deletes an empty leaf and focuses the previous visible item', () => {
    const result = deleteEmptyLeaf(document, 'b1');

    expect(result.document.items[1].children).toEqual([]);
    expect(result.focusId).toBe('b');
    expect(result.changed).toBe(true);
    expect(document).toEqual(original);
  });

  it('focuses the following item when no previous item exists', () => {
    const onlyFirst: OutlineDocument = {
      id: 'document',
      title: 'Document',
      items: [
        { id: 'first', content: textContent(''), children: [] },
        { id: 'second', content: textContent('Second'), children: [] },
      ],
    };
    const result = deleteEmptyLeaf(onlyFirst, 'first');

    expect(result.document.items.map((item) => item.id)).toEqual(['second']);
    expect(result.focusId).toBe('second');
  });

  it('does not delete an empty parent or a non-empty leaf', () => {
    const parentResult = deleteEmptyLeaf(document, 'a');
    document.items[0].content = textContent('');
    const emptyParentResult = deleteEmptyLeaf(document, 'a');

    expect(parentResult.document).toBe(document);
    expect(parentResult.changed).toBe(false);
    expect(emptyParentResult.document).toBe(document);
    expect(emptyParentResult.changed).toBe(false);
  });

  it('treats a reference as non-empty content', () => {
    const referenceOnly = createEmptyDocument('Document', 'document', 'item');
    referenceOnly.items[0].content = [
      { type: 'reference', targetDocumentId: 'target' },
    ];

    const result = deleteEmptyLeaf(referenceOnly, 'item');

    expect(result.document).toBe(referenceOnly);
    expect(result.changed).toBe(false);
    expect(result.focusId).toBe('item');
  });

  it('allows the final leaf to be removed without inventing a focus target', () => {
    const empty = createEmptyDocument('Document', 'document', 'only');
    const result = deleteEmptyLeaf(empty, 'only');

    expect(result.document.items).toEqual([]);
    expect(result.focusId).toBeNull();
  });
});
