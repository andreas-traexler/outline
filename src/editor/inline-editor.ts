import {
  textContent,
  type InlineSegment,
} from '../model/document';

const TARGET_ATTRIBUTE = 'data-target-document-id';

interface SelectionRoot {
  getSelection?: () => Selection | null;
}

function editorSelection(editor: HTMLElement): Selection | null {
  const root = editor.getRootNode() as SelectionRoot;
  return root.getSelection?.() ?? window.getSelection();
}

function isReferenceElement(node: Node): node is HTMLElement {
  return (
    node instanceof HTMLElement && node.hasAttribute(TARGET_ATTRIBUTE)
  );
}

function appendText(segments: InlineSegment[], text: string): void {
  if (text.length === 0) {
    return;
  }
  const previous = segments.at(-1);
  if (previous?.type === 'text') {
    previous.text += text;
  } else {
    segments.push({ type: 'text', text });
  }
}

function serializeNode(node: Node, segments: InlineSegment[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    appendText(segments, (node.nodeValue ?? '').replace(/[\r\n]/g, ''));
    return;
  }
  if (isReferenceElement(node)) {
    const targetDocumentId = node.getAttribute(TARGET_ATTRIBUTE);
    if (targetDocumentId) {
      segments.push({ type: 'reference', targetDocumentId });
    }
    return;
  }
  if (node instanceof HTMLBRElement) {
    return;
  }
  node.childNodes.forEach((child) => serializeNode(child, segments));
}

export function serializeInlineEditor(editor: HTMLElement): InlineSegment[] {
  const segments: InlineSegment[] = [];
  editor.childNodes.forEach((node) => serializeNode(node, segments));
  return segments.length > 0 ? segments : textContent('');
}

export function renderInlineEditor(
  editor: HTMLElement,
  content: InlineSegment[],
  resolveTitle: (targetDocumentId: string) => string | undefined,
): void {
  const nodes: Node[] = [];
  for (const segment of content) {
    if (segment.type === 'text') {
      nodes.push(window.document.createTextNode(segment.text));
      continue;
    }

    const title = resolveTitle(segment.targetDocumentId) ?? 'Missing document';
    const link = window.document.createElement('a');
    link.href = '#';
    link.className = 'document-reference';
    link.contentEditable = 'false';
    link.tabIndex = 0;
    link.setAttribute(TARGET_ATTRIBUTE, segment.targetDocumentId);
    link.setAttribute('aria-label', `Document reference: @${title}`);
    link.textContent = `@${title}`;
    nodes.push(link);
  }
  if (nodes.length === 0) {
    nodes.push(window.document.createTextNode(''));
  }
  editor.replaceChildren(...nodes);
}

function offsetBeforeCaret(
  node: Node,
  container: Node,
  offset: number,
  total: { value: number },
): boolean {
  if (node === container) {
    if (node.nodeType === Node.TEXT_NODE) {
      total.value += (node.nodeValue ?? '').slice(0, offset).length;
    } else {
      Array.from(node.childNodes)
        .slice(0, offset)
        .forEach((child) => {
          const before = { value: 0 };
          countLogicalLength(child, before);
          total.value += before.value;
        });
    }
    return true;
  }

  if (node.nodeType === Node.TEXT_NODE) {
    total.value += (node.nodeValue ?? '').length;
    return false;
  }
  if (isReferenceElement(node)) {
    total.value += 1;
    return false;
  }
  if (node instanceof HTMLBRElement) {
    return false;
  }
  for (const child of node.childNodes) {
    if (offsetBeforeCaret(child, container, offset, total)) {
      return true;
    }
  }
  return false;
}

function countLogicalLength(node: Node, total: { value: number }): void {
  if (node.nodeType === Node.TEXT_NODE) {
    total.value += (node.nodeValue ?? '').length;
  } else if (isReferenceElement(node)) {
    total.value += 1;
  } else if (!(node instanceof HTMLBRElement)) {
    node.childNodes.forEach((child) => countLogicalLength(child, total));
  }
}

export function getInlineCaret(editor: HTMLElement): number {
  const selection = editorSelection(editor);
  if (!selection || selection.rangeCount === 0) {
    return 0;
  }
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.startContainer)) {
    return 0;
  }
  const total = { value: 0 };
  offsetBeforeCaret(
    editor,
    range.startContainer,
    range.startOffset,
    total,
  );
  return total.value;
}

export function setInlineCaret(editor: HTMLElement, offset: number): void {
  const selection = editorSelection(editor);
  if (!selection) {
    return;
  }
  const range = window.document.createRange();
  let remaining = Math.max(0, offset);
  let placed = false;

  const place = (node: Node, childOffset: number) => {
    range.setStart(node, childOffset);
    range.collapse(true);
    placed = true;
  };

  const visit = (node: Node): boolean => {
    if (placed) {
      return true;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      const length = (node.nodeValue ?? '').length;
      if (remaining <= length) {
        place(node, remaining);
        return true;
      }
      remaining -= length;
      return false;
    }
    if (isReferenceElement(node)) {
      if (remaining === 0) {
        const index = Array.from(node.parentNode?.childNodes ?? []).indexOf(
          node as ChildNode,
        );
        if (node.parentNode && index >= 0) {
          place(node.parentNode, index);
          return true;
        }
      }
      remaining -= 1;
      if (remaining === 0 && node.parentNode) {
        const index = Array.from(node.parentNode.childNodes).indexOf(
          node as ChildNode,
        );
        place(node.parentNode, index + 1);
        return true;
      }
      return false;
    }
    if (node instanceof HTMLBRElement) {
      return false;
    }
    for (const child of node.childNodes) {
      if (visit(child)) {
        return true;
      }
    }
    return false;
  };

  visit(editor);
  if (!placed) {
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

export function insertPlainTextAtCaret(
  editor: HTMLElement,
  text: string,
): void {
  const selection = editorSelection(editor);
  if (!selection) {
    return;
  }
  const range =
    selection.rangeCount > 0 &&
    editor.contains(selection.getRangeAt(0).startContainer)
      ? selection.getRangeAt(0).cloneRange()
      : window.document.createRange();
  if (selection.rangeCount === 0 || range.startContainer === editor.ownerDocument) {
    range.selectNodeContents(editor);
    range.collapse(false);
  } else if (!editor.contains(range.startContainer)) {
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  range.deleteContents();
  const node = window.document.createTextNode(text.replace(/[\r\n]+/g, ' '));
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}
