import { test, expect } from '@playwright/test';

for (const width of [320, 390, 768, 1363]) {
  test(`Manufacturing walkthrough at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const demo = page.getByRole('region', { name: 'See RevCheck in Action' });
    await expect(demo.getByRole('link', { name: 'Explore Live RevCheck' })).toHaveAttribute('href', 'https://revcheck-demo.onrender.com/');
    const story = page.getByRole('region', { name: 'From Quotation to Payment. Every Detail Connected.' });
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
    for (const path of ['/', '/demo']) {
      if (path !== '/') await page.goto(path);
      const player = page.locator('.rc-screen');
      await expect(player.locator('video')).toHaveCount(0);
      await player.getByRole('button', { name: 'Play product demo' }).click();
      await expect(page).toHaveURL(path);
      const video = player.locator('video');
      await expect(video).toBeVisible();
      await expect.poll(() => video.evaluate(v => v.currentTime)).toBeGreaterThan(0);
      await video.evaluate(v => {
        v.pause();
        v.currentTime = v.duration / 2;
      });
      await expect.poll(() => video.evaluate(v =>
        v.controls && v.playsInline && v.paused && !v.seeking && !v.error && v.videoWidth > 0
      )).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}

test('The guided story advances, connects both documents and stops on selection', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const story = page.locator('.rc-story');
  await story.scrollIntoViewIfNeeded();
  await expect(story.locator('.rc-wide .rc-packet')).toHaveCount(1);
  await expect(story.getByRole('button', { name: /Purchase Order/ })).toHaveAttribute('aria-pressed', 'true', { timeout: 9000 });
  await story.getByRole('button', { name: /Order Verification/ }).click();
  await expect(story.locator('.rc-wide[data-lit=true]')).toHaveCount(2);
  await expect(story.locator('.rc-packet')).toHaveCount(0);
  await story.getByRole('button', { name: 'Play story' }).click();
  await expect(story.locator('.rc-wide .rc-packet')).toHaveCount(2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(story.getByRole('button', { name: 'Play story' })).toBeVisible();
  expect(errors).toEqual([]);
});
