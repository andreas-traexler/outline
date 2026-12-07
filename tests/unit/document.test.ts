import { describe, expect, it } from 'vitest';
import {
  createEmptyDocument,
  createNode,
  DOCUMENT_VERSION,
  validateDocument,
} from '../../src/model/document';

describe('outline documents', () => {
  it('creates nodes with stable, unique IDs and editable text', () => {
    const first = createNode('First');
    const second = createNode('Second');

    expect(first).toMatchObject({ text: 'First', children: [] });
    expect(first.id).not.toBe(second.id);
    expect(first.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('initializes an empty document with one empty editable item', () => {
    expect(createEmptyDocument('only-item')).toEqual({
      version: DOCUMENT_VERSION,
      items: [{ id: 'only-item', text: '', children: [] }],
    });
  });

  it('validates and clones a restored nested document', () => {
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

    const restored = validateDocument(stored);
    expect(restored).toEqual(stored);
    expect(restored).not.toBe(stored);
    expect(restored.items[0]).not.toBe(stored.items[0]);
  });

  it.each([
    null,
    {},
    { version: 2, items: [] },
    { version: 1, items: {} },
    { version: 1, items: [{ id: '', text: '', children: [] }] },
    { version: 1, items: [{ id: 'a', text: 4, children: [] }] },
    { version: 1, items: [{ id: 'a', text: 'two\nlines', children: [] }] },
    { version: 1, items: [{ id: 'a', text: '', children: null }] },
    {
      version: 1,
      items: [
        { id: 'duplicate', text: '', children: [] },
        { id: 'duplicate', text: '', children: [] },
      ],
    },
  ])('rejects malformed restored data: %j', (stored) => {
    expect(() => validateDocument(stored)).toThrow(/Invalid outline document/);
  });

  it('rejects cyclic restored data', () => {
    const node: Record<string, unknown> = {
      id: 'cycle',
      text: '',
      children: [],
    };
    node.children = [node];

    expect(() => validateDocument({ version: 1, items: [node] })).toThrow(
      /Invalid outline document/,
    );
  });
});
