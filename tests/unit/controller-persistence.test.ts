import { describe, expect, it, vi } from 'vitest';
import type { ReactiveControllerHost } from 'lit';
import type { OutlineDocument } from '../../src/model/document';
import type { OutlineStorage } from '../../src/storage/indexed-db';
import { OutlineController } from '../../src/state/outline-controller';

const savedDocument: OutlineDocument = {
  version: 1,
  items: [{ id: 'root', text: 'Saved', children: [] }],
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

describe('outline controller persistence', () => {
  it('restores saved data before exposing or saving an initial document', async () => {
    const load = deferred<OutlineDocument | null>();
    const storage: OutlineStorage = {
      load: vi.fn(() => load.promise),
      save: vi.fn(async () => {}),
    };
    const controller = new OutlineController(createHost(), storage);
    const initialization = controller.initialize();

    expect(controller.document).toBeNull();
    expect(controller.loading).toBe(true);
    expect(storage.save).not.toHaveBeenCalled();

    load.resolve(savedDocument);
    await initialization;

    expect(controller.document).toEqual(savedDocument);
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

    expect(controller.document?.items).toHaveLength(1);
    expect(controller.document?.items[0]).toMatchObject({
      text: '',
      children: [],
    });
    expect(storage.load).toHaveBeenCalledOnce();
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('serializes writes and keeps only the newest pending snapshot', async () => {
    const firstWrite = deferred<void>();
    const written: OutlineDocument[] = [];
    let activeWrites = 0;
    let maximumActiveWrites = 0;
    const storage: OutlineStorage = {
      load: vi.fn(async () => savedDocument),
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

    expect(written.map((snapshot) => snapshot.items[0].text)).toEqual(['one']);
    expect(controller.document?.items[0].text).toBe('three');

    firstWrite.resolve();
    await idle;

    expect(written.map((snapshot) => snapshot.items[0].text)).toEqual([
      'one',
      'three',
    ]);
    expect(maximumActiveWrites).toBe(1);
    expect(controller.persistenceStatus).toBe('saved');
  });
});
