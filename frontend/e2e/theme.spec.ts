import { expect, test, type Page } from '@playwright/test';

const EMAIL = process.env.E2E_USER ?? 'ashoka.precision.owner@revcheck.demo';
const PASSWORD = process.env.E2E_PASSWORD ?? 'RevCheck@Demo2026';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(EMAIL);
  await page.getByLabel(/^password$/i).fill(PASSWORD);
  await page.getByRole('button', {name: /sign in/i}).click();
  await expect(page.getByText('Orders received', {exact:true})).toBeVisible({timeout:25000});
}
test('theme survives navigation, reload and a fresh login', async ({page}) => {
  test.setTimeout(120000);
  await login(page);
  const toggle = page.getByRole('button', {name:/Switch to (dark|light) theme/});
  const root = page.locator('html');
  await expect(toggle).toHaveAccessibleName('Switch to light theme');
  await expect(root).not.toHaveClass(/light/);
  await expect(page.locator('.card').first()).toHaveCSS('background-color','rgb(13, 13, 13)');
  if (process.env.CAPTURE) { await page.waitForTimeout(4000); await page.screenshot({path:'/tmp/rcdark.png'}); }
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAccessibleName('Switch to dark theme');
  await expect(page.locator('.card').first()).toHaveCSS('background-color','rgb(255, 255, 255)');
  await page.reload();
  await expect(toggle).toHaveAccessibleName('Switch to dark theme',{timeout:15000});
  await expect(page.getByText('Orders received',{exact:true})).toBeVisible();
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({width,height:900});
    await expect(toggle).toBeInViewport();
    await expect(page.getByRole('button',{name:'Account menu'})).toBeInViewport();
    await page.waitForTimeout(width === 1440 ? 2200 : 450);
    if (process.env.CAPTURE) await page.screenshot({path:'/tmp/rclight'+width+'.png'});
    expect(await page.locator('main').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.getByRole('button',{name:'Open menu'}).click();
  await page.getByRole('button',{name:'Verification',exact:true}).click();
  await page.getByRole('link',{name:'Document Intelligence'}).click();
  await expect(page.getByRole('button',{name:'Upload document'})).toBeVisible();
  await expect(toggle).toHaveAccessibleName('Switch to dark theme');
  await page.getByRole('button',{name:'Upload document'}).click();
  await expect(page.getByRole('button',{name:'Close upload panel'})).toBeVisible();
  if (process.env.CAPTURE) await page.screenshot({path:'/tmp/rcform.png'});
  await toggle.click();
  await expect(root).not.toHaveClass(/light/);
  await expect(page.getByRole('button',{name:'Close upload panel'})).toBeVisible();
  await toggle.click();
  await page.getByRole('button',{name:'Close upload panel'}).click();
  await expect(page.getByRole('button',{name:'Close upload panel'})).toBeHidden();
  await page.getByRole('button',{name:'Search navigation'}).click();
  await expect(page.getByRole('dialog',{name:'Jump to'})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Account menu'}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page);
  await expect(toggle).toHaveAccessibleName('Switch to dark theme');
  await toggle.click();
  await expect(root).not.toHaveClass(/light/);
  await page.reload();
  await expect(root).not.toHaveClass(/light/);
});

test('order table stays usable when switching themes in another tab', async ({page,context}) => {
  test.setTimeout(90000);
  await login(page);
  const other = await context.newPage();
  await other.setViewportSize({width:390, height:844});
  await other.goto('/orders');
  const table = other.getByRole('table').first();
  await expect(table).toBeVisible({timeout:15000});
  const search = other.getByPlaceholder('Search order number…');
  await search.fill('ASH');
  await page.getByRole('button',{name:'Switch to light theme'}).click();
  await expect(other.getByRole('button',{name:'Switch to dark theme'})).toBeVisible();
  await expect(search).toHaveValue('ASH');
  await expect(table).toBeVisible();
  await expect(other.locator('main')).toBeVisible();
  expect(await other.locator('main').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await other.close();
});
