import { beforeEach, describe, expect, it } from 'vitest';
import type { OutlineDocument } from '../../src/model/document';
import {
  deleteEmptyLeaf,
  insertSiblingAfter,
  updateNodeText,
} from '../../src/model/operations';

let document: OutlineDocument;
let original: OutlineDocument;

beforeEach(() => {
  document = {
    version: 1,
    items: [
      {
        id: 'a',
        text: 'A',
        children: [
          {
            id: 'a1',
            text: 'A1',
            children: [{ id: 'a1i', text: 'A1i', children: [] }],
          },
        ],
      },
      {
        id: 'b',
        text: 'B',
        children: [{ id: 'b1', text: '', children: [] }],
      },
      { id: 'c', text: 'C', children: [] },
    ],
  };
  original = structuredClone(document);
});

describe('text editing', () => {
  it('immutably updates text without moving the node or its descendants', () => {
    const result = updateNodeText(document, 'a1', 'Updated');

    expect(result.changed).toBe(true);
    expect(result.focusId).toBe('a1');
    expect(result.document.items[0].children[0]).toMatchObject({
      id: 'a1',
      text: 'Updated',
      children: [{ id: 'a1i', text: 'A1i', children: [] }],
    });
    expect(result.document.items[0].children[0].children[0]).toBe(
      document.items[0].children[0].children[0],
    );
    expect(document).toEqual(original);
  });

  it('returns unchanged state for missing IDs and identical text', () => {
    expect(updateNodeText(document, 'missing', 'Text').document).toBe(document);
    expect(updateNodeText(document, 'a', 'A').document).toBe(document);
  });
});

describe('sibling insertion', () => {
  it('inserts after a complete subtree at the same level', () => {
    const result = insertSiblingAfter(document, 'a', {
      id: 'new',
      text: '',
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
      text: '',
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
      version: 1,
      items: [
        { id: 'first', text: '', children: [] },
        { id: 'second', text: 'Second', children: [] },
      ],
    };
    const result = deleteEmptyLeaf(onlyFirst, 'first');

    expect(result.document.items.map((item) => item.id)).toEqual(['second']);
    expect(result.focusId).toBe('second');
  });

  it('does not delete an empty parent or a non-empty leaf', () => {
    const parentResult = deleteEmptyLeaf(document, 'a');
    document.items[0].text = '';
    const emptyParentResult = deleteEmptyLeaf(document, 'a');

    expect(parentResult.document).toBe(document);
    expect(parentResult.changed).toBe(false);
    expect(emptyParentResult.document).toBe(document);
    expect(emptyParentResult.changed).toBe(false);
  });

  it('allows the final leaf to be removed without inventing a focus target', () => {
    const result = deleteEmptyLeaf(createEmpty(), 'only');

    expect(result.document.items).toEqual([]);
    expect(result.focusId).toBeNull();
  });
});

function createEmpty(): OutlineDocument {
  return {
    version: 1,
    items: [{ id: 'only', text: '', children: [] }],
  };
}
