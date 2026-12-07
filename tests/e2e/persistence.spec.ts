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
    await expect(inputs.nth(index)).toHaveValue(item.text);
    await expect(inputs.nth(index)).toHaveAttribute('data-depth', item.depth);
  }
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
