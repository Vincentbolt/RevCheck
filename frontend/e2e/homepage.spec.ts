import { expect, test } from '@playwright/test';

for (const width of [390,768,1363]) {
  test('Home layout, controls and footer at ' + width, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/');
    await expect(page.getByRole('heading',{level:1})).toHaveAccessibleName('Catch order changes before they cost you.');
    await expect(page.locator('footer li a')).toHaveCount(11);
    await expect(page.locator('footer').getByText('Features')).toHaveAttribute('href','/features');
    await expect(page.getByText('Talk to sales')).toHaveAttribute('href','/contact');
    await expect(page.getByRole('button',{name:'Play example'})).toBeVisible();
    if (process.env.CAPTURE) await page.screenshot({path:'/tmp/home'+width+'.png'});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('button',{name:'Next step'}).click();
    await expect(page.getByText('₹7,500 at risk')).toBeVisible();
    if (width < 900) {
      await page.getByRole('button',{name:'Toggle menu'}).click();
      await expect(page.locator('.lp-mobile')).toBeVisible();
    }
    await page.getByRole('link',{name:'View demo'}).click();
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.locator('footer li a')).toHaveCount(11);
  });
}
