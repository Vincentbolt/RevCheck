import { expect, test } from '@playwright/test';

for (const width of [360, 768, 1366]) {
  test('Professional list price and annual discount at ' + width, async ({page}) => {
    await page.setViewportSize({width, height: 920});
    await page.goto('/');
    await expect(page.getByRole('link', {name: /Professional.*2,700/})).toBeVisible();
    await page.getByRole('link', {name: /Professional.*2,700/}).click();
    const recommended = page.locator('.lp-plan.hl');
    await expect(recommended).toContainText('₹2,700');
    await page.getByRole('button', {name:'Annual',exact:true}).click();
    await expect(recommended).toContainText('₹27,540');
    await expect(recommended).toContainText('10 active users');
    await expect(page.locator('.lp-plan')).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto('/industries');
    await expect(page.getByText('Industry workspace', {exact:true})).toHaveCount(5);
  });
}
