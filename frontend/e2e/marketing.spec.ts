import { expect, test } from '@playwright/test';

test('marketing routes remain dark on a light preference and fit small screens',async({page})=>{
  test.setTimeout(120000);
  const errors:string[]=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('rc.theme','light'));
  await page.goto('/');
  const urls=await page.locator('.lp-links a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')!));
  for(const route of ['/',...urls,'/privacy','/terms']){
    await page.setViewportSize({width:390,height:844});
    await page.goto(route);
    await expect(page.locator('.lp')).toHaveCSS('background-color','rgb(8, 9, 13)');
    await page.waitForTimeout(250);
    expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth),route).toBeLessThanOrEqual(1);
  }
  await page.goto('/pricing');
  await page.getByRole('button',{name:'Annual',exact:true}).click();
  await expect(page.locator('.lp-price').filter({hasText:'50,989.8'})).toHaveCount(1);
  await page.setViewportSize({width:1440,height:980});
  await page.goto('/');
  const flow=page.getByRole('region',{name:'Interactive sample order'});
  await expect(flow).toBeVisible();
  await page.getByRole('button',{name:'Pause example'}).click();
  await page.getByRole('button',{name:/Comparison.*Unit price/}).click();
  await page.waitForTimeout(2200);
  if(process.env.CAPTURE){
    await page.screenshot({path:'/tmp/landing.png'});
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1300);
    await page.locator('#contact').screenshot({path:'/tmp/orbit.png'});
  }
  expect(errors).toEqual([]);
});
