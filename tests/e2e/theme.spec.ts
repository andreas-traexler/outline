import { expect, test, type Locator, type Page } from '@playwright/test';

const pickerLibrary = {
  version: 2,
  documents: [
    {
      id: 'active',
      title: 'Active document',
      items: [{ id: 'source', content: [{ type: 'text', text: '' }], children: [] }],
    },
    {
      id: 'alpha',
      title: 'Alpha notes',
      items: [
        { id: 'alpha-item', content: [{ type: 'text', text: 'Alpha body' }], children: [] },
      ],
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
  }, pickerLibrary);
  await page.reload();
}

function themeGroup(page: Page) {
  return page.getByRole('radiogroup', { name: 'Theme' });
}

function readStyle(locator: Locator, property: string) {
  return locator.evaluate(
    (element, prop) => getComputedStyle(element).getPropertyValue(prop),
    property,
  );
}

test('theme control offers Light, Dark, and System with System active by default', async ({
  page,
}) => {
  await page.goto('/');
  const control = themeGroup(page);

  await expect(control).toBeVisible();
  await expect(control.getByRole('radio', { name: 'Light' })).toBeVisible();
  await expect(control.getByRole('radio', { name: 'Dark' })).toBeVisible();
  await expect(control.getByRole('radio', { name: 'System' })).toBeVisible();
  await expect(control.getByRole('radio', { name: 'System' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('selecting Light, Dark, and System updates the resolved theme and the active option', async ({
  page,
}) => {
  await page.goto('/');
  const control = themeGroup(page);
  const html = page.locator('html');

  await control.getByRole('radio', { name: 'Dark' }).check();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(control.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(control.getByRole('radio', { name: 'Light' })).not.toBeChecked();
  await expect(control.getByRole('radio', { name: 'System' })).not.toBeChecked();

  await control.getByRole('radio', { name: 'Light' }).check();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(control.getByRole('radio', { name: 'Light' })).toBeChecked();

  await control.getByRole('radio', { name: 'System' }).check();
  await expect(control.getByRole('radio', { name: 'System' })).toBeChecked();
  await expect(html).toHaveAttribute('data-theme', 'light');
});

test('every surface flips its computed colors between the light and dark palettes', async ({
  page,
}) => {
  await seedLibrary(page);
  const control = themeGroup(page);
  const editor = page.locator('.outline-input[data-item-id="source"]');

  const surfaces: Record<string, { locator: Locator; property: string }> = {
    hero: { locator: page.locator('.eyebrow'), property: 'color' },
    workspace: { locator: page.locator('.workspace'), property: 'background-color' },
    sidebar: {
      locator: page.locator('.document-sidebar'),
      property: 'background-color',
    },
    documentHeader: {
      locator: page.locator('.document-title'),
      property: 'color',
    },
    outlineItem: { locator: page.locator('.bullet'), property: 'border-top-color' },
    persistenceStatus: {
      locator: page.locator('.persistence-status'),
      property: 'background-color',
    },
    shortcuts: { locator: page.locator('.shortcuts'), property: 'background-color' },
  };

  const readSurfaces = async () => {
    const values: Record<string, string> = {};
    for (const [name, { locator, property }] of Object.entries(surfaces)) {
      values[name] = await readStyle(locator, property);
    }
    return values;
  };

  await editor.fill('@');
  const picker = page.locator('[data-document-picker]');
  await expect(picker).toBeVisible();
  const lightPicker = await readStyle(picker, 'background-color');
  const light = await readSurfaces();
  const lightPage = await readStyle(page.locator('body'), 'background-color');

  await control.getByRole('radio', { name: 'Dark' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const dark = await readSurfaces();
  const darkPage = await readStyle(page.locator('body'), 'background-color');

  await editor.fill('@');
  await expect(picker).toBeVisible();
  const darkPicker = await readStyle(picker, 'background-color');

  expect(lightPage).toBe('rgb(244, 247, 244)');
  expect(darkPage).toBe('rgb(16, 23, 19)');
  expect(light.workspace).toBe('rgb(255, 255, 255)');
  expect(dark.workspace).toBe('rgb(25, 34, 29)');
  for (const name of [...Object.keys(surfaces), 'referencePicker']) {
    const pair =
      name === 'referencePicker'
        ? { light: lightPicker, dark: darkPicker }
        : { light: light[name], dark: dark[name] };
    expect(pair.dark, `${name} flips in dark mode`).not.toBe(pair.light);
  }
});

test('keyboard-only users switch modes with Tab and Arrow keys', async ({ page }) => {
  await page.goto('/');
  const control = themeGroup(page);

  await page.keyboard.press('Tab');
  await expect(control.getByRole('radio', { name: 'System' })).toBeFocused();

  await page.keyboard.press('ArrowLeft');
  await expect(control.getByRole('radio', { name: 'Dark' })).toBeFocused();
  await expect(control.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.keyboard.press('ArrowRight');
  await expect(control.getByRole('radio', { name: 'System' })).toBeFocused();
  await expect(control.getByRole('radio', { name: 'System' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('the theme control exposes the active mode to accessibility APIs', async ({ page }) => {
  await page.goto('/');
  const control = themeGroup(page);

  await expect(
    control.getByRole('radio', { name: 'System', checked: true }),
  ).toBeVisible();

  await control.getByRole('radio', { name: 'Dark' }).check();
  await expect(
    control.getByRole('radio', { name: 'Dark', checked: true }),
  ).toBeVisible();
  await expect(control.getByRole('radio', { name: 'Light', checked: false })).toBeVisible();
  await expect(
    control.getByRole('radio', { name: 'System', checked: false }),
  ).toBeVisible();
});

test('a first-time user in System mode renders dark under a dark system scheme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const control = themeGroup(page);

  await expect(control.getByRole('radio', { name: 'System' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 23, 19)');
});

test('changing the system scheme mid-session switches the theme without a reload', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const control = themeGroup(page);

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(control.getByRole('radio', { name: 'System' })).toBeChecked();

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('a chosen Dark mode and a chosen System mode survive reloads', async ({ page }) => {
  await page.goto('/');
  const control = themeGroup(page);

  await control.getByRole('radio', { name: 'Dark' }).check();
  await page.reload();
  await expect(control.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await control.getByRole('radio', { name: 'System' }).check();
  await page.reload();
  await expect(control.getByRole('radio', { name: 'System' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('a stored Dark choice produces an already-dark first render', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('outline-theme', 'dark'));
  // Block the application module so only the inline startup script runs: the
  // theme must already be dark before the app (and any first paint) exists.
  await page.route('**/src/outline-app.ts', (route) => route.fulfill({ body: '' }));
  await page.goto('/');

  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
    'rgb(16, 23, 19)',
  );

  await page.unroute('**/src/outline-app.ts');
  await page.reload();
  const control = themeGroup(page);
  await expect(control.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('blocked theme storage opens in System mode and keeps documents fully usable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  const control = themeGroup(page);

  await expect(control.getByRole('radio', { name: 'System' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const firstItem = page.getByRole('textbox', { name: 'Outline item' }).first();
  await firstItem.fill('Saved while theme storage is blocked');
  await page.getByRole('button', { name: 'New document' }).click();
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Untitled document 2',
  );
  await page.getByRole('textbox', { name: 'Outline item' }).first().fill('Second document');
  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();

  await expect(page.getByText('may not persist')).toHaveCount(0);
  await expect(page.locator('.persistence-status.warning')).toHaveCount(0);
});
