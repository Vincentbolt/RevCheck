import { test, expect } from '@playwright/test';
import { INDUSTRIES } from '../src/lib/industries';

for (const width of [320, 768, 1363]) {
  test('Five sector examples at ' + width, async ({ page }) => {
    test.setTimeout(90000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
    await page.goto('/');
    await page.locator('a[href="#sectors"]').click();
    const demo = page.locator('#sectors');
    if (process.env.CAPTURE) await demo.screenshot({path:process.env.CAPTURE + "/home" + width + ".png"});
    for (const [, label] of INDUSTRIES) {
      const control = demo.getByRole('button', {name:label, exact:true});
      await control.focus();
      await control.press('Enter');
      await expect(control).toHaveAttribute('aria-pressed', 'true');
      await expect(demo.locator('#sector-example')).toContainText(label);
      await expect(demo.locator('dd')).toHaveCount(2);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await demo.getByRole('link').click();
    await expect(page.getByText('Industry workspace',{exact:true})).toHaveCount(5);
    expect(errors).toEqual([]);
  });
}
