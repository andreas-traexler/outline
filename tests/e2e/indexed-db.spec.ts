import { expect, test } from '@playwright/test';

const document = {
  version: 1,
  items: [
    {
      id: 'parent',
      text: 'Saved parent',
      children: [{ id: 'child', text: 'Saved child', children: [] }],
    },
  ],
};

test('creates the native store and round-trips a versioned outline snapshot', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (snapshot) => {
    const {
      createIndexedDbAdapter,
      DATABASE_NAME,
      STORE_NAME,
      WORKSPACE_KEY,
    } = await import('/src/storage/indexed-db.ts');
    const adapter = createIndexedDbAdapter();
    const initial = await adapter.load();
    await adapter.save(snapshot);
    const restored = await adapter.load();

    const inspection = await new Promise<{
      version: number;
      stores: string[];
      raw: unknown;
    }>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction(STORE_NAME, 'readonly');
        const read = transaction.objectStore(STORE_NAME).get(WORKSPACE_KEY);
        read.onsuccess = () => {
          resolve({
            version: database.version,
            stores: Array.from(database.objectStoreNames),
            raw: read.result,
          });
          database.close();
        };
        read.onerror = () => reject(read.error);
      };
      request.onerror = () => reject(request.error);
    });

    return { initial, restored, inspection };
  }, document);

  expect(result.initial).toBeNull();
  expect(result.restored).toEqual(document);
  expect(result.inspection).toEqual({
    version: 1,
    stores: ['workspace'],
    raw: document,
  });
});

test('rejects malformed data at the storage validation boundary', async ({
  page,
}) => {
  await page.goto('/');
  const error = await page.evaluate(async () => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    const adapter = createIndexedDbAdapter();
    await adapter.save({ version: 1, items: [] });

    const raw = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('outline-editor', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = raw.transaction('workspace', 'readwrite');
      transaction.objectStore('workspace').put(
        { version: 1, items: [{ id: 'bad', text: 42, children: [] }] },
        'outline',
      );
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    raw.close();

    try {
      await adapter.load();
      return null;
    } catch (caught) {
      return caught instanceof Error ? caught.message : String(caught);
    }
  });

  expect(error).toMatch(/Invalid outline document/);
});
