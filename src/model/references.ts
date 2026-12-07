import type {
  InlineSegment,
  OutlineDocument,
} from './document';

export interface ReferenceTrigger {
  documentId: string;
  itemId: string;
  start: number;
  end: number;
  query: string;
}

export interface ReferenceInsertion {
  content: InlineSegment[];
  caret: number;
}

function normalized(value: string): string {
  return value.normalize('NFKC').toLowerCase();
}

export function matchReferenceTargets(
  documents: readonly OutlineDocument[],
  activeDocumentId: string,
  query: string,
): OutlineDocument[] {
  const normalizedQuery = normalized(query);
  return documents
    .filter((document) => document.id !== activeDocumentId)
    .map((document, index) => {
      const title = normalized(document.title);
      const rank = title.startsWith(normalizedQuery)
        ? 0
        : title.includes(normalizedQuery)
          ? 1
          : 2;
      return { document, index, rank };
    })
    .filter((match) => match.rank < 2)
    .sort((first, second) => first.rank - second.rank || first.index - second.index)
    .map((match) => match.document);
}

export function findReferenceTrigger(
  content: InlineSegment[],
  caret: number,
  documentId: string,
  itemId: string,
): ReferenceTrigger | null {
  let segmentStart = 0;
  for (const segment of content) {
    const segmentLength = segment.type === 'text' ? segment.text.length : 1;
    const segmentEnd = segmentStart + segmentLength;
    if (caret < segmentStart) {
      return null;
    }
    if (segment.type === 'reference') {
      if (caret <= segmentEnd) {
        return null;
      }
      segmentStart = segmentEnd;
      continue;
    }
    if (caret <= segmentEnd) {
      const beforeCaret = segment.text.slice(0, caret - segmentStart);
      const triggerIndex = beforeCaret.lastIndexOf('@');
      if (triggerIndex < 0) {
        return null;
      }
      return {
        documentId,
        itemId,
        start: segmentStart + triggerIndex,
        end: caret,
        query: beforeCaret.slice(triggerIndex + 1),
      };
    }
    segmentStart = segmentEnd;
  }
  return null;
}

function splitLogicalContent(
  content: InlineSegment[],
  offset: number,
): { before: InlineSegment[]; after: InlineSegment[] } {
  const before: InlineSegment[] = [];
  const after: InlineSegment[] = [];
  let segmentStart = 0;
  let split = false;

  for (const segment of content) {
    if (split) {
      after.push(segment);
      continue;
    }
    const length = segment.type === 'text' ? segment.text.length : 1;
    const segmentEnd = segmentStart + length;
    if (offset <= segmentStart) {
      after.push(segment);
      split = true;
      continue;
    }
    if (offset >= segmentEnd) {
      before.push(segment);
      segmentStart = segmentEnd;
      continue;
    }

    if (segment.type === 'text') {
      const localOffset = offset - segmentStart;
      if (localOffset > 0) {
        before.push({ type: 'text', text: segment.text.slice(0, localOffset) });
      }
      if (localOffset < segment.text.length) {
        after.push({ type: 'text', text: segment.text.slice(localOffset) });
      }
    } else {
      before.push(segment);
    }
    segmentStart = segmentEnd;
    split = true;
  }
  return { before, after };
}

function mergeAdjacentText(content: InlineSegment[]): InlineSegment[] {
  const merged: InlineSegment[] = [];
  for (const segment of content) {
    const previous = merged.at(-1);
    if (segment.type === 'text' && previous?.type === 'text') {
      previous.text += segment.text;
    } else {
      merged.push(
        segment.type === 'text' ? { type: 'text', text: segment.text } : segment,
      );
    }
  }
  return merged;
}

export function insertDocumentReference(
  content: InlineSegment[],
  trigger: ReferenceTrigger,
  targetDocumentId: string,
): ReferenceInsertion {
  const before = splitLogicalContent(content, trigger.start).before.filter(
    (segment) => segment.type !== 'text' || segment.text.length > 0,
  );
  const after = splitLogicalContent(content, trigger.end).after.filter(
    (segment) => segment.type !== 'text' || segment.text.length > 0,
  );
  const inserted = mergeAdjacentText([
    ...before,
    { type: 'reference', targetDocumentId },
    { type: 'text', text: '' },
    ...after,
  ]);
  return { content: inserted, caret: trigger.start + 1 };
}
