import { expect, test, type Page } from '@playwright/test';

const nestedLibrary = {
  version: 2,
  documents: [
    {
      id: 'document',
      title: 'Document',
      items: [
        {
          id: 'parent',
          content: [{ type: 'text', text: '' }],
          children: [
            {
              id: 'child',
              content: [{ type: 'text', text: '' }],
              children: [
                {
                  id: 'grandchild',
                  content: [{ type: 'text', text: 'Grandchild' }],
                  children: [],
                },
              ],
            },
          ],
        },
        {
          id: 'following',
          content: [{ type: 'text', text: 'Following' }],
          children: [],
        },
      ],
    },
  ],
  activeDocumentId: 'document',
};

async function seedLibrary(page: Page, library: typeof nestedLibrary) {
  await page.goto('/');
  await page.evaluate(async (snapshot) => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    await createIndexedDbAdapter().save(snapshot);
  }, library);
  await page.reload();
}

function inputById(page: Page, id: string) {
  return page.locator(`.outline-input[data-item-id="${id}"]`);
}

test('contenteditable text editing and Enter update the outline and focus the inserted item', async ({
  page,
}) => {
  await page.goto('/');
  const first = page.getByRole('textbox', { name: 'Outline item' });

  await expect(first).toHaveAttribute('contenteditable', 'true');
  await expect(first).toHaveAttribute('aria-multiline', 'false');
  await first.fill('First item');
  await expect(first).toHaveText('First item');
  await first.press('Enter');

  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(2);
  await expect(inputs.nth(0)).toHaveText('First item');
  await expect(inputs.nth(1)).toHaveText('');
  await expect(inputs.nth(1)).toBeFocused();
});

test('structural rendering restores both focus and the logical caret', async ({
  page,
}) => {
  await seedLibrary(page, nestedLibrary);
  const editor = inputById(page, 'following');
  await editor.focus();
  await editor.evaluate((element) => {
    const selection = window.getSelection()!;
    const range = document.createRange();
    range.setStart(element.firstChild!, 4);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  });

  await editor.press('Shift+ArrowUp');

  await expect(editor).toBeFocused();
  const caret = await editor.evaluate(async (element) => {
    const { getInlineCaret } = await import('/src/editor/inline-editor.ts');
    return getInlineCaret(element as HTMLElement);
  });
  expect(caret).toBe(4);
});

test('paste keeps an item on one line', async ({ page }) => {
  await page.goto('/');
  const first = page.getByRole('textbox', { name: 'Outline item' });

  await first.focus();
  await first.evaluate((editor) => {
    const clipboard = new DataTransfer();
    clipboard.setData('text/plain', 'first\nsecond\r\nthird');
    editor.dispatchEvent(
      new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: clipboard,
      }),
    );
  });

  await expect(first).toHaveText('first second third');
  await expect(first).toHaveAttribute('aria-multiline', 'false');
});

test('Enter inserts a sibling after the complete subtree', async ({ page }) => {
  await seedLibrary(page, nestedLibrary);
  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(4);

  await inputById(page, 'parent').press('Enter');

  await expect(inputs).toHaveCount(5);
  await expect(inputs.nth(3)).toHaveText('');
  await expect(inputs.nth(3)).toBeFocused();
  await expect(inputs.nth(3)).toHaveAttribute('data-depth', '0');
  await expect(inputs.nth(4)).toHaveText('Following');
});

test('Backspace preserves an empty parent and deletes an empty leaf with adjacent focus', async ({
  page,
}) => {
  await seedLibrary(page, nestedLibrary);
  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(4);

  await inputById(page, 'parent').press('Backspace');
  await expect(inputs).toHaveCount(4);
  await expect(inputById(page, 'parent')).toBeFocused();
  await expect(inputById(page, 'grandchild')).toHaveText('Grandchild');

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

test('editing around an atomic link preserves its reference segment', async ({
  page,
}) => {
  const withReference = structuredClone(nestedLibrary);
  withReference.documents.push({ id: 'target', title: 'Target', items: [] });
  withReference.documents[0].items[0].content = [
    { type: 'text', text: 'Before ' },
    { type: 'reference', targetDocumentId: 'target' },
    { type: 'text', text: ' after' },
  ];
  await seedLibrary(page, withReference);
  const editor = inputById(page, 'parent');
  const reference = editor.getByRole('link', {
    name: 'Document reference: @Target',
  });

  await expect(reference).toHaveAttribute('contenteditable', 'false');
  await editor.focus();
  await editor.press('End');
  await editor.pressSequentially('!');
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();

  const content = await page.evaluate(async () => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    const restored = await createIndexedDbAdapter().load();
    return restored?.library.documents[0].items[0].content;
  });
  expect(content).toEqual([
    { type: 'text', text: 'Before ' },
    { type: 'reference', targetDocumentId: 'target' },
    { type: 'text', text: ' after!' },
  ]);
});
