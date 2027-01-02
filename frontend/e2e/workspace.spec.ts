import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_USER ?? 'ashoka.precision.owner@revcheck.demo';
const PASSWORD = process.env.E2E_PASSWORD ?? 'RevCheck@Demo2026';

test('workspace navigation, live filters and responsive review queue', async ({page})=>{
  test.setTimeout(180000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400 && r.url().includes('/api/v1/')) errors.push(r.status()+' '+new URL(r.url()).pathname);});
  await page.goto('/login');
  const box=page.locator('.auth-grid i').first();
  await box.hover();
  await expect(box).not.toHaveCSS('transform','none');
  await page.mouse.move(540,200);
  if(process.env.CAPTURE) await page.screenshot({path:'/tmp/signin.png'});
  await page.getByLabel(/email/i).fill(EMAIL);
  await page.getByLabel(/^password$/i).fill(PASSWORD);
  await page.getByRole('button',{name:/sign in/i}).click();
  await expect(page.getByText('Orders received',{exact:true})).toBeVisible({timeout:20000});
  const main=page.locator('main');
  const size=async(width:number)=>{
    await page.setViewportSize({width,height:940});
    await page.waitForTimeout(450);
    expect.soft(await main.evaluate(el=>el.scrollWidth-el.clientWidth),page.url()+' '+width).toBeLessThanOrEqual(1);
  };
  await page.waitForTimeout(5200);
  for(const w of [1440,1024,768,390,320]){
    await size(w);
    if(process.env.CAPTURE) await page.screenshot({path:'/tmp/desk'+w+'.png'});
  }
  await page.getByRole('button',{name:'Switch to light theme'}).click();
  await expect(page.locator('html')).toHaveClass(/light/);
  await size(1440);
  await page.locator('.desk-more summary').click();
  await expect(page.getByText('Margin deterioration',{exact:true}).or(page.getByText('Average order margin',{exact:true})).first()).toBeVisible();
  await page.getByRole('button',{name:'Switch to dark theme'}).click();
  const nav=page.getByRole('navigation',{name:'Main navigation'});
  for (const toggle of await nav.locator('button[aria-expanded=false]').all()) await nav.locator('button[aria-expanded=false]').first().click();
  const links=await nav.getByRole('link').evaluateAll(ls=>ls.map(l=>l.getAttribute('href')!));
  for(const url of links){
    await nav.locator('a[href="'+url+'"]').click();
    await expect.poll(()=>new URL(page.url()).pathname).toBe(url);
    await page.waitForTimeout(400);
    await expect(main).toBeVisible();
    await size(390);
    await size(1440);
  }
  await nav.locator('a[href="/discrepancies"]').click();
  const field=page.getByLabel('Field',{exact:true});
  await expect.poll(()=>field.locator('option').count()).toBeGreaterThan(1);
  const value=await field.locator('option').nth(1).getAttribute('value');
  const result=page.waitForResponse(r=>r.url().includes('discrepancies?')&&new URL(r.url()).searchParams.get('field')===value);
  await field.selectOption({index:1});
  const json=await (await result).json();
  expect(json.data.length).toBeGreaterThan(0);
  expect(json.data.every((r:{fieldName:string})=>r.fieldName===value)).toBeTruthy();
  const dept=page.getByLabel('Department',{exact:true});
  const filtered=page.waitForResponse(r=>r.url().includes('department=UNASSIGNED'));
  await dept.selectOption('UNASSIGNED');
  const data=await (await filtered).json();
  expect(data.data.every((r:{departmentId?:string})=>!r.departmentId)).toBeTruthy();
  expect(errors).toEqual([]);
  console.log('Checked navigation links',links.length);
});

// Opt in on a disposable demo tenant only. This creates two document records.
test('batch intake validates before sending and retries only failures',async({page,request,baseURL})=>{
  const local = process.env.REVCHECK_LOCAL_QA === '1';
  test.skip(!local && process.env.REVCHECK_WRITE_TESTS!=='1','Requires a disposable demo tenant');
  test.setTimeout(90000);
  const account = local ? {email:randomUUID()+'@example.invalid', password:randomUUID()+'Az9!'} : {email:EMAIL,password:PASSWORD};
  if (local) {
    expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
    const res = await request.post('/api/v1/auth/register',{data:{...account,name:'QA owner',companyName:'Precision QA',industry:'PRECISION_MANUFACTURING',currency:'INR'}});
    expect(res.ok()).toBe(true);
  }
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(account.email);
  await page.getByLabel(/^password$/i).fill(account.password);
  await page.getByRole('button',{name:/sign in/i}).click();
  await page.getByRole('button',{name:'Upload documents',exact:true}).click();
  const picker=page.locator('input[type=file]');
  const doc=(name:string)=>({name,mimeType:'text/plain',buffer:Buffer.from('QUOTATION\nQuotation number: QT-'+Date.now()+name+'\nCurrency: INR')});
  await picker.setInputFiles([doc('bad.exe')]);
  await expect(page.getByText(/Unsupported file type/)).toBeVisible();
  await picker.setInputFiles([doc('one.txt'),doc('two.txt')]);
  let posts=0;
  await page.route('**/api/v1/documents',route=>{
    if(route.request().method()==='POST' && ++posts===2) return route.fulfill({status:503,json:{error:{message:'Temporary failure'}}});
    return route.continue();
  });
  await page.getByRole('button',{name:'Upload batch'}).click();
  await expect(page.getByText(/1 of 2 uploaded/)).toBeVisible();
  await page.getByRole('button',{name:'Retry failed files'}).click();
  await expect(page.getByText(/2 of 2 uploaded/)).toBeVisible();
  expect(posts).toBe(3);
});
