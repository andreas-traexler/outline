import { describe, expect, it } from 'vitest';
import {
  textContent,
  type InlineSegment,
  type OutlineDocument,
} from '../../src/model/document';
import {
  findReferenceTrigger,
  insertDocumentReference,
  matchReferenceTargets,
} from '../../src/model/references';

const documents: OutlineDocument[] = [
  { id: 'active', title: 'Active project', items: [] },
  { id: 'alpha', title: 'Alpha notes', items: [] },
  { id: 'beta', title: 'Project Alpha', items: [] },
  { id: 'punctuation', title: 'R&D / 東京 ✨', items: [] },
  { id: 'spaces', title: 'Quarterly planning notes', items: [] },
  { id: 'alphabet', title: 'Alphabet', items: [] },
];

describe('reference target matching', () => {
  it('excludes the active document and lists every other document for an empty query', () => {
    expect(
      matchReferenceTargets(documents, 'active', '').map((document) => document.id),
    ).toEqual(['alpha', 'beta', 'punctuation', 'spaces', 'alphabet']);
  });

  it('ranks case-insensitive prefixes before substrings and retains creation-order ties', () => {
    expect(
      matchReferenceTargets(documents, 'active', 'ALPHA').map(
        (document) => document.id,
      ),
    ).toEqual(['alpha', 'alphabet', 'beta']);
  });

  it('matches queries containing whitespace and punctuation literally', () => {
    expect(
      matchReferenceTargets(documents, 'active', 'planning notes').map(
        (document) => document.id,
      ),
    ).toEqual(['spaces']);
    expect(
      matchReferenceTargets(documents, 'active', '&D / 東京').map(
        (document) => document.id,
      ),
    ).toEqual(['punctuation']);
    expect(
      matchReferenceTargets(documents, 'active', '✨').map(
        (document) => document.id,
      ),
    ).toEqual(['punctuation']);
  });

  it('returns no matches for unrelated queries', () => {
    expect(matchReferenceTargets(documents, 'active', 'missing')).toEqual([]);
  });
});

describe('reference trigger tracking', () => {
  it('tracks an evolving query with whitespace and punctuation at the logical caret', () => {
    const content = textContent('Read @R&D / 東京 now');
    expect(findReferenceTrigger(content, 14, 'active', 'item')).toEqual({
      documentId: 'active',
      itemId: 'item',
      start: 5,
      end: 14,
      query: 'R&D / 東京',
    });
  });

  it('tracks an empty query at the start and a partial query at the end', () => {
    expect(findReferenceTrigger(textContent('@'), 1, 'active', 'item')).toMatchObject(
      { start: 0, end: 1, query: '' },
    );
    expect(
      findReferenceTrigger(textContent('before @query'), 13, 'active', 'item'),
    ).toMatchObject({ start: 7, end: 13, query: 'query' });
  });

  it('does not track without a trigger, after moving away, or across a reference', () => {
    expect(findReferenceTrigger(textContent('plain'), 5, 'active', 'item')).toBeNull();
    expect(
      findReferenceTrigger(textContent('@query after'), 12, 'active', 'item'),
    ).toMatchObject({ query: 'query after' });
    expect(
      findReferenceTrigger(textContent('before @query'), 3, 'active', 'item'),
    ).toBeNull();

    const acrossReference: InlineSegment[] = [
      { type: 'text', text: '@before' },
      { type: 'reference', targetDocumentId: 'target' },
      { type: 'text', text: 'after' },
    ];
    expect(
      findReferenceTrigger(acrossReference, 13, 'active', 'item'),
    ).toBeNull();
  });
});

describe('reference segment insertion', () => {
  it('replaces a trigger at the logical caret and preserves surrounding text', () => {
    const content = textContent('Before @query after');
    const trigger = findReferenceTrigger(content, 13, 'active', 'item')!;
    const result = insertDocumentReference(content, trigger, 'target');

    expect(result).toEqual({
      content: [
        { type: 'text', text: 'Before ' },
        { type: 'reference', targetDocumentId: 'target' },
        { type: 'text', text: ' after' },
      ],
      caret: 8,
    });
    expect(content).toEqual(textContent('Before @query after'));
  });

  it('inserts at the start and end with a trailing text segment and atomic caret', () => {
    const atStart = insertDocumentReference(
      textContent('@query'),
      findReferenceTrigger(textContent('@query'), 6, 'active', 'item')!,
      'target',
    );
    expect(atStart.content).toEqual([
      { type: 'reference', targetDocumentId: 'target' },
      { type: 'text', text: '' },
    ]);
    expect(atStart.caret).toBe(1);
  });
});
