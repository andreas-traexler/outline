export const DOCUMENT_VERSION = 1;
export const LIBRARY_VERSION = 2;
export const DEFAULT_DOCUMENT_TITLE = 'Untitled document';

export type InlineSegment =
  | { type: 'text'; text: string }
  | { type: 'reference'; targetDocumentId: string };

export interface OutlineNode {
  id: string;
  content: InlineSegment[];
  children: OutlineNode[];
}

export interface OutlineDocument {
  id: string;
  title: string;
  items: OutlineNode[];
}

export interface DocumentLibrary {
  version: typeof LIBRARY_VERSION;
  documents: OutlineDocument[];
  activeDocumentId: string;
}

export interface LegacyOutlineNode {
  id: string;
  text: string;
  children: LegacyOutlineNode[];
}

export interface LegacyOutlineDocument {
  version: typeof DOCUMENT_VERSION;
  items: LegacyOutlineNode[];
}

export function textContent(text = ''): InlineSegment[] {
  return [{ type: 'text', text }];
}

export function createNode(
  content: string | InlineSegment[] = '',
  id = crypto.randomUUID(),
): OutlineNode {
  return {
    id,
    content: typeof content === 'string' ? textContent(content) : content,
    children: [],
  };
}

export function createEmptyDocument(
  title = DEFAULT_DOCUMENT_TITLE,
  id = crypto.randomUUID(),
  itemId = crypto.randomUUID(),
): OutlineDocument {
  return {
    id,
    title,
    items: [createNode('', itemId)],
  };
}

export function createEmptyLibrary(): DocumentLibrary {
  const document = createEmptyDocument();
  return {
    version: LIBRARY_VERSION,
    documents: [document],
    activeDocumentId: document.id,
  };
}

export function getActiveDocument(
  library: DocumentLibrary,
): OutlineDocument | undefined {
  return library.documents.find(
    (document) => document.id === library.activeDocumentId,
  );
}

export function normalizeDocumentTitle(title: string): string {
  return title.trim().normalize('NFKC').toLowerCase();
}

export function nextDefaultDocumentTitle(
  documents: readonly Pick<OutlineDocument, 'title'>[],
): string {
  const titles = new Set(
    documents.map((document) => normalizeDocumentTitle(document.title)),
  );
  let suffix = 1;
  let title = DEFAULT_DOCUMENT_TITLE;
  while (titles.has(normalizeDocumentTitle(title))) {
    suffix += 1;
    title = `${DEFAULT_DOCUMENT_TITLE} ${suffix}`;
  }
  return title;
}

export type DocumentTitleError = 'blank' | 'duplicate';

export function getDocumentTitleError(
  title: string,
  documents: readonly OutlineDocument[],
  excludeDocumentId?: string,
): DocumentTitleError | null {
  const normalized = normalizeDocumentTitle(title);
  if (normalized.length === 0) {
    return 'blank';
  }
  if (
    documents.some(
      (document) =>
        document.id !== excludeDocumentId &&
        normalizeDocumentTitle(document.title) === normalized,
    )
  ) {
    return 'duplicate';
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidLibrary(path: string): never {
  throw new Error(`Invalid document library at ${path}`);
}

function invalidLegacy(path: string): never {
  throw new Error(`Invalid outline document at ${path}`);
}

function parseLegacyNode(
  value: unknown,
  path: string,
  ids: Set<string>,
  ancestors: WeakSet<object>,
): LegacyOutlineNode {
  if (!isRecord(value) || ancestors.has(value)) {
    invalidLegacy(path);
  }
  if (
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    ids.has(value.id) ||
    typeof value.text !== 'string' ||
    /[\r\n]/.test(value.text) ||
    !Array.isArray(value.children)
  ) {
    invalidLegacy(path);
  }

  ids.add(value.id);
  ancestors.add(value);
  const children = value.children.map((child, index) =>
    parseLegacyNode(child, `${path}.children[${index}]`, ids, ancestors),
  );
  ancestors.delete(value);

  return { id: value.id, text: value.text, children };
}

export function validateLegacyDocument(value: unknown): LegacyOutlineDocument {
  if (
    !isRecord(value) ||
    value.version !== DOCUMENT_VERSION ||
    !Array.isArray(value.items)
  ) {
    invalidLegacy('document');
  }

  const ids = new Set<string>();
  const ancestors = new WeakSet<object>();
  return {
    version: DOCUMENT_VERSION,
    items: value.items.map((item, index) =>
      parseLegacyNode(item, `document.items[${index}]`, ids, ancestors),
    ),
  };
}

// Retained as the explicit version 1 validation entry point for callers that
// still handle legacy snapshots directly.
export const validateDocument = validateLegacyDocument;

function convertLegacyNode(node: LegacyOutlineNode): OutlineNode {
  return {
    id: node.id,
    content: textContent(node.text),
    children: node.children.map(convertLegacyNode),
  };
}

export function migrateLegacyDocument(
  value: unknown,
  documentId = crypto.randomUUID(),
): DocumentLibrary {
  const legacy = validateLegacyDocument(value);
  return {
    version: LIBRARY_VERSION,
    documents: [
      {
        id: documentId,
        title: DEFAULT_DOCUMENT_TITLE,
        items: legacy.items.map(convertLegacyNode),
      },
    ],
    activeDocumentId: documentId,
  };
}

export const libraryFromLegacyDocument = migrateLegacyDocument;

function parseSegment(value: unknown, path: string): InlineSegment {
  if (!isRecord(value)) {
    invalidLibrary(path);
  }
  if (
    value.type === 'text' &&
    typeof value.text === 'string' &&
    !/[\r\n]/.test(value.text)
  ) {
    return { type: 'text', text: value.text };
  }
  if (
    value.type === 'reference' &&
    typeof value.targetDocumentId === 'string' &&
    value.targetDocumentId.length > 0
  ) {
    return { type: 'reference', targetDocumentId: value.targetDocumentId };
  }
  invalidLibrary(path);
}

function parseNode(
  value: unknown,
  path: string,
  ids: Set<string>,
  ancestors: WeakSet<object>,
): OutlineNode {
  if (!isRecord(value) || ancestors.has(value)) {
    invalidLibrary(path);
  }
  if (
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    ids.has(value.id) ||
    !Array.isArray(value.content) ||
    !Array.isArray(value.children)
  ) {
    invalidLibrary(path);
  }

  ids.add(value.id);
  ancestors.add(value);
  const content = value.content.map((segment, index) =>
    parseSegment(segment, `${path}.content[${index}]`),
  );
  const children = value.children.map((child, index) =>
    parseNode(child, `${path}.children[${index}]`, ids, ancestors),
  );
  ancestors.delete(value);

  return { id: value.id, content, children };
}

function validateReferenceTargets(
  items: OutlineNode[],
  documentIds: Set<string>,
  path: string,
): void {
  for (const [index, item] of items.entries()) {
    for (const [segmentIndex, segment] of item.content.entries()) {
      if (
        segment.type === 'reference' &&
        !documentIds.has(segment.targetDocumentId)
      ) {
        invalidLibrary(`${path}[${index}].content[${segmentIndex}]`);
      }
    }
    validateReferenceTargets(
      item.children,
      documentIds,
      `${path}[${index}].children`,
    );
  }
}

export function validateLibrary(value: unknown): DocumentLibrary {
  if (
    !isRecord(value) ||
    value.version !== LIBRARY_VERSION ||
    !Array.isArray(value.documents) ||
    typeof value.activeDocumentId !== 'string'
  ) {
    invalidLibrary('library');
  }

  const documentIds = new Set<string>();
  const titles = new Set<string>();
  const documents = value.documents.map((document, documentIndex) => {
    const path = `library.documents[${documentIndex}]`;
    if (
      !isRecord(document) ||
      typeof document.id !== 'string' ||
      document.id.length === 0 ||
      documentIds.has(document.id) ||
      typeof document.title !== 'string' ||
      document.title !== document.title.trim() ||
      /[\r\n]/.test(document.title) ||
      getDocumentTitleError(document.title, []) !== null ||
      !Array.isArray(document.items)
    ) {
      invalidLibrary(path);
    }

    const titleKey = normalizeDocumentTitle(document.title);
    if (titles.has(titleKey)) {
      invalidLibrary(`${path}.title`);
    }
    documentIds.add(document.id);
    titles.add(titleKey);

    const nodeIds = new Set<string>();
    const ancestors = new WeakSet<object>();
    return {
      id: document.id,
      title: document.title,
      items: document.items.map((item, itemIndex) =>
        parseNode(
          item,
          `${path}.items[${itemIndex}]`,
          nodeIds,
          ancestors,
        ),
      ),
    };
  });

  if (!documentIds.has(value.activeDocumentId)) {
    invalidLibrary('library.activeDocumentId');
  }
  for (const [index, document] of documents.entries()) {
    validateReferenceTargets(
      document.items,
      documentIds,
      `library.documents[${index}].items`,
    );
  }

  return {
    version: LIBRARY_VERSION,
    documents,
    activeDocumentId: value.activeDocumentId,
  };
}
