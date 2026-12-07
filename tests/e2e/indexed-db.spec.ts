import { expect, test, type Page } from '@playwright/test';

const library = {
  version: 2,
  documents: [
    {
      id: 'one',
      title: 'First document',
      items: [
        {
          id: 'parent',
          content: [
            { type: 'text', text: 'Saved parent' },
            { type: 'reference', targetDocumentId: 'two' },
          ],
          children: [
            {
              id: 'child',
              content: [{ type: 'text', text: 'Saved child' }],
              children: [],
            },
          ],
        },
      ],
    },
    { id: 'two', title: 'Second document', items: [] },
  ],
  activeDocumentId: 'one',
};

const legacy = {
  version: 1,
  items: [
    {
      id: 'parent',
      text: 'Legacy parent',
      children: [{ id: 'child', text: 'Legacy child', children: [] }],
    },
  ],
};

async function putRaw(page: Page, key: string, value: unknown) {
  await page.evaluate(
    async ({ key: storedKey, value: storedValue }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('outline-editor', 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains('workspace')) {
            request.result.createObjectStore('workspace');
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('workspace', 'readwrite');
        transaction.objectStore('workspace').put(storedValue, storedKey);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      database.close();
    },
    { key, value },
  );
}

async function readRaw(page: Page, key: string) {
  return page.evaluate(async (storedKey) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('outline-editor', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result = await new Promise<unknown>((resolve, reject) => {
      const transaction = database.transaction('workspace', 'readonly');
      const request = transaction.objectStore('workspace').get(storedKey);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return result;
  }, key);
}

test('round-trips a version 2 library under the library key', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (snapshot) => {
    const {
      createIndexedDbAdapter,
      DATABASE_NAME,
      STORE_NAME,
      LIBRARY_KEY,
      WORKSPACE_KEY,
    } = await import('/src/storage/indexed-db.ts');
    const adapter = createIndexedDbAdapter();
    const initial = await adapter.load();
    await adapter.save(snapshot);
    const restored = await adapter.load();

    const inspection = await new Promise<{
      version: number;
      stores: string[];
      rawLibrary: unknown;
      rawLegacy: unknown;
    }>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const libraryRead = store.get(LIBRARY_KEY);
        const legacyRead = store.get(WORKSPACE_KEY);
        transaction.oncomplete = () => {
          resolve({
            version: database.version,
            stores: Array.from(database.objectStoreNames),
            rawLibrary: libraryRead.result,
            rawLegacy: legacyRead.result,
          });
          database.close();
        };
        transaction.onerror = () => reject(transaction.error);
      };
      request.onerror = () => reject(request.error);
    });

    return { initial, restored, inspection };
  }, library);

  expect(result.initial).toBeNull();
  expect(result.restored).toEqual({ library, migrationRequired: false });
  expect(result.inspection).toEqual({
    version: 1,
    stores: ['workspace'],
    rawLibrary: library,
    rawLegacy: undefined,
  });
});

test('migrates raw version 1 data once and preserves the legacy record', async ({
  page,
}) => {
  await page.goto('/');
  await putRaw(page, 'outline', legacy);

  const first = await page.evaluate(async () => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    const adapter = createIndexedDbAdapter();
    const loaded = await adapter.load();
    if (!loaded) throw new Error('Expected a legacy snapshot');
    await adapter.save(loaded.library);
    const repeated = await adapter.load();
    return { loaded, repeated };
  });

  expect(first.loaded.migrationRequired).toBe(true);
  expect(first.loaded.library.version).toBe(2);
  expect(first.loaded.library.documents).toHaveLength(1);
  expect(first.loaded.library.documents[0].title).toBe('Untitled document');
  expect(first.loaded.library.activeDocumentId).toBe(
    first.loaded.library.documents[0].id,
  );
  expect(first.loaded.library.documents[0].items).toEqual([
    {
      id: 'parent',
      content: [{ type: 'text', text: 'Legacy parent' }],
      children: [
        {
          id: 'child',
          content: [{ type: 'text', text: 'Legacy child' }],
          children: [],
        },
      ],
    },
  ]);
  expect(first.repeated).toEqual({
    library: first.loaded.library,
    migrationRequired: false,
  });
  expect(await readRaw(page, 'outline')).toEqual(legacy);
  expect(await readRaw(page, 'library')).toEqual(first.loaded.library);
});

test('migrates a zero-item legacy document without inventing an item', async ({
  page,
}) => {
  await page.goto('/');
  await putRaw(page, 'outline', { version: 1, items: [] });

  const result = await page.evaluate(async () => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    return createIndexedDbAdapter().load();
  });

  expect(result?.migrationRequired).toBe(true);
  expect(result?.library.documents).toHaveLength(1);
  expect(result?.library.documents[0].items).toEqual([]);
});

test('rejects malformed library and legacy data at the validation boundary', async ({
  page,
}) => {
  await page.goto('/');
  await putRaw(page, 'library', {
    version: 2,
    documents: [
      {
        id: 'bad',
        title: 'Bad',
        items: [{ id: 'bad', content: [{ type: 'text', text: 42 }], children: [] }],
      },
    ],
    activeDocumentId: 'bad',
  });

  const libraryError = await page.evaluate(async () => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    try {
      await createIndexedDbAdapter().load();
      return null;
    } catch (caught) {
      return caught instanceof Error ? caught.message : String(caught);
    }
  });
  expect(libraryError).toMatch(/Invalid document library/);

  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('outline-editor', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('workspace', 'readwrite');
      transaction.objectStore('workspace').delete('library');
      transaction.objectStore('workspace').put(
        { version: 1, items: [{ id: 'bad', text: 42, children: [] }] },
        'outline',
      );
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  });

  const legacyError = await page.evaluate(async () => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    try {
      await createIndexedDbAdapter().load();
      return null;
    } catch (caught) {
      return caught instanceof Error ? caught.message : String(caught);
    }
  });
  expect(legacyError).toMatch(/Invalid outline document/);
});

test('does not fall back to legacy data when an existing library is invalid', async ({
  page,
}) => {
  await page.goto('/');
  await putRaw(page, 'outline', legacy);
  await putRaw(page, 'library', {
    version: 2,
    documents: [],
    activeDocumentId: 'missing',
  });

  const error = await page.evaluate(async () => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    try {
      await createIndexedDbAdapter().load();
      return null;
    } catch (caught) {
      return caught instanceof Error ? caught.message : String(caught);
    }
  });

  expect(error).toMatch(/Invalid document library/);
  expect(await readRaw(page, 'outline')).toEqual(legacy);
});
