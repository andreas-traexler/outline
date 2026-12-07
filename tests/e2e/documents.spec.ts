import { expect, test, type Page } from '@playwright/test';

const library = {
  version: 2,
  documents: [
    {
      id: 'one',
      title: 'First document',
      items: [
        { id: 'one-item', content: [{ type: 'text', text: 'First body' }], children: [] },
      ],
    },
    {
      id: 'two',
      title: 'Second document',
      items: [
        { id: 'two-item', content: [{ type: 'text', text: 'Second body' }], children: [] },
      ],
    },
  ],
  activeDocumentId: 'one',
};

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

function documentButton(page: Page, title: string) {
  return page.getByRole('button', { name: title, exact: true });
}

test('sidebar lists documents in creation order and switches isolated outlines', async ({
  page,
}) => {
  await seedLibrary(page);
  const buttons = page.locator('.document-select');

  await expect(buttons).toHaveCount(2);
  await expect(buttons.nth(0)).toHaveText('First document');
  await expect(buttons.nth(1)).toHaveText('Second document');
  await expect(buttons.nth(0)).toHaveAttribute('aria-current', 'page');
  await expect(buttons.nth(1)).not.toHaveAttribute('aria-current');
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'First document',
  );
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveText(
    'First body',
  );

  await documentButton(page, 'Second document').click();

  await expect(buttons.nth(0)).not.toHaveAttribute('aria-current');
  await expect(buttons.nth(1)).toHaveAttribute('aria-current', 'page');
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Second document',
  );
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveText(
    'Second body',
  );

  await documentButton(page, 'First document').click();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveText(
    'First body',
  );
});

test('new documents receive unique defaults, open immediately, and persist in order', async ({
  page,
}) => {
  await page.goto('/');
  const newDocument = documentButton(page, 'New document');

  await newDocument.click();
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Untitled document 2',
  );
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveText('');
  await newDocument.click();
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Untitled document 3',
  );

  await expect(page.locator('.document-select')).toHaveText([
    'Untitled document',
    'Untitled document 2',
    'Untitled document 3',
  ]);
  await page.getByRole('textbox', { name: 'Outline item' }).fill('Third body');
  await documentButton(page, 'Untitled document 2').click();
  await page.getByRole('textbox', { name: 'Outline item' }).fill('Second body');
  await documentButton(page, 'Untitled document 3').click();
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();

  await page.reload();

  await expect(page.locator('.document-select')).toHaveText([
    'Untitled document',
    'Untitled document 2',
    'Untitled document 3',
  ]);
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Untitled document 3',
  );
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveText(
    'Third body',
  );
  await documentButton(page, 'Untitled document 2').click();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveText(
    'Second body',
  );
});

test('empty documents stay empty across navigation and reload', async ({ page }) => {
  await page.goto('/');
  const firstEditor = page.getByRole('textbox', { name: 'Outline item' });
  await firstEditor.press('Backspace');
  await expect(page.getByText('This outline is empty.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(0);

  await documentButton(page, 'New document').click();
  await documentButton(page, 'Untitled document').click();
  await expect(page.getByText('This outline is empty.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(0);
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Untitled document',
  );
  await expect(page.getByText('This outline is empty.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(0);
});

test('title drafts commit, trim, cancel, and show blank or duplicate validation', async ({
  page,
}) => {
  await seedLibrary(page);
  const title = page.getByLabel('Document title', { exact: true });
  const itemCount = await page.getByRole('textbox', { name: 'Outline item' }).count();

  await title.fill('  Zürich / プロジェクト ✨  ');
  await title.press('Enter');
  await expect(title).toHaveValue('Zürich / プロジェクト ✨');
  await expect(documentButton(page, 'Zürich / プロジェクト ✨')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(
    itemCount,
  );

  await title.fill('Discarded draft');
  await title.press('Escape');
  await expect(title).toHaveValue('Zürich / プロジェクト ✨');

  await title.fill('   ');
  await title.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'Document title cannot be blank.',
  );
  await expect(documentButton(page, 'Zürich / プロジェクト ✨')).toBeVisible();

  await title.fill(' second DOCUMENT ');
  await title.press('Tab');
  await expect(page.getByRole('alert')).toHaveText(
    'Document titles must be unique.',
  );
  await expect(documentButton(page, 'Zürich / プロジェクト ✨')).toBeVisible();

  await title.fill(' Final title ');
  await title.press('Tab');
  await expect(title).toHaveValue('Final title');
  await expect(documentButton(page, 'Final title')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Final title',
  );
  await expect(documentButton(page, 'Final title')).toBeVisible();
});

test('a delayed structural focus callback cannot steal focus after a rapid switch', async ({
  page,
}) => {
  await seedLibrary(page);
  const firstEditor = page.locator('.outline-input[data-item-id="one-item"]');
  const secondButton = documentButton(page, 'Second document');
  await firstEditor.focus();

  await page.evaluate(() => {
    const root = document.querySelector('outline-app')!.shadowRoot!;
    const editor = root.querySelector<HTMLElement>(
      '.outline-input[data-item-id="one-item"]',
    )!;
    editor.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    );
    const other = root.querySelector<HTMLButtonElement>(
      '.document-select[data-document-id="two"]',
    )!;
    other.focus();
    other.click();
  });

  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Second document',
  );
  await expect(secondButton).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveText(
    'Second body',
  );

  await documentButton(page, 'First document').click();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(2);
});
