import {
  createNode,
  textContent,
  type InlineSegment,
  type OutlineDocument,
  type OutlineNode,
} from './document';

export interface EditResult {
  document: OutlineDocument;
  focusId: string | null;
  changed: boolean;
}

interface NodeLocation {
  node: OutlineNode;
  parentItems: OutlineNode[];
  parentPath: number[];
  index: number;
}

function unchanged(document: OutlineDocument, focusId: string): EditResult {
  return { document, focusId, changed: false };
}

export function findNodeLocation(
  items: OutlineNode[],
  id: string,
  parentPath: number[] = [],
): NodeLocation | undefined {
  for (let index = 0; index < items.length; index += 1) {
    const node = items[index];
    if (node.id === id) {
      return { node, parentItems: items, parentPath, index };
    }
    const descendant = findNodeLocation(node.children, id, [
      ...parentPath,
      index,
    ]);
    if (descendant) {
      return descendant;
    }
  }
  return undefined;
}

function replaceChildrenAtPath(
  items: OutlineNode[],
  path: number[],
  children: OutlineNode[],
): OutlineNode[] {
  const [index, ...remaining] = path;
  return items.map((node, itemIndex) => {
    if (itemIndex !== index) {
      return node;
    }
    return {
      ...node,
      children:
        remaining.length === 0
          ? children
          : replaceChildrenAtPath(node.children, remaining, children),
    };
  });
}

export function documentWithChildren(
  document: OutlineDocument,
  parentPath: number[],
  children: OutlineNode[],
): OutlineDocument {
  if (parentPath.length === 0) {
    return { ...document, items: children };
  }
  return {
    ...document,
    items: replaceChildrenAtPath(document.items, parentPath, children),
  };
}

function flattenedIds(items: OutlineNode[]): string[] {
  return items.flatMap((item) => [item.id, ...flattenedIds(item.children)]);
}

function contentEquals(
  first: InlineSegment[],
  second: InlineSegment[],
): boolean {
  return (
    first.length === second.length &&
    first.every((segment, index) => {
      const other = second[index];
      return segment.type === 'text'
        ? other.type === 'text' && segment.text === other.text
        : other.type === 'reference' &&
            segment.targetDocumentId === other.targetDocumentId;
    })
  );
}

export function updateNodeContent(
  document: OutlineDocument,
  id: string,
  content: InlineSegment[],
): EditResult {
  const location = findNodeLocation(document.items, id);
  if (!location || contentEquals(location.node.content, content)) {
    return unchanged(document, id);
  }

  const items = location.parentItems.with(location.index, {
    ...location.node,
    content,
  });
  return {
    document: documentWithChildren(document, location.parentPath, items),
    focusId: id,
    changed: true,
  };
}

export function updateNodeText(
  document: OutlineDocument,
  id: string,
  text: string,
): EditResult {
  return updateNodeContent(document, id, textContent(text));
}

export function insertSiblingAfter(
  document: OutlineDocument,
  id: string,
  newNode: OutlineNode = createNode(),
): EditResult {
  const location = findNodeLocation(document.items, id);
  if (!location) {
    return unchanged(document, id);
  }

  const items = [...location.parentItems];
  items.splice(location.index + 1, 0, newNode);
  return {
    document: documentWithChildren(document, location.parentPath, items),
    focusId: newNode.id,
    changed: true,
  };
}

export function deleteEmptyLeaf(
  document: OutlineDocument,
  id: string,
): EditResult {
  const location = findNodeLocation(document.items, id);
  if (
    !location ||
    location.node.content.some(
      (segment) => segment.type === 'reference' || segment.text.length > 0,
    ) ||
    location.node.children.length > 0
  ) {
    return unchanged(document, id);
  }

  const visibleIds = flattenedIds(document.items);
  const visibleIndex = visibleIds.indexOf(id);
  const focusId =
    visibleIds[visibleIndex - 1] ?? visibleIds[visibleIndex + 1] ?? null;
  const items = location.parentItems.filter((_, index) => index !== location.index);

  return {
    document: documentWithChildren(document, location.parentPath, items),
    focusId,
    changed: true,
  };
}

export function indentNode(document: OutlineDocument, id: string): EditResult {
  const location = findNodeLocation(document.items, id);
  if (!location || location.index === 0) {
    return unchanged(document, id);
  }

  const preceding = location.parentItems[location.index - 1];
  const indentedPreceding = {
    ...preceding,
    children: [...preceding.children, location.node],
  };
  const items = location.parentItems
    .filter((_, index) => index !== location.index)
    .with(location.index - 1, indentedPreceding);

  return {
    document: documentWithChildren(document, location.parentPath, items),
    focusId: id,
    changed: true,
  };
}

function nodeAtPath(items: OutlineNode[], path: number[]): OutlineNode {
  let node: OutlineNode | undefined;
  let currentItems = items;
  for (const index of path) {
    node = currentItems[index];
    currentItems = node.children;
  }
  if (!node) {
    throw new Error('Invalid node path');
  }
  return node;
}

export function outdentNode(document: OutlineDocument, id: string): EditResult {
  const location = findNodeLocation(document.items, id);
  if (!location || location.parentPath.length === 0) {
    return unchanged(document, id);
  }

  const formerParent = nodeAtPath(document.items, location.parentPath);
  const parentLocation = findNodeLocation(document.items, formerParent.id);
  if (!parentLocation) {
    return unchanged(document, id);
  }

  const updatedParent = {
    ...formerParent,
    children: formerParent.children.filter((child) => child.id !== id),
  };
  const items = parentLocation.parentItems.with(
    parentLocation.index,
    updatedParent,
  );
  items.splice(parentLocation.index + 1, 0, location.node);

  return {
    document: documentWithChildren(document, parentLocation.parentPath, items),
    focusId: id,
    changed: true,
  };
}

export type ReorderDirection = 'up' | 'down';

export function reorderNode(
  document: OutlineDocument,
  id: string,
  direction: ReorderDirection,
): EditResult {
  const location = findNodeLocation(document.items, id);
  const adjacentIndex =
    location && location.index + (direction === 'up' ? -1 : 1);
  if (
    !location ||
    adjacentIndex === undefined ||
    adjacentIndex < 0 ||
    adjacentIndex >= location.parentItems.length
  ) {
    return unchanged(document, id);
  }

  const items = [...location.parentItems];
  [items[location.index], items[adjacentIndex]] = [
    items[adjacentIndex],
    items[location.index],
  ];

  return {
    document: documentWithChildren(document, location.parentPath, items),
    focusId: id,
    changed: true,
  };
}
