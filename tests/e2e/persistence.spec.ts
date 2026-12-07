import { expect, test, type Page } from '@playwright/test';

function outlineInputs(page: Page) {
  return page.getByRole('textbox', { name: 'Outline item' });
}

async function expectOutline(
  page: Page,
  expected: Array<{ text: string; depth: string }>,
) {
  const inputs = outlineInputs(page);
  await expect(inputs).toHaveCount(expected.length);
  for (const [index, item] of expected.entries()) {
    await expect(inputs.nth(index)).toHaveText(item.text);
    await expect(inputs.nth(index)).toHaveAttribute('data-depth', item.depth);
  }
}

async function putRaw(page: Page, key: string, value: unknown) {
  await page.evaluate(
    async ({ key: storedKey, value: storedValue }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('outline-editor', 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('workspace', 'readwrite');
        transaction.objectStore('workspace').put(storedValue, storedKey);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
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
    const value = await new Promise<unknown>((resolve, reject) => {
      const transaction = database.transaction('workspace', 'readonly');
      const request = transaction.objectStore('workspace').get(storedKey);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return value;
  }, key);
}

test('text, hierarchy, and sibling order automatically survive reload', async ({
  page,
}) => {
  await page.goto('/');
  const inputs = outlineInputs(page);
  await expect(inputs).toHaveCount(1);

  await inputs.nth(0).fill('Parent');
  await inputs.nth(0).press('Enter');
  await inputs.nth(1).fill('Child');
  await inputs.nth(1).press('Tab');
  await inputs.nth(1).press('Enter');
  await inputs.nth(2).fill('Second child');
  await inputs.nth(2).press('Shift+ArrowUp');

  const expected = [
    { text: 'Parent', depth: '0' },
    { text: 'Second child', depth: '1' },
    { text: 'Child', depth: '1' },
  ];
  await expectOutline(page, expected);
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();

  await page.reload();
  await expectOutline(page, expected);
});

test('reload restores the saved active document and every document edit', async ({
  page,
}) => {
  const library = {
    version: 2,
    documents: [
      {
        id: 'one',
        title: 'One',
        items: [
          { id: 'one-item', content: [{ type: 'text', text: 'First' }], children: [] },
        ],
      },
      {
        id: 'two',
        title: 'Two',
        items: [
          { id: 'two-item', content: [{ type: 'text', text: 'Second' }], children: [] },
        ],
      },
    ],
    activeDocumentId: 'two',
  };
  await page.goto('/');
  await putRaw(page, 'library', library);
  await page.reload();
  await expectOutline(page, [{ text: 'Second', depth: '0' }]);

  await outlineInputs(page).fill('Second edited');
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();
  await page.reload();

  await expectOutline(page, [{ text: 'Second edited', depth: '0' }]);
  const restored = await readRaw(page, 'library');
  expect(restored).toMatchObject({
    activeDocumentId: 'two',
    documents: [
      { id: 'one', items: [{ content: [{ type: 'text', text: 'First' }] }] },
      { id: 'two', items: [{ content: [{ type: 'text', text: 'Second edited' }] }] },
    ],
  });
});

test('legacy data migrates on reload without replacing the legacy record', async ({
  page,
}) => {
  const legacy = {
    version: 1,
    items: [
      {
        id: 'legacy-parent',
        text: 'Legacy parent',
        children: [{ id: 'legacy-child', text: 'Legacy child', children: [] }],
      },
    ],
  };
  await page.goto('/');
  await putRaw(page, 'outline', legacy);
  await page.reload();

  await expectOutline(page, [
    { text: 'Legacy parent', depth: '0' },
    { text: 'Legacy child', depth: '1' },
  ]);
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();
  const migrated = await readRaw(page, 'library');
  expect(migrated).toMatchObject({
    version: 2,
    documents: [
      {
        title: 'Untitled document',
        items: [
          {
            id: 'legacy-parent',
            content: [{ type: 'text', text: 'Legacy parent' }],
            children: [
              {
                id: 'legacy-child',
                content: [{ type: 'text', text: 'Legacy child' }],
              },
            ],
          },
        ],
      },
    ],
  });
  expect(await readRaw(page, 'outline')).toEqual(legacy);

  await page.reload();
  await expectOutline(page, [
    { text: 'Legacy parent', depth: '0' },
    { text: 'Legacy child', depth: '1' },
  ]);
  expect(await readRaw(page, 'library')).toEqual(migrated);
});

test('unavailable IndexedDB leaves the in-memory outline editable with a warning', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(indexedDB, 'open', {
      configurable: true,
      value: () => {
        throw new DOMException('Injected storage denial', 'SecurityError');
      },
    });
  });
  await page.goto('/');

  await expect(
    page.getByText('Browser storage is unavailable. Changes may not persist.'),
  ).toBeVisible();
  const inputs = outlineInputs(page);
  await expect(inputs).toHaveCount(1);
  await inputs.nth(0).fill('Still editable');
  await inputs.nth(0).press('Enter');

  await expectOutline(page, [
    { text: 'Still editable', depth: '0' },
    { text: '', depth: '0' },
  ]);
  await expect(
    page.getByText('Changes could not be saved. Changes may not persist.'),
  ).toBeVisible();
});

test('a failed IndexedDB write is visible and does not block later editing', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(IDBObjectStore.prototype, 'put', {
      configurable: true,
      value: () => {
        throw new DOMException('Injected write failure', 'QuotaExceededError');
      },
    });
  });
  await page.goto('/');

  const inputs = outlineInputs(page);
  await expect(inputs).toHaveCount(1);
  await inputs.nth(0).fill('Retained in memory');
  await expect(
    page.getByText('Changes could not be saved. Changes may not persist.'),
  ).toBeVisible();

  await inputs.nth(0).press('Enter');
  await inputs.nth(1).fill('Also retained');
  await expectOutline(page, [
    { text: 'Retained in memory', depth: '0' },
    { text: 'Also retained', depth: '0' },
  ]);
  await expect(page.getByRole('alert')).toBeVisible();
});
