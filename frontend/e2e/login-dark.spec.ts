import { test, expect } from '@playwright/test';

test('login stays dark and preserves the saved light workspace', async ({ page }) => {
  await page.goto('/login');
  await page.evaluate(() => localStorage.setItem('rc.theme', 'light'));
  await page.reload();
  const login = page.locator('.rc-auth');
  await expect(login).toHaveCSS('background-color', 'rgb(13, 13, 13)');
  await expect(page.getByLabel(/email/i)).toHaveCSS('background-color', 'rgb(13, 13, 13)');
  await page.mouse.move(300, 440);
  const grid = page.locator('.auth-grid').first();
  const shift = () => grid.evaluate(el => getComputedStyle(el).getPropertyValue('--shift-x'));
  const before = await shift();
  await page.mouse.move(1200, 440);
  expect(await shift()).not.toEqual(before);
  await grid.locator('i').first().hover();
  await expect(grid.locator('i').first()).not.toHaveCSS('transform','none');
  await page.mouse.move(720, 80);
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({width,height:width===320?568:900});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (process.env.CAPTURE) await page.screenshot({path:'/tmp/sign'+width+'.png'});
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(grid.locator('.loose').first()).toHaveCSS('animation-name','none');
  await page.getByRole('button',{name:'Show password'}).click();
  await page.getByRole('button',{name:'Hide password'}).click();
  await page.getByLabel(/email/i).fill(process.env.E2E_USER ?? 'ashoka.precision.owner@revcheck.demo');
  await page.getByLabel(/^password$/i).fill(process.env.E2E_PASSWORD ?? 'RevCheck@Demo2026');
  await page.getByRole('button',{name:/sign in/i}).click();
  await expect(page.getByRole('button',{name:'Switch to dark theme'})).toBeVisible();
  await expect(page.locator('.rc-work')).toHaveCSS('background-color','rgb(255, 255, 255)');
});
