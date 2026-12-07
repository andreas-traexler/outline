import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { createEmptyDocument, type OutlineDocument } from '../model/document';
import {
  deleteEmptyLeaf,
  indentNode,
  insertSiblingAfter,
  outdentNode,
  reorderNode,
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

export class OutlineController implements ReactiveController {
  document: OutlineDocument | null = null;
  loading = true;
  persistenceStatus: PersistenceStatus = 'loading';

  private initialization: Promise<void> | null = null;
  private pendingSnapshot: OutlineDocument | null = null;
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

  hostConnected(): void {
    void this.initialize();
  }

  initialize(): Promise<void> {
    this.initialization ??= this.restore();
    return this.initialization;
  }

  private async restore(): Promise<void> {
    try {
      const saved = await this.storage.load();
      this.document = saved ?? createEmptyDocument();
      this.persistenceStatus = 'ready';
    } catch {
      this.document = createEmptyDocument();
      this.persistenceStatus = 'unavailable';
    } finally {
      this.loading = false;
      this.host.requestUpdate();
    }
  }

  private apply(operation: (document: OutlineDocument) => EditResult): EditResult | null {
    if (!this.document) {
      return null;
    }

    const result = operation(this.document);
    if (!result.changed) {
      return result;
    }

    this.document = result.document;
    this.persistenceStatus = 'saving';
    this.pendingSnapshot = result.document;
    this.host.requestUpdate();
    this.saveInFlight ??= this.drainSaves();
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

  updateText(id: string, text: string): EditResult | null {
    return this.apply((document) => updateNodeText(document, id, text));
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
