import { expect, test, type Page } from '@playwright/test';

const library = {
  version: 2,
  documents: [
    {
      id: 'active',
      title: 'Active document',
      items: [
        { id: 'source', content: [{ type: 'text', text: '' }], children: [] },
        {
          id: 'following',
          content: [{ type: 'text', text: 'Following item' }],
          children: [],
        },
      ],
    },
    {
      id: 'alpha',
      title: 'Alpha notes',
      items: [{ id: 'alpha-item', content: [{ type: 'text', text: 'Alpha body' }], children: [] }],
    },
    {
      id: 'alphabet',
      title: 'Alphabet',
      items: [{ id: 'alphabet-item', content: [{ type: 'text', text: 'Alphabet body' }], children: [] }],
    },
    {
      id: 'beta',
      title: 'Project Alpha',
      items: [{ id: 'beta-item', content: [{ type: 'text', text: 'Project body' }], children: [] }],
    },
    {
      id: 'punctuation',
      title: 'R&D / 東京 ✨',
      items: [{ id: 'punctuation-item', content: [{ type: 'text', text: 'Punctuation body' }], children: [] }],
    },
    {
      id: 'quarterly',
      title: 'Quarterly planning notes',
      items: [{ id: 'quarterly-item', content: [{ type: 'text', text: 'Quarterly body' }], children: [] }],
    },
  ],
  activeDocumentId: 'active',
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

function editor(page: Page) {
  return page.locator('.outline-input[data-item-id="source"]');
}

function picker(page: Page) {
  return page.locator('[data-document-picker]');
}

async function expectLogicalCaret(page: Page, expected: number) {
  const caret = await editor(page).evaluate(async (element) => {
    const { getInlineCaret } = await import('/src/editor/inline-editor.ts');
    return getInlineCaret(element as HTMLElement);
  });
  expect(caret).toBe(expected);
}

test('filters titles with prefix ranking, self-exclusion, whitespace, and punctuation', async ({
  page,
}) => {
  await seedLibrary(page);
  const source = editor(page);

  await source.fill('@ALPHA');
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).getByRole('option')).toHaveText([
    'Alpha notes',
    'Alphabet',
    'Project Alpha',
  ]);
  await expect(picker(page).getByRole('option', { name: 'Active document' })).toHaveCount(0);

  await source.fill('@planning notes');
  await expect(picker(page).getByRole('option')).toHaveText([
    'Quarterly planning notes',
  ]);

  await source.fill('@&D / 東京');
  await expect(picker(page).getByRole('option')).toHaveText(['R&D / 東京 ✨']);
});

test('Escape, caret movement, and outside clicks cancel without removing literal text', async ({
  page,
}) => {
  await seedLibrary(page);
  const source = editor(page);

  await source.fill('Keep @Alpha literal');
  await expect(picker(page)).toBeVisible();
  await source.press('Escape');
  await expect(picker(page)).toHaveCount(0);
  await expect(source).toHaveText('Keep @Alpha literal');
  await expect(source.getByRole('link')).toHaveCount(0);

  await source.press('Home');
  await expect(picker(page)).toHaveCount(0);
  await expect(source).toHaveText('Keep @Alpha literal');

  await source.press('End');
  await expect(picker(page)).toBeVisible();
  await page.getByLabel('Document title', { exact: true }).click();
  await expect(picker(page)).toHaveCount(0);
  await expect(source).toHaveText('Keep @Alpha literal');
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(2);
});

test('composition input cannot open or choose a completion', async ({ page }) => {
  await seedLibrary(page);
  const source = editor(page);
  await source.fill('@');
  await expect(picker(page)).toBeVisible();

  await source.evaluate((element) => {
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    element.textContent = '@漢';
    element.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        inputType: 'insertCompositionText',
        data: '漢',
        isComposing: true,
      }),
    );
    element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        isComposing: true,
      }),
    );
  });

  await expect(picker(page)).toHaveCount(0);
  await expect(source).toHaveText('@漢');
  await expect(source.getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(2);
});

test('keyboard selection inserts an atomic reference at the caret without item commands', async ({
  page,
}) => {
  await seedLibrary(page);
  const source = editor(page);
  await source.fill('Hello @Al');
  await source.press('ArrowDown');
  await expect(picker(page).getByRole('option', { name: 'Alphabet' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await source.press('Enter');

  await expect(picker(page)).toHaveCount(0);
  await expect(source.getByRole('link', { name: 'Document reference: @Alphabet' })).toBeVisible();
  await expect(source).toHaveText('Hello @Alphabet');
  await expect(source).toBeFocused();
  await expectLogicalCaret(page, 7);
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(2);
  await expect(page.locator('.outline-input[data-item-id="following"]')).toHaveText(
    'Following item',
  );
});

test('mouse and keyboard insert multiple references at the start, middle, and end', async ({
  page,
}) => {
  await seedLibrary(page);
  const source = editor(page);

  await source.fill('@Al');
  await picker(page).getByRole('option', { name: 'Alpha notes', exact: true }).click();
  await expectLogicalCaret(page, 1);

  await source.pressSequentially(' middle @Alph');
  await source.press('ArrowDown');
  await expect(
    picker(page).getByRole('option', { name: 'Alphabet', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await source.press('Enter');
  await expect(source.getByRole('link')).toHaveCount(2);

  await source.pressSequentially(' end @&D / 東京');
  await picker(page).getByRole('option', { name: 'R&D / 東京 ✨', exact: true }).click();

  await expect(source.getByRole('link')).toHaveCount(3);
  await expect(source.getByRole('link', { name: 'Document reference: @Alpha notes' })).toBeVisible();
  await expect(source.getByRole('link', { name: 'Document reference: @Alphabet' })).toBeVisible();
  await expect(source.getByRole('link', { name: 'Document reference: @R&D / 東京 ✨' })).toBeVisible();
  await expectLogicalCaret(page, 16);
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(2);
});

test('no-match completion consumes navigation and Enter without changing the outline', async ({
  page,
}) => {
  await seedLibrary(page);
  const source = editor(page);
  await source.fill('@no such document');
  await expect(picker(page).getByText('No matching documents')).toBeVisible();

  await source.press('ArrowDown');
  await source.press('Shift+ArrowDown');
  await source.press('Enter');

  await expect(picker(page)).toHaveCount(0);
  await expect(source).toHaveText('@no such document');
  await expect(source.getByRole('link')).toHaveCount(0);
  await expect(page.locator('.outline-input')).toHaveCount(2);
  await expect(page.locator('.outline-input').nth(0)).toHaveAttribute(
    'data-item-id',
    'source',
  );
  await expect(page.locator('.outline-input').nth(1)).toHaveAttribute(
    'data-item-id',
    'following',
  );
});

test('reference links navigate by mouse and keyboard without adding items', async ({
  page,
}) => {
  await seedLibrary(page);
  const source = editor(page);
  await source.fill('@Alphabet');
  await source.press('Enter');
  const link = source.getByRole('link', { name: 'Document reference: @Alphabet' });

  await link.click();
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue('Alphabet');
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveText(
    'Alphabet body',
  );

  await page.getByRole('button', { name: 'Active document', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(2);
  await link.focus();
  await link.press('Enter');
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue('Alphabet');

  await page.getByRole('button', { name: 'Active document', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Outline item' })).toHaveCount(2);
  await expect(page.locator('.outline-input[data-item-id="following"]')).toHaveText(
    'Following item',
  );
});

test('target renames update labels while stable targets and inline positions survive reload', async ({
  page,
}) => {
  await seedLibrary(page);
  const source = editor(page);
  await source.fill('Before @Alpha');
  await source.press('Enter');
  await source.pressSequentially(' after');

  await page.getByRole('button', { name: 'Alpha notes', exact: true }).click();
  const title = page.getByLabel('Document title', { exact: true });
  await title.fill('Renamed target');
  await title.press('Enter');
  await page.getByRole('button', { name: 'Active document', exact: true }).click();

  const renamedLink = source.getByRole('link', {
    name: 'Document reference: @Renamed target',
  });
  await expect(renamedLink).toBeVisible();
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();
  const storedContent = await page.evaluate(async () => {
    const { createIndexedDbAdapter } = await import(
      '/src/storage/indexed-db.ts'
    );
    const restored = await createIndexedDbAdapter().load();
    return restored?.library.documents.find(
      (document) => document.id === 'active',
    )?.items[0].content;
  });
  expect(storedContent).toEqual([
    { type: 'text', text: 'Before ' },
    { type: 'reference', targetDocumentId: 'alpha' },
    { type: 'text', text: ' after' },
  ]);

  await page.reload();
  await expect(
    editor(page).getByRole('link', {
      name: 'Document reference: @Renamed target',
    }),
  ).toBeVisible();
  await editor(page).getByRole('link').click();
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Renamed target',
  );
});
