import { expect, test } from '@playwright/test';

test('de site start zonder sleutels en toont de testbanner', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('testbanner')).toContainText('er wordt nog niets verkocht');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jouw race, aan de muur.');
});
