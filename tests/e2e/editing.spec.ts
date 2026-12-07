import { expect, test, type Page } from '@playwright/test';

const nestedDocument = {
  version: 1,
  items: [
    {
      id: 'parent',
      text: '',
      children: [
        {
          id: 'child',
          text: '',
          children: [{ id: 'grandchild', text: 'Grandchild', children: [] }],
        },
      ],
    },
    { id: 'following', text: 'Following', children: [] },
  ],
};

async function seedDocument(page: Page, document: typeof nestedDocument) {
  await page.goto('/');
  await page.evaluate(async (snapshot) => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    await createIndexedDbAdapter().save(snapshot);
  }, document);
  await page.reload();
}

function inputById(page: Page, id: string) {
  return page.locator(`input[data-item-id="${id}"]`);
}

test('text editing and Enter update the outline and focus the inserted item', async ({
  page,
}) => {
  await page.goto('/');
  const first = page.getByRole('textbox', { name: 'Outline item' });

  await first.fill('First item');
  await expect(first).toHaveValue('First item');
  await first.press('Enter');

  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(2);
  await expect(inputs.nth(0)).toHaveValue('First item');
  await expect(inputs.nth(1)).toHaveValue('');
  await expect(inputs.nth(1)).toBeFocused();
});

test('Enter inserts a sibling after the complete subtree', async ({ page }) => {
  await seedDocument(page, nestedDocument);
  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(4);

  await inputById(page, 'parent').press('Enter');

  await expect(inputs).toHaveCount(5);
  await expect(inputs.nth(3)).toHaveValue('');
  await expect(inputs.nth(3)).toBeFocused();
  await expect(inputs.nth(3)).toHaveAttribute('data-depth', '0');
  await expect(inputs.nth(4)).toHaveValue('Following');
});

test('Backspace preserves an empty parent and deletes an empty leaf with adjacent focus', async ({
  page,
}) => {
  await seedDocument(page, nestedDocument);
  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(4);

  await inputById(page, 'parent').press('Backspace');
  await expect(inputs).toHaveCount(4);
  await expect(inputById(page, 'parent')).toBeFocused();
  await expect(inputById(page, 'grandchild')).toHaveValue('Grandchild');

  await inputById(page, 'grandchild').fill('');
  await inputById(page, 'grandchild').press('Backspace');
  await expect(inputById(page, 'grandchild')).toHaveCount(0);
  await expect(inputs).toHaveCount(3);
  await expect(inputById(page, 'child')).toBeFocused();

  await inputById(page, 'child').press('Backspace');
  await expect(inputById(page, 'child')).toHaveCount(0);
  await expect(inputs).toHaveCount(2);
  await expect(inputById(page, 'parent')).toBeFocused();
});
