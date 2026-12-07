import { expect, test } from '@playwright/test';

test('first launch opens one empty document with navigation and keyboard help', async ({
  page,
}) => {
  await page.goto('/');

  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(1);
  await expect(inputs.first()).toHaveText('');
  await expect(page.getByRole('heading', { name: 'Outline', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Documents' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New document' })).toBeVisible();
  await expect(page.locator('.document-select')).toHaveText(['Untitled document']);
  await expect(page.locator('.document-select')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByLabel('Document title', { exact: true })).toHaveValue(
    'Untitled document',
  );
  await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
  await expect(page.getByText('New item below')).toBeVisible();
  await expect(page.getByText('Move item down')).toBeVisible();
  await expect(page.locator('[data-document-picker]')).toHaveCount(0);
  await expect(page.getByText('Loading your outline…')).toBeHidden();
});
