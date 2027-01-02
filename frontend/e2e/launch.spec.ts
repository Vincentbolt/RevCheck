import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { INDUSTRIES } from '../src/lib/industries';

test('Each sample carries through the walkthrough to trial registration', async ({page}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const [i,[key,name]] of INDUSTRIES.entries()) {
    const width = [320,390,768,1024,1440][i];
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    await page.getByRole('button',{name,exact:true}).click();
    await page.locator('.sx-toggle').click();
    await expect(page.locator('.sx-desk strong')).toHaveCount(3);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await page.getByRole('link',{name:'View demo',exact:true}).click();
    await expect(page.locator('#sector-example')).toContainText(name);
    await page.getByRole('link',{name:'Start free',exact:true}).last().click();
    await expect(page.locator('select').first()).toHaveValue(key);
    await expect(page.getByText(/15-day free trial/).first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('Trial, all reports and currency-safe dashboard',async({baseURL,request})=>{
  test.skip(process.env.REVCHECK_LOCAL_QA !== '1');
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  let token='';
  async function api(path:string, data?: object) {
    const r=await request.fetch('/api/v1/'+path,{method:data?'POST':'GET',data,headers:token?{Authorization:'Bearer '+token}:{}});
    const body=await r.json();
    expect(r.ok(),path+' '+body.error?.message).toBeTruthy();
    return body.data;
  }
  token=(await api('auth/register',{name:'QA owner',companyName:'Currency QA',email:randomUUID()+'@example.invalid',password:randomUUID()+'Az9!',currency:'INR',country:'India',industry:'TEXTILE_EXPORTERS'})).accessToken;
  const trial=await api('subscription/usage');
  expect(trial.trialDaysLeft).toBe(15);
  expect(trial.ordersIncluded).toBe(20);
  await api('subscription/change',{planCode:'BUSINESS',billingCycle:'MONTHLY'});
  expect((await api('subscription/usage')).trialDaysLeft).toBeUndefined();
  const verify = async (id:string, reason:string, status:number) => {
    const res = await request.post('/api/v1/benefits/'+id+'/decision',{headers:{Authorization:'Bearer '+token},data:{verify:true,reason}});
    expect(res.status()).toBe(status);
  };
  const sale = await api('benefits',{type:'REVENUE_RECOVERED',amount:900,description:'Sample sale'});
  const saving = await api('benefits',{type:'EXPENDITURE_AVOIDED',amount:150,description:'Sample costs'});
  await verify(sale.id,'',400);
  await verify(sale.id,'QA-A',200);
  await verify(sale.id,'QA-B',409);
  await verify(saving.id,' qa-a ',409);
  await verify(saving.id,'QA-B',200);
  const ledger=await api('benefits/roi');
  expect(ledger.verifiedRevenueRecovered).toBe(900);
  expect(ledger.grossBenefit).toBe(150);
  const uploads:{csv:string}[]=[];
  const allowHooks=process.env.REVCHECK_INTEGRATION_HOSTS==='hooks.example.invalid';
  const endpoint=allowHooks ? await api('integrations/webhooks',{url:'https://hooks.example.invalid/qa',events:['CHANGE_APPROVED','CHARGE_MISSING']}) : undefined;
  for (const currency of ['INR','USD']) {
    const customer=await api('customers',{name:'QA '+currency,currency});
    const line={description:'T-shirt',quantity:100,unitPrice:currency==='INR'?100:10,unit:'PCS',partNumber:'SH1'};
    const q=await api('quotations',{customerId:customer.id,version:{currency,lines:[line]}});
    for(const step of ['submit','send','decide'])await api('quotations/'+q.quotation.id+'/'+step,{accepted:true});
    const po=await api('orders?version=1',{number:'QA-'+currency,currency,customerId:customer.id,quotationId:q.quotation.id,lines:[line]});
    await api('orders/'+po.id+'/verify',{});
    if(currency==='INR') {
      const change=await api('change-requests',{purchaseOrderId:po.id,title:'Decoration'});
      const path='change-requests/'+change.id;
      await api(path+'/cost',{items:[{description:'Logo',quantity:1,unitCost:200,chargePrice:300}],proposedPrice:300});
      await api(path+'/transition',{to:'PENDING_INTERNAL_APPROVAL'});
      await api(path+'/customer-decision',{approved:true,response:'Signed QA addendum'});
    }
    uploads.push({csv:'invoice,date,due,customer,order,revision,currency,tax,total,description,quantity,rate,poLine,change\n'+
      ['TEST-'+currency,'2026-12-01','2026-12-31',customer.code,'QA-'+currency,'ORIGINAL',currency,0,100*line.unitPrice,'Garments',100,line.unitPrice,1,''].join(',')});

  }
  const path='invoices/tally/batch';
  const review=await api(path,{invoices:uploads});
  expect(review[0].gaps[0].amount).toBe(300);
  const invoices=uploads.map((x,i)=>({...x, confirmOrder:review[i].orderId,reviewedGaps:review[i].gaps}));
  const stale=await request.post('/api/v1/'+path,{headers:{Authorization:'Bearer '+token},data:{invoices:[invoices[0],{...invoices[1],confirmOrder:randomUUID()}]}});
  expect(stale.status()).toBe(409);
  const confirmed=await api(path,{invoices});
  expect(confirmed.every((r:{invoiceId:string})=>!!r.invoiceId)).toBeTruthy();
  if(endpoint) {
    await api('integrations/webhooks/'+endpoint.id+'/toggle',{active:false});
    const events=await api('integrations/webhooks/deliveries');
    expect(events.map((d:{event:string})=>d.event).sort()).toEqual(['CHANGE_APPROVED','CHARGE_MISSING']);
  }
  const t=Date.now();
  const d=await api('dashboard');
  console.log('Local dashboard ms',Date.now()-t);
  expect(d.kpis.byCurrency.map((r:{amount:number})=>r.amount)).toEqual([10000,1000]);
  expect(d.kpis.totalOrderValue).toBe(10000);
  expect(d.kpis.subscriptionRoi.currencyReview).toBe(true);
  const summary=await api('recovery/summary');
  expect(summary.currencyReview).toBe(true);
  expect(summary.unbilled).toBeUndefined();
  const reports=await api('reports');
  expect(reports.length).toBeGreaterThan(10);
  for(const report of reports) await api('reports/'+report.code);
  console.log('Report queries',reports.length);
});

test('Packaging imports preserve mapped fields and drafts across quote and PO editors',async({page,request,baseURL})=>{
  test.skip(process.env.REVCHECK_LOCAL_QA !== '1');
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  const credentials={email:randomUUID()+'@example.invalid',password:randomUUID()+'Az9!'};
  const registered=await request.post('/api/v1/auth/register',{data:{...credentials,name:'QA owner',companyName:'CSV QA',country:'India',industry:'PACKAGING_MANUFACTURERS',currency:'INR'}});
  expect(registered.ok()).toBeTruthy();
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(credentials.email);
  await page.getByLabel(/^password$/i).fill(credentials.password);
  await page.getByRole('button',{name:/sign in/i}).click();
  await expect(page).toHaveURL(/dashboard/);
  for (const [i,url] of ['/quotations/new','/orders/new','/orders/new'].entries()) {
    await page.goto(url);
    await page.getByText('Import line items from CSV').click();
    await page.getByLabel('Import lines CSV').setInputFiles({name:'sample.csv',mimeType:'text/csv',buffer:Buffer.from(
      'description,quantity,unit,Rate,materialGrade,drawingRevision,currency\nBlue tray,20,PCS,4.96,FBB,V4,INR\nRed tray,10,PCS,5,FBB,V3,INR')});
    if (i<2) {
      await page.getByLabel('Map unitPrice').selectOption({label:'Rate'});
      await page.getByLabel(/Remember header/).check();
      await page.getByRole('button',{name:'Share column names with team'}).click();
      await expect(page.getByText('Shared these header names with your workspace.')).toBeVisible();
      await page.getByLabel('Map unitPrice').selectOption('');
      await page.getByRole('button',{name:'Load team mapping'}).click();
      await expect(page.getByText('Shared mapping loaded. Review the lines below.')).toBeVisible();
      await expect(page.getByLabel('Map unitPrice')).toHaveValue('Rate');
    } else await expect(page.getByLabel('Map unitPrice')).toHaveValue('Rate');
    await page.getByRole('button',{name:'Add reviewed lines'}).click();
    await expect(page.locator('input[value="Blue tray"]')).toHaveCount(1);
    await expect(page.locator('input[value="Red tray"]')).toHaveCount(1);
    if(i) await expect(page.getByLabel('Artwork revision').first()).toHaveValue('V4');
  }
});
