import { expect, test, type Page } from '@playwright/test';

const library = {
  version: 2,
  documents: [
    {
      id: 'document',
      title: 'Document',
      items: [
        {
          id: 'a',
          content: [{ type: 'text', text: 'A' }],
          children: [
            {
              id: 'a1',
              content: [{ type: 'text', text: 'A1' }],
              children: [
                {
                  id: 'a1i',
                  content: [{ type: 'text', text: 'A1i' }],
                  children: [],
                },
              ],
            },
            { id: 'a2', content: [{ type: 'text', text: 'A2' }], children: [] },
          ],
        },
        {
          id: 'b',
          content: [{ type: 'text', text: 'B' }],
          children: [
            { id: 'b1', content: [{ type: 'text', text: 'B1' }], children: [] },
          ],
        },
        { id: 'c', content: [{ type: 'text', text: 'C' }], children: [] },
      ],
    },
  ],
  activeDocumentId: 'document',
};

function inputById(page: Page, id: string) {
  return page.locator(`.outline-input[data-item-id="${id}"]`);
}

async function seedLibrary(page: Page) {
  await page.goto('/');
  await page.evaluate(async (snapshot) => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    await createIndexedDbAdapter().save(snapshot);
  }, library);
  await page.reload();
}

async function snapshotInputs(page: Page) {
  return page
    .getByRole('textbox', { name: 'Outline item' })
    .evaluateAll((elements) =>
      elements.map((element) => ({
        id: element.getAttribute('data-item-id'),
        depth: element.getAttribute('data-depth'),
      })),
    );
}

test('Shift+ArrowUp and Shift+ArrowDown move complete subtrees with focus', async ({
  page,
}) => {
  await seedLibrary(page);
  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(7);

  await inputById(page, 'b').press('Shift+ArrowUp');
  expect((await snapshotInputs(page)).map((item) => item.id)).toEqual([
    'b',
    'b1',
    'a',
    'a1',
    'a1i',
    'a2',
    'c',
  ]);
  await expect(inputById(page, 'b1')).toHaveAttribute('data-depth', '1');
  await expect(inputById(page, 'b')).toBeFocused();

  await inputById(page, 'b').press('Shift+ArrowDown');
  expect((await snapshotInputs(page)).map((item) => item.id)).toEqual([
    'a',
    'a1',
    'a1i',
    'a2',
    'b',
    'b1',
    'c',
  ]);
  await expect(inputById(page, 'b')).toBeFocused();

  await inputById(page, 'a1').press('Shift+ArrowDown');
  expect((await snapshotInputs(page)).map((item) => item.id)).toEqual([
    'a',
    'a2',
    'a1',
    'a1i',
    'b',
    'b1',
    'c',
  ]);
  await expect(inputById(page, 'a1i')).toHaveAttribute('data-depth', '2');
  await expect(inputById(page, 'a1')).toBeFocused();

  await inputById(page, 'a1').press('Shift+ArrowUp');
  expect((await snapshotInputs(page)).map((item) => item.id)).toEqual([
    'a',
    'a1',
    'a1i',
    'a2',
    'b',
    'b1',
    'c',
  ]);
  await expect(inputById(page, 'a1')).toBeFocused();
});

test('sibling boundaries do not cross branches', async ({ page }) => {
  await seedLibrary(page);
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(7);
  const before = await snapshotInputs(page);

  await inputById(page, 'a').press('Shift+ArrowUp');
  await expect(inputById(page, 'a')).toBeFocused();
  await inputById(page, 'c').press('Shift+ArrowDown');
  await expect(inputById(page, 'c')).toBeFocused();
  await inputById(page, 'a2').press('Shift+ArrowDown');
  await expect(inputById(page, 'a2')).toBeFocused();

  expect(await snapshotInputs(page)).toEqual(before);
});
