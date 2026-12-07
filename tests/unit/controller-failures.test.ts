import { describe, expect, it, vi } from 'vitest';
import type { ReactiveControllerHost } from 'lit';
import type { OutlineDocument } from '../../src/model/document';
import type { OutlineStorage } from '../../src/storage/indexed-db';
import { OutlineController } from '../../src/state/outline-controller';

function createHost(): ReactiveControllerHost {
  return {
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
}

const savedDocument: OutlineDocument = {
  version: 1,
  items: [{ id: 'root', text: 'Saved', children: [] }],
};

describe('outline controller storage failures', () => {
  it('exposes unavailable storage while retaining an editable in-memory document', async () => {
    const storage: OutlineStorage = {
      load: vi.fn(async () => {
        throw new Error('Storage denied');
      }),
      save: vi.fn(async () => {}),
    };
    const controller = new OutlineController(createHost(), storage);

    await controller.initialize();

    expect(controller.persistenceStatus).toBe('unavailable');
    expect(controller.loading).toBe(false);
    expect(controller.document?.items).toHaveLength(1);
    expect(controller.document?.items[0].text).toBe('');
    expect(storage.save).not.toHaveBeenCalled();

    const id = controller.document?.items[0].id;
    expect(id).toBeDefined();
    controller.updateText(id!, 'Still editable');
    expect(controller.document?.items[0].text).toBe('Still editable');
  });

  it('exposes a failed write without discarding the edited state', async () => {
    const host = createHost();
    const storage: OutlineStorage = {
      load: vi.fn(async () => savedDocument),
      save: vi.fn(async () => {
        throw new Error('Write failed');
      }),
    };
    const controller = new OutlineController(host, storage);
    await controller.initialize();

    controller.updateText('root', 'Keep this edit');
    await controller.whenIdle();

    expect(controller.persistenceStatus).toBe('error');
    expect(controller.document?.items[0].text).toBe('Keep this edit');
    expect(host.requestUpdate).toHaveBeenCalled();
  });

  it('keeps editing usable and can save a later snapshot after a failure', async () => {
    const storage: OutlineStorage = {
      load: vi.fn(async () => savedDocument),
      save: vi
        .fn(async () => {})
        .mockRejectedValueOnce(new Error('Transient failure')),
    };
    const controller = new OutlineController(createHost(), storage);
    await controller.initialize();

    controller.updateText('root', 'First edit');
    await controller.whenIdle();
    expect(controller.persistenceStatus).toBe('error');

    controller.updateText('root', 'Recovered edit');
    await controller.whenIdle();

    expect(controller.document?.items[0].text).toBe('Recovered edit');
    expect(controller.persistenceStatus).toBe('saved');
    expect(storage.save).toHaveBeenCalledTimes(2);
    expect(vi.mocked(storage.save).mock.calls[1][0].items[0].text).toBe(
      'Recovered edit',
    );
  });
});
