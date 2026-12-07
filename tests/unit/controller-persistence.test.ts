import { describe, expect, it, vi } from 'vitest';
import type { ReactiveControllerHost } from 'lit';
import {
  textContent,
  type DocumentLibrary,
} from '../../src/model/document';
import type {
  LibraryLoadResult,
  OutlineStorage,
} from '../../src/storage/indexed-db';
import { OutlineController } from '../../src/state/outline-controller';

const savedLibrary: DocumentLibrary = {
  version: 2,
  documents: [
    {
      id: 'document',
      title: 'Saved document',
      items: [{ id: 'root', content: textContent('Saved'), children: [] }],
    },
  ],
  activeDocumentId: 'document',
};

function createHost(): ReactiveControllerHost {
  return {
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function itemText(library: DocumentLibrary | null): string | undefined {
  const segment = library?.documents[0].items[0].content[0];
  return segment?.type === 'text' ? segment.text : undefined;
}

describe('outline controller persistence', () => {
  it('restores saved data before exposing or saving an initial library', async () => {
    const load = deferred<LibraryLoadResult | null>();
    const storage: OutlineStorage = {
      load: vi.fn(() => load.promise),
      save: vi.fn(async () => {}),
    };
    const controller = new OutlineController(createHost(), storage);
    const initialization = controller.initialize();

    expect(controller.library).toBeNull();
    expect(controller.document).toBeNull();
    expect(controller.loading).toBe(true);
    expect(storage.save).not.toHaveBeenCalled();

    load.resolve({ library: savedLibrary, migrationRequired: false });
    await initialization;

    expect(controller.library).toEqual(savedLibrary);
    expect(controller.document).toEqual(savedLibrary.documents[0]);
    expect(controller.loading).toBe(false);
    expect(controller.persistenceStatus).toBe('ready');
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('creates one empty item only after an empty store has been read', async () => {
    const storage: OutlineStorage = {
      load: vi.fn(async () => null),
      save: vi.fn(async () => {}),
    };
    const controller = new OutlineController(createHost(), storage);

    await controller.initialize();

    expect(controller.library?.documents).toHaveLength(1);
    expect(controller.document?.title).toBe('Untitled document');
    expect(controller.document?.items).toHaveLength(1);
    expect(controller.document?.items[0]).toMatchObject({
      content: textContent(''),
      children: [],
    });
    expect(storage.load).toHaveBeenCalledOnce();
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('serializes writes and keeps only the newest pending library snapshot', async () => {
    const firstWrite = deferred<void>();
    const written: DocumentLibrary[] = [];
    let activeWrites = 0;
    let maximumActiveWrites = 0;
    const storage: OutlineStorage = {
      load: vi.fn(async () => ({
        library: savedLibrary,
        migrationRequired: false,
      })),
      save: vi.fn(async (snapshot) => {
        written.push(structuredClone(snapshot));
        activeWrites += 1;
        maximumActiveWrites = Math.max(maximumActiveWrites, activeWrites);
        if (written.length === 1) {
          await firstWrite.promise;
        }
        activeWrites -= 1;
      }),
    };
    const controller = new OutlineController(createHost(), storage);
    await controller.initialize();

    controller.updateText('root', 'one');
    controller.updateText('root', 'two');
    controller.updateText('root', 'three');
    const idle = controller.whenIdle();

    expect(written.map(itemText)).toEqual(['one']);
    expect(itemText(controller.library)).toBe('three');

    firstWrite.resolve();
    await idle;

    expect(written.map(itemText)).toEqual(['one', 'three']);
    expect(maximumActiveWrites).toBe(1);
    expect(controller.persistenceStatus).toBe('saved');
  });

  it('queues a migrated library instead of writing fresh defaults', async () => {
    const migrated: DocumentLibrary = {
      version: 2,
      documents: [
        {
          id: 'migrated',
          title: 'Untitled document',
          items: [{ id: 'legacy', content: textContent('Legacy'), children: [] }],
        },
      ],
      activeDocumentId: 'migrated',
    };
    const storage: OutlineStorage = {
      load: vi.fn(async () => ({ library: migrated, migrationRequired: true })),
      save: vi.fn(async () => {}),
    };
    const controller = new OutlineController(createHost(), storage);

    await controller.initialize();
    await controller.whenIdle();

    expect(storage.save).toHaveBeenCalledOnce();
    expect(vi.mocked(storage.save).mock.calls[0][0]).toEqual(migrated);
    expect(controller.library).toBe(migrated);
    expect(controller.persistenceStatus).toBe('saved');
  });

  it('keeps cross-document edits and the latest active selection in the next save', async () => {
    const initial: DocumentLibrary = {
      version: 2,
      documents: [
        {
          id: 'one',
          title: 'One',
          items: [{ id: 'one-item', content: textContent('One'), children: [] }],
        },
        {
          id: 'two',
          title: 'Two',
          items: [{ id: 'two-item', content: textContent('Two'), children: [] }],
        },
      ],
      activeDocumentId: 'one',
    };
    const firstWrite = deferred<void>();
    const written: DocumentLibrary[] = [];
    let activeWrites = 0;
    let maximumActiveWrites = 0;
    const storage: OutlineStorage = {
      load: vi.fn(async () => ({ library: initial, migrationRequired: false })),
      save: vi.fn(async (snapshot) => {
        written.push(structuredClone(snapshot));
        activeWrites += 1;
        maximumActiveWrites = Math.max(maximumActiveWrites, activeWrites);
        if (written.length === 1) await firstWrite.promise;
        activeWrites -= 1;
      }),
    };
    const controller = new OutlineController(createHost(), storage);
    await controller.initialize();

    controller.updateText('one-item', 'One first edit');
    controller.selectDocument('two');
    controller.updateText('two-item', 'Two edited');
    controller.selectDocument('one');
    controller.updateText('one-item', 'One latest edit');
    const idle = controller.whenIdle();

    expect(written).toHaveLength(1);
    expect(written[0].documents[0].items[0].content).toEqual(
      textContent('One first edit'),
    );
    expect(written[0].documents[1].items[0].content).toEqual(textContent('Two'));

    firstWrite.resolve();
    await idle;

    expect(written).toHaveLength(2);
    expect(written[1].documents[0].items[0].content).toEqual(
      textContent('One latest edit'),
    );
    expect(written[1].documents[1].items[0].content).toEqual(
      textContent('Two edited'),
    );
    expect(written[1].activeDocumentId).toBe('one');
    expect(maximumActiveWrites).toBe(1);
  });
});
