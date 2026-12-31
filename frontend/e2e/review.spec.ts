import { test, expect } from '@playwright/test';

test('public review is local and clears stale suggestions', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.reload();
  const note = page.getByLabel('Customer note');
  await expect(note).toBeVisible();
  const requests: string[] = [];
  page.on('request', req => requests.push(req.url()));
  await note.fill('Revise the delivery date and expedite dispatch');
  await page.getByRole('button', {name:'Suggest reviewer'}).click();
  await expect(page.locator('.review-result')).toContainText('Planning');
  await note.fill('Hello');
  await expect(page.locator('.review-result')).toHaveCount(0);
  await page.getByRole('button', {name:'Suggest reviewer'}).click();
  await expect(page.locator('.review-result')).toContainText('No clear match');
  expect(requests).toEqual([]);
});

test('expired credentials preserve public home and guard private content', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('revcheck.tokens', JSON.stringify({accessToken:'expired',refreshToken:'expired'})));
  await page.route('**/api/v1/auth/**', route => route.fulfill({status:401,json:{success:false}}));
  await page.goto('/');
  await expect(page.locator('.rc-hero')).toBeVisible();
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);
});
