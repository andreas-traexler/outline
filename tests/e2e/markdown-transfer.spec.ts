import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const library = {
  version: 2,
  documents: [
    {
      id: 'roadmap',
      title: 'Roadmap',
      items: [
        {
          id: 'launch',
          content: [{ type: 'text', text: 'Launch' }],
          children: [
            {
              id: 'ship',
              content: [{ type: 'text', text: 'Ship editor' }],
              children: [],
            },
            { id: 'blank', content: [{ type: 'text', text: '' }], children: [] },
          ],
        },
        {
          id: 'linking',
          content: [
            { type: 'text', text: 'See ' },
            { type: 'reference', targetDocumentId: 'security' },
            { type: 'text', text: ' notes' },
          ],
          children: [],
        },
      ],
    },
    {
      id: 'security',
      title: 'Security Notes',
      items: [
        {
          id: 'audit',
          content: [{ type: 'text', text: 'Audit tokens' }],
          children: [],
        },
      ],
    },
  ],
  activeDocumentId: 'roadmap',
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

async function importFile(page: Page, name: string, contents: string) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Import' }).click(),
  ]);
  await chooser.setFiles({
    name,
    mimeType: 'text/markdown',
    buffer: Buffer.from(contents, 'utf8'),
  });
}

function documentButtons(page: Page) {
  return page.locator('.document-select');
}

function itemInputs(page: Page) {
  return page.getByRole('textbox', { name: 'Outline item' });
}

function titleField(page: Page) {
  return page.getByLabel('Document title', { exact: true });
}

test('export downloads the active document as nested markdown named after its title', async ({
  page,
}) => {
  await seedLibrary(page);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export' }).click(),
  ]);

  expect(download.suggestedFilename()).toBe('Roadmap.md');
  const path = await download.path();
  expect(path).toBeTruthy();
  expect(readFileSync(path!, 'utf8')).toBe(
    ['- Launch', '  - Ship editor', '  -', '- See @Security Notes notes'].join(
      '\n',
    ),
  );
});

test('importing a bullet file appends a new active document and leaves existing ones untouched', async ({
  page,
}) => {
  await seedLibrary(page);

  await importFile(page, 'Trip.md', '- Flight\n    * Hotel\n  + Car\n1. Budget\n');

  await expect(titleField(page)).toHaveValue('Trip');
  await expect(documentButtons(page)).toHaveCount(3);
  await expect(documentButtons(page).nth(0)).toHaveText('Roadmap');
  await expect(documentButtons(page).nth(1)).toHaveText('Security Notes');
  await expect(documentButtons(page).nth(2)).toHaveText('Trip');
  await expect(documentButtons(page).nth(2)).toHaveAttribute(
    'aria-current',
    'page',
  );

  const inputs = itemInputs(page);
  await expect(inputs).toHaveCount(4);
  await expect(inputs.nth(0)).toHaveAttribute('data-depth', '0');
  await expect(inputs.nth(1)).toHaveAttribute('data-depth', '1');
  await expect(inputs.nth(2)).toHaveAttribute('data-depth', '1');
  await expect(inputs.nth(3)).toHaveAttribute('data-depth', '0');
  await expect(inputs.nth(0)).toHaveText('Flight');
  await expect(inputs.nth(1)).toHaveText('Hotel');
  await expect(inputs.nth(2)).toHaveText('Car');
  await expect(inputs.nth(3)).toHaveText('Budget');

  await page.getByRole('button', { name: 'Roadmap', exact: true }).click();
  const roadmapInputs = itemInputs(page);
  await expect(roadmapInputs).toHaveCount(4);
  await expect(roadmapInputs.nth(0)).toHaveText('Launch');
  await expect(roadmapInputs.nth(1)).toHaveText('Ship editor');
  await expect(roadmapInputs.nth(2)).toHaveText('');
  await expect(roadmapInputs.nth(3)).toHaveText('See @Security Notes notes');
});

test('importing a heading file nests each heading under the nearest shallower one', async ({
  page,
}) => {
  await seedLibrary(page);

  await page.locator('.import-input').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('# Alpha\n### Beta\n## Gamma\n', 'utf8'),
  });

  await expect(titleField(page)).toHaveValue('notes');
  const inputs = itemInputs(page);
  await expect(inputs).toHaveCount(3);
  await expect(inputs.nth(0)).toHaveText('Alpha');
  await expect(inputs.nth(1)).toHaveText('Beta');
  await expect(inputs.nth(2)).toHaveText('Gamma');
  await expect(inputs.nth(0)).toHaveAttribute('data-depth', '0');
  await expect(inputs.nth(1)).toHaveAttribute('data-depth', '1');
  await expect(inputs.nth(2)).toHaveAttribute('data-depth', '1');
});

test('importing a plain-line file creates root items with literal text', async ({
  page,
}) => {
  await seedLibrary(page);

  await page.locator('.import-input').setInputFiles({
    name: 'Jots.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('First line\n\n   \nSecond line\n', 'utf8'),
  });

  await expect(titleField(page)).toHaveValue('Jots');
  const inputs = itemInputs(page);
  await expect(inputs).toHaveCount(2);
  await expect(inputs.nth(0)).toHaveText('First line');
  await expect(inputs.nth(1)).toHaveText('Second line');
  await expect(inputs.nth(0)).toHaveAttribute('data-depth', '0');
  await expect(inputs.nth(1)).toHaveAttribute('data-depth', '0');
});

test('a title that collides with an existing document gets a numeric suffix', async ({
  page,
}) => {
  await seedLibrary(page);

  await page.locator('.import-input').setInputFiles({
    name: 'Roadmap.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('- A second roadmap\n', 'utf8'),
  });

  await expect(titleField(page)).toHaveValue('Roadmap 2');
  await expect(documentButtons(page).nth(2)).toHaveText('Roadmap 2');
});

test('matching @Title tokens become live references and unmatched ones stay literal', async ({
  page,
}) => {
  await seedLibrary(page);

  await importFile(page, 'Review.md', '- Review @security notes soon\n- Ping @todo\n');

  const inputs = itemInputs(page);
  const first = inputs.nth(0);
  const second = inputs.nth(1);
  await expect(first).toHaveText('Review @Security Notes soon');
  await expect(
    first.getByRole('link', { name: 'Document reference: @Security Notes' }),
  ).toBeVisible();
  await expect(second).toHaveText('Ping @todo');
  await expect(second.getByRole('link')).toHaveCount(0);

  await first.getByRole('link').click();
  await expect(titleField(page)).toHaveValue('Security Notes');
});

test('an imported document persists across reload with its items and references', async ({
  page,
}) => {
  await seedLibrary(page);

  await importFile(page, 'Trip.md', '- Flight\n  - Hotel\n- See @security notes\n');

  await expect(page.getByText('All changes saved in this browser.')).toBeVisible();
  await page.reload();

  await expect(titleField(page)).toHaveValue('Trip');
  await expect(documentButtons(page).nth(2)).toHaveAttribute(
    'aria-current',
    'page',
  );
  const inputs = itemInputs(page);
  await expect(inputs.nth(0)).toHaveText('Flight');
  await expect(inputs.nth(1)).toHaveAttribute('data-depth', '1');
  await expect(inputs.nth(1)).toHaveText('Hotel');
  await expect(inputs.nth(2)).toHaveText('See @Security Notes');
  await expect(inputs.nth(2).getByRole('link')).toHaveCount(1);
});
