import { expect, test } from '@playwright/test';

test('first launch opens one empty workspace item with visible keyboard help', async ({
  page,
}) => {
  await page.goto('/');

  const inputs = page.getByRole('textbox', { name: 'Outline item' });
  await expect(inputs).toHaveCount(1);
  await expect(inputs.first()).toHaveValue('');
  await expect(page.getByRole('heading', { name: 'Outline', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
  await expect(page.getByText('New item below')).toBeVisible();
  await expect(page.getByText('Move item down')).toBeVisible();
  await expect(page.locator('select, [data-document-picker]')).toHaveCount(0);
  await expect(page.getByText('Loading your outline…')).toBeHidden();
});
