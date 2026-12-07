export const DOCUMENT_VERSION = 1;

export interface OutlineNode {
  id: string;
  text: string;
  children: OutlineNode[];
}

export interface OutlineDocument {
  version: typeof DOCUMENT_VERSION;
  items: OutlineNode[];
}

export function createNode(text = '', id = crypto.randomUUID()): OutlineNode {
  return { id, text, children: [] };
}

export function createEmptyDocument(id = crypto.randomUUID()): OutlineDocument {
  return {
    version: DOCUMENT_VERSION,
    items: [createNode('', id)],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(path: string): never {
  throw new Error(`Invalid outline document at ${path}`);
}

function parseNode(
  value: unknown,
  path: string,
  ids: Set<string>,
  ancestors: WeakSet<object>,
): OutlineNode {
  if (!isRecord(value) || ancestors.has(value)) {
    invalid(path);
  }
  if (
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    ids.has(value.id) ||
    typeof value.text !== 'string' ||
    /[\r\n]/.test(value.text) ||
    !Array.isArray(value.children)
  ) {
    invalid(path);
  }

  ids.add(value.id);
  ancestors.add(value);
  const children = value.children.map((child, index) =>
    parseNode(child, `${path}.children[${index}]`, ids, ancestors),
  );
  ancestors.delete(value);

  return { id: value.id, text: value.text, children };
}

export function validateDocument(value: unknown): OutlineDocument {
  if (
    !isRecord(value) ||
    value.version !== DOCUMENT_VERSION ||
    !Array.isArray(value.items)
  ) {
    invalid('document');
  }

  const ids = new Set<string>();
  const ancestors = new WeakSet<object>();
  return {
    version: DOCUMENT_VERSION,
    items: value.items.map((item, index) =>
      parseNode(item, `document.items[${index}]`, ids, ancestors),
    ),
  };
}
