import { test, expect } from '@playwright/test';

for (const width of [320, 390, 768, 1363]) {
  test(`Manufacturing walkthrough at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const demo = page.getByRole('region', { name: 'See RevCheck in Action' });
    await expect(demo.getByRole('link', { name: 'Explore the live app' })).toHaveAttribute('href', '/login');
    const story = page.getByRole('region', { name: 'Where does the margin go?' });
    await expect(story.getByRole('button', { name: 'Play story' })).toBeVisible();
    const stages = story.locator('button[aria-pressed]');
    await expect(stages).toHaveCount(7);
    for (const [i, value] of ['₹75,000', '₹67,500', '500 / 500', '₹7,500', '+₹12,000', '₹87,000', '₹27,000'].entries()) {
      await stages.nth(i).click();
      await expect(stages.nth(i)).toHaveAttribute('aria-pressed', 'true');
      await expect(story.locator('strong')).toHaveText(value);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await story.getByRole('button', { name: 'Next stage' }).click();
    await expect(stages.first()).toHaveAttribute('aria-pressed', 'true');
    const walkthrough = demo.getByRole('link', { name: 'Open interactive walkthrough' });
    if (await walkthrough.count()) {
      await walkthrough.click();
      await expect(page).toHaveURL(/\/demo$/);
    } else {
      await expect(demo.getByRole('button', { name: 'Play product demo' })).toBeVisible();
    }
  });
}
