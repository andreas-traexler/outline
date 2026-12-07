import { expect, test, type Page } from '@playwright/test';

const document = {
  version: 1,
  items: [
    {
      id: 'a',
      text: 'A',
      children: [{ id: 'a-child', text: 'A child', children: [] }],
    },
    {
      id: 'b',
      text: 'B',
      children: [{ id: 'b-child', text: 'B child', children: [] }],
    },
    { id: 'c', text: 'C', children: [] },
  ],
};

function inputById(page: Page, id: string) {
  return page.locator(`input[data-item-id="${id}"]`);
}

test('Tab and Shift+Tab move complete subtrees and retain focus', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async (snapshot) => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    await createIndexedDbAdapter().save(snapshot);
  }, document);
  await page.reload();

  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(5);
  await inputById(page, 'b').press('Tab');

  await expect(inputs).toHaveCount(5);
  await expect(inputs.nth(2)).toHaveValue('B');
  await expect(inputs.nth(2)).toHaveAttribute('data-depth', '1');
  await expect(inputs.nth(3)).toHaveValue('B child');
  await expect(inputs.nth(3)).toHaveAttribute('data-depth', '2');
  await expect(inputById(page, 'b')).toBeFocused();
  await expect(inputs.nth(4)).toHaveValue('C');

  await inputById(page, 'b').press('Shift+Tab');

  await expect(inputs.nth(1)).toHaveValue('A child');
  await expect(inputs.nth(2)).toHaveValue('B');
  await expect(inputs.nth(2)).toHaveAttribute('data-depth', '0');
  await expect(inputs.nth(3)).toHaveValue('B child');
  await expect(inputs.nth(3)).toHaveAttribute('data-depth', '1');
  await expect(inputById(page, 'b')).toBeFocused();
});

test('unavailable indentation operations leave structure and focus unchanged', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async (snapshot) => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    await createIndexedDbAdapter().save(snapshot);
  }, document);
  await page.reload();

  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(5);
  const before = await inputs.evaluateAll((elements) =>
    elements.map((element) => ({
      id: element.getAttribute('data-item-id'),
      depth: element.getAttribute('data-depth'),
    })),
  );

  await inputById(page, 'a').press('Shift+Tab');
  await expect(inputById(page, 'a')).toBeFocused();
  await inputById(page, 'a-child').press('Tab');
  await expect(inputById(page, 'a-child')).toBeFocused();

  await expect(inputs).toHaveCount(5);
  expect(
    await inputs.evaluateAll((elements) =>
      elements.map((element) => ({
        id: element.getAttribute('data-item-id'),
        depth: element.getAttribute('data-depth'),
      })),
    ),
  ).toEqual(before);
});
