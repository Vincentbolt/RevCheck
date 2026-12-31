import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_USER ?? 'ashoka.precision.owner@revcheck.demo';
const PASSWORD = process.env.E2E_PASSWORD ?? 'RevCheck@Demo2026';

test.describe('sign in and core navigation', () => {
  test('login lands on the dashboard and shows KPIs computed from the API', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(EMAIL);
    await page.getByLabel(/^password$/i).fill(PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
    await expect(page.getByText('Orders received', { exact:true })).toBeVisible({ timeout:30000 });
    await expect(page.getByText('Financial exposure', { exact:true })).toBeVisible({timeout:20000});
  });

  test('wrong password is rejected without leaking detail', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(EMAIL);
    await page.getByLabel(/^password$/i).fill('not-the-password-1');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByText(/incorrect email or password/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('protected pages redirect anonymous visitors to the login page', async ({ page }) => {
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login/);
  });
});
