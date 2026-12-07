import { beforeEach, describe, expect, it } from 'vitest';
import {
  textContent,
  type OutlineDocument,
} from '../../src/model/document';
import { indentNode, outdentNode } from '../../src/model/operations';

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
          {
            id: 'a2',
            content: textContent('A2'),
            children: [
              { id: 'a2i', content: textContent('A2i'), children: [] },
            ],
          },
          { id: 'a3', content: textContent('A3'), children: [] },
        ],
      },
      { id: 'b', content: textContent('B'), children: [] },
    ],
  };
  original = structuredClone(document);
});

describe('indentation', () => {
  it('moves a complete subtree beneath its immediately preceding sibling', () => {
    const result = indentNode(document, 'a2');
    const children = result.document.items[0].children;

    expect(children.map((item) => item.id)).toEqual(['a1', 'a3']);
    expect(children[0].children.map((item) => item.id)).toEqual(['a1i', 'a2']);
    expect(children[0].children[1]).toBe(document.items[0].children[1]);
    expect(children[0].children[1].children[0].id).toBe('a2i');
    expect(children[0].children[1].content).toEqual(textContent('A2'));
    expect(result.document.items[1]).toBe(document.items[1]);
    expect(result.focusId).toBe('a2');
    expect(result.changed).toBe(true);
    expect(document).toEqual(original);
  });

  it('appends a root item beneath the preceding root without losing existing children', () => {
    const result = indentNode(document, 'b');

    expect(result.document.items).toHaveLength(1);
    expect(result.document.items[0].children.map((item) => item.id)).toEqual([
      'a1',
      'a2',
      'a3',
      'b',
    ]);
    expect(document).toEqual(original);
  });

  it('is a no-op for a first sibling at either depth', () => {
    expect(indentNode(document, 'a')).toEqual({
      document,
      focusId: 'a',
      changed: false,
    });
    expect(indentNode(document, 'a1')).toEqual({
      document,
      focusId: 'a1',
      changed: false,
    });
  });
});

describe('outdentation', () => {
  it('moves a complete subtree immediately after its former parent', () => {
    const result = outdentNode(document, 'a2');

    expect(result.document.items.map((item) => item.id)).toEqual(['a', 'a2', 'b']);
    expect(result.document.items[0].children.map((item) => item.id)).toEqual([
      'a1',
      'a3',
    ]);
    expect(result.document.items[1]).toBe(document.items[0].children[1]);
    expect(result.document.items[1].children[0].id).toBe('a2i');
    expect(result.document.items[2]).toBe(document.items[1]);
    expect(result.focusId).toBe('a2');
    expect(result.changed).toBe(true);
    expect(document).toEqual(original);
  });

  it('outdents one level at a time and leaves other siblings in place', () => {
    const result = outdentNode(document, 'a1i');

    expect(result.document.items).toHaveLength(2);
    expect(result.document.items[0].children.map((item) => item.id)).toEqual([
      'a1',
      'a1i',
      'a2',
      'a3',
    ]);
    expect(result.document.items[0].children[0].children).toEqual([]);
    expect(result.document.items[1]).toBe(document.items[1]);
    expect(document).toEqual(original);
  });

  it('is a no-op for root-level items', () => {
    expect(outdentNode(document, 'a')).toEqual({
      document,
      focusId: 'a',
      changed: false,
    });
    expect(outdentNode(document, 'b')).toEqual({
      document,
      focusId: 'b',
      changed: false,
    });
  });
});
