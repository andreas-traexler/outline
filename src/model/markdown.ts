import {
  createNode,
  getDocumentTitleError,
  nextDefaultDocumentTitle,
  normalizeDocumentTitle,
  type InlineSegment,
  type OutlineDocument,
  type OutlineNode,
} from './document';

type TitleLookup = readonly Pick<OutlineDocument, 'id' | 'title'>[];

const HEADING_PATTERN = /^(#{1,6})(?:[ \t]+(.*))?$/;
const BULLET_PATTERN = /^([-*+])(?:[ \t]+(.*))?$/;
const ORDERED_PATTERN = /^\d+[.)](?:[ \t]+(.*))?$/;

export function exportFilenameForTitle(title: string): string {
  return `${title.replace(/[/\\\p{C}]/gu, '-')}.md`;
}

export function serializeDocumentToMarkdown(
  document: OutlineDocument,
  documents: TitleLookup,
): string {
  const lines: string[] = [];
  const appendNode = (node: OutlineNode, depth: number): void => {
    const text = node.content
      .map((segment) =>
        segment.type === 'text'
          ? segment.text
          : `@${
              documents.find((item) => item.id === segment.targetDocumentId)
                ?.title ?? ''
            }`,
      )
      .join('');
    lines.push(`${'  '.repeat(depth)}- ${text}`.trimEnd());
    node.children.forEach((child) => appendNode(child, depth + 1));
  };
  document.items.forEach((node) => appendNode(node, 0));
  return lines.join('\n');
}

type ParsedLineKind = 'heading' | 'bullet' | 'plain';

interface ParsedLine {
  kind: ParsedLineKind;
  atxLevel: number;
  scalar: number;
  text: string;
}

function parseLine(raw: string): ParsedLine | null {
  const body = raw.trimEnd();
  if (body.trim().length === 0) {
    return null;
  }
  const rest = body.replace(/^[ \t]+/, '');

  const heading = HEADING_PATTERN.exec(rest);
  if (heading) {
    return {
      kind: 'heading',
      atxLevel: heading[1].length,
      scalar: 0,
      text: heading[2] ?? '',
    };
  }

  const indent = body.length - rest.length;
  const bullet = BULLET_PATTERN.exec(rest);
  if (bullet) {
    return { kind: 'bullet', atxLevel: 0, scalar: indent, text: bullet[2] ?? '' };
  }

  const ordered = ORDERED_PATTERN.exec(rest);
  if (ordered) {
    return { kind: 'bullet', atxLevel: 0, scalar: indent, text: ordered[1] ?? '' };
  }

  return { kind: 'plain', atxLevel: 0, scalar: 0, text: rest };
}

function referenceTargets(
  documents: TitleLookup,
): Map<string, string> {
  return new Map(
    documents.map((document) => [
      normalizeDocumentTitle(document.title),
      document.id,
    ]),
  );
}

function resolveSegments(
  text: string,
  targets: Map<string, string>,
): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let literal = '';
  let cursor = 0;
  while (cursor < text.length) {
    const at = text.indexOf('@', cursor);
    if (at < 0) {
      literal += text.slice(cursor);
      break;
    }
    literal += text.slice(cursor, at);
    let targetId: string | null = null;
    let end = -1;
    for (let candidateEnd = text.length; candidateEnd > at; candidateEnd--) {
      const candidate = text.slice(at + 1, candidateEnd);
      const id = targets.get(normalizeDocumentTitle(candidate));
      if (id !== undefined) {
        targetId = id;
        // A document title is always trimmed, so trailing whitespace in the
        // candidate is literal text, not part of the matched token.
        end = at + 1 + candidate.trimEnd().length;
        break;
      }
    }
    if (targetId === null) {
      literal += '@';
      cursor = at + 1;
      continue;
    }
    if (literal.length > 0) {
      segments.push({ type: 'text', text: literal });
      literal = '';
    }
    segments.push({ type: 'reference', targetDocumentId: targetId });
    cursor = end;
  }
  if (literal.length > 0) {
    segments.push({ type: 'text', text: literal });
  }
  return segments;
}

export function parseMarkdownItems(
  text: string,
  documents: TitleLookup,
): OutlineNode[] {
  const targets = referenceTargets(documents);
  const roots: OutlineNode[] = [];
  const stack: { scalar: number; node: OutlineNode }[] = [];
  const headingStack: { atxLevel: number; scalar: number }[] = [];

  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = parseLine(raw);
    if (!line) {
      continue;
    }

    if (line.kind === 'heading') {
      while (
        headingStack.length > 0 &&
        headingStack.at(-1)!.atxLevel >= line.atxLevel
      ) {
        headingStack.pop();
      }
      line.scalar =
        headingStack.length === 0 ? 0 : headingStack.at(-1)!.scalar + 1;
      headingStack.push({ atxLevel: line.atxLevel, scalar: line.scalar });
    }

    while (stack.length > 0 && stack.at(-1)!.scalar >= line.scalar) {
      stack.pop();
    }
    const node = createNode(resolveSegments(line.text, targets));
    const parent = stack.at(-1);
    if (parent) {
      parent.node.children.push(node);
    } else {
      roots.push(node);
    }
    stack.push({ scalar: line.scalar, node });
  }

  if (roots.length === 0) {
    return [createNode('')];
  }
  return roots;
}

export function importedDocumentTitle(
  filename: string,
  documents: readonly OutlineDocument[],
): string {
  const base = filename.replace(/\.[^.]+$/, '').trim();
  if (base.length === 0) {
    return nextDefaultDocumentTitle(documents);
  }
  if (getDocumentTitleError(base, documents) === null) {
    return base;
  }
  let suffix = 2;
  while (getDocumentTitleError(`${base} ${suffix}`, documents) !== null) {
    suffix += 1;
  }
  return `${base} ${suffix}`;
}
