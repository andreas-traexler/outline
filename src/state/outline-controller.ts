import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  createEmptyDocument,
  createEmptyLibrary,
  getActiveDocument,
  getDocumentTitleError,
  nextDefaultDocumentTitle,
  type DocumentLibrary,
  type DocumentTitleError,
  type InlineSegment,
  type OutlineDocument,
} from '../model/document';
import {
  exportFilenameForTitle,
  importedDocumentTitle,
  parseMarkdownItems,
  serializeDocumentToMarkdown,
} from '../model/markdown';
import {
  deleteEmptyLeaf,
  indentNode,
  insertSiblingAfter,
  outdentNode,
  reorderNode,
  updateNodeContent,
  updateNodeText,
  type EditResult,
  type ReorderDirection,
} from '../model/operations';
import {
  createIndexedDbAdapter,
  type OutlineStorage,
} from '../storage/indexed-db';

export type PersistenceStatus =
  | 'loading'
  | 'ready'
  | 'saving'
  | 'saved'
  | 'unavailable'
  | 'error';

export interface ExportedDocument {
  filename: string;
  markdown: string;
}

export class OutlineController implements ReactiveController {
  library: DocumentLibrary | null = null;
  loading = true;
  persistenceStatus: PersistenceStatus = 'loading';

  private initialization: Promise<void> | null = null;
  private pendingSnapshot: DocumentLibrary | null = null;
  private saveInFlight: Promise<void> | null = null;
  private readonly host: ReactiveControllerHost;
  private readonly storage: OutlineStorage;

  constructor(
    host: ReactiveControllerHost,
    storage: OutlineStorage = createIndexedDbAdapter(),
  ) {
    this.host = host;
    this.storage = storage;
    host.addController(this);
  }

  get document(): OutlineDocument | null {
    return this.library ? (getActiveDocument(this.library) ?? null) : null;
  }

  get activeDocument(): OutlineDocument | null {
    return this.document;
  }

  hostConnected(): void {
    void this.initialize();
  }

  initialize(): Promise<void> {
    this.initialization ??= this.restore();
    return this.initialization;
  }

  private async restore(): Promise<void> {
    let migratedLibrary: DocumentLibrary | null = null;
    try {
      const saved = await this.storage.load();
      this.library = saved?.library ?? createEmptyLibrary();
      this.persistenceStatus = 'ready';
      if (saved?.migrationRequired) {
        migratedLibrary = saved.library;
      }
    } catch {
      this.library = createEmptyLibrary();
      this.persistenceStatus = 'unavailable';
    } finally {
      this.loading = false;
      this.host.requestUpdate();
    }

    if (migratedLibrary) {
      this.queueSave(migratedLibrary);
    }
  }

  private queueSave(snapshot: DocumentLibrary): void {
    this.persistenceStatus = 'saving';
    this.pendingSnapshot = snapshot;
    this.host.requestUpdate();
    this.saveInFlight ??= this.drainSaves();
  }

  private commit(library: DocumentLibrary): void {
    this.library = library;
    this.queueSave(library);
  }

  private apply(
    operation: (document: OutlineDocument) => EditResult,
  ): EditResult | null {
    const library = this.library;
    const document = this.document;
    if (!library || !document) {
      return null;
    }

    const result = operation(document);
    if (!result.changed) {
      return result;
    }

    this.commit({
      ...library,
      documents: library.documents.map((candidate) =>
        candidate.id === document.id ? result.document : candidate,
      ),
    });
    return result;
  }

  private async drainSaves(): Promise<void> {
    try {
      while (this.pendingSnapshot) {
        const snapshot = this.pendingSnapshot;
        this.pendingSnapshot = null;
        await this.storage.save(snapshot);
      }
      this.persistenceStatus = 'saved';
    } catch {
      this.persistenceStatus = 'error';
    } finally {
      this.saveInFlight = null;
      this.host.requestUpdate();
    }
  }

  whenIdle(): Promise<void> {
    return this.saveInFlight ?? Promise.resolve();
  }

  createDocument(): OutlineDocument | null {
    const library = this.library;
    if (!library) {
      return null;
    }

    const document = createEmptyDocument(
      nextDefaultDocumentTitle(library.documents),
    );
    this.commit({
      ...library,
      documents: [...library.documents, document],
      activeDocumentId: document.id,
    });
    return document;
  }

  selectDocument(id: string): boolean {
    const library = this.library;
    if (
      !library ||
      library.activeDocumentId === id ||
      !library.documents.some((document) => document.id === id)
    ) {
      return false;
    }

    this.commit({ ...library, activeDocumentId: id });
    return true;
  }

  renameDocument(id: string, title: string): DocumentTitleError | null {
    const library = this.library;
    const document = library?.documents.find((candidate) => candidate.id === id);
    if (!library || !document) {
      return null;
    }

    const error = getDocumentTitleError(title, library.documents, id);
    if (error) {
      return error;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle === document.title) {
      return null;
    }
    this.commit({
      ...library,
      documents: library.documents.map((candidate) =>
        candidate.id === id ? { ...candidate, title: trimmedTitle } : candidate,
      ),
    });
    return null;
  }

  renameActiveDocument(title: string): DocumentTitleError | null {
    const id = this.library?.activeDocumentId;
    return id ? this.renameDocument(id, title) : null;
  }

  importDocument(filename: string, text: string): OutlineDocument | null {
    const library = this.library;
    if (!library) {
      return null;
    }

    const document: OutlineDocument = {
      id: crypto.randomUUID(),
      title: importedDocumentTitle(filename, library.documents),
      items: parseMarkdownItems(text, library.documents),
    };
    this.commit({
      ...library,
      documents: [...library.documents, document],
      activeDocumentId: document.id,
    });
    return document;
  }

  exportActiveDocument(): ExportedDocument | null {
    const library = this.library;
    const document = this.document;
    if (!library || !document) {
      return null;
    }
    return {
      filename: exportFilenameForTitle(document.title),
      markdown: serializeDocumentToMarkdown(document, library.documents),
    };
  }

  updateText(id: string, text: string): EditResult | null {
    return this.apply((document) => updateNodeText(document, id, text));
  }

  updateContent(id: string, content: InlineSegment[]): EditResult | null {
    return this.apply((document) => updateNodeContent(document, id, content));
  }

  insertAfter(id: string): EditResult | null {
    return this.apply((document) => insertSiblingAfter(document, id));
  }

  deleteLeaf(id: string): EditResult | null {
    return this.apply((document) => deleteEmptyLeaf(document, id));
  }

  indent(id: string): EditResult | null {
    return this.apply((document) => indentNode(document, id));
  }

  outdent(id: string): EditResult | null {
    return this.apply((document) => outdentNode(document, id));
  }

  reorder(id: string, direction: ReorderDirection): EditResult | null {
    return this.apply((document) => reorderNode(document, id, direction));
  }
}
