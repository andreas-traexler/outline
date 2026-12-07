import { beforeEach, describe, expect, it } from 'vitest';
import {
  textContent,
  type OutlineDocument,
} from '../../src/model/document';
import { reorderNode } from '../../src/model/operations';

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
          { id: 'a2', content: textContent('A2'), children: [] },
        ],
      },
      {
        id: 'b',
        content: textContent('B'),
        children: [
          { id: 'b1', content: textContent('B1'), children: [] },
          { id: 'b2', content: textContent('B2'), children: [] },
        ],
      },
      { id: 'c', content: textContent('C'), children: [] },
    ],
  };
  original = structuredClone(document);
});

describe('adjacent-sibling reordering', () => {
  it('moves a complete subtree upward without changing internal order or IDs', () => {
    const result = reorderNode(document, 'b', 'up');

    expect(result.document.items.map((item) => item.id)).toEqual(['b', 'a', 'c']);
    expect(result.document.items[0]).toBe(document.items[1]);
    expect(result.document.items[0].children.map((item) => item.id)).toEqual([
      'b1',
      'b2',
    ]);
    expect(result.document.items[0].children[0].content).toEqual(textContent('B1'));
    expect(result.document.items[1]).toBe(document.items[0]);
    expect(result.document.items[2]).toBe(document.items[2]);
    expect(result.focusId).toBe('b');
    expect(result.changed).toBe(true);
    expect(document).toEqual(original);
  });

  it('moves a complete subtree downward among the same siblings', () => {
    const result = reorderNode(document, 'a', 'down');

    expect(result.document.items.map((item) => item.id)).toEqual(['b', 'a', 'c']);
    expect(result.document.items[1]).toBe(document.items[0]);
    expect(result.document.items[1].children.map((item) => item.id)).toEqual([
      'a1',
      'a2',
    ]);
    expect(result.document.items[1].children[0].children[0].id).toBe('a1i');
    expect(document).toEqual(original);
  });

  it('reorders nested descendants without crossing into another branch', () => {
    const result = reorderNode(document, 'a1', 'down');

    expect(result.document.items.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(result.document.items[0].children.map((item) => item.id)).toEqual([
      'a2',
      'a1',
    ]);
    expect(result.document.items[0].children[1]).toBe(
      document.items[0].children[0],
    );
    expect(result.document.items[1]).toBe(document.items[1]);
  });

  it('changes nothing for first-up, last-down, or missing nodes', () => {
    expect(reorderNode(document, 'a', 'up')).toEqual({
      document,
      focusId: 'a',
      changed: false,
    });
    expect(reorderNode(document, 'c', 'down')).toEqual({
      document,
      focusId: 'c',
      changed: false,
    });
    expect(reorderNode(document, 'missing', 'up').document).toBe(document);
  });
});
