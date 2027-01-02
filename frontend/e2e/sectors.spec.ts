import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { INDUSTRIES, profileFor } from '../src/lib/industries';

// This fixture creates tenants, so use only an isolated development stack.
test.skip(process.env.REVCHECK_LOCAL_QA !== '1', 'Requires disposable PostgreSQL and email verification disabled');
for (const [index, [industry, name]] of INDUSTRIES.entries()) {
  test(name + ' order, dashboard and billing', async ({ page, request, baseURL }) => {
    test.setTimeout(120_000);
    expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
    let token = '';
    const api = async (path: string, data?: object) => {
      const res = await request.fetch('/api/v1/' + path, {
        method: data ? 'POST' : 'GET', data,
        headers: token ? { Authorization: 'Bearer ' + token } : {},
      });
      const body = await res.json();
      expect(res.ok(), path + ' ' + body.error?.message).toBeTruthy();
      return body.data;
    };
    const auth = await api('auth/register', {
      name: 'Local QA', companyName: 'QA ' + name, industry, country: 'India', currency: 'INR',
      email: randomUUID() + '@example.invalid', password: randomUUID() + 'A7',
    });
    token = auth.accessToken;
    expect(auth.user.organization.industry).toBe(industry);
    const customer = await api('customers', {name: 'Local customer', currency: 'INR'});
    const line = {description: name + ' sample', partNumber: 'QA1', unit: 'PCS', quantity: 100, unitPrice: 100, unitCost: 65, drawingRevision: 'A'};
    const quote = await api('quotations', {customerId: customer.id, version: {currency: 'INR', lines: [line]}});
    const id = quote.quotation.id;
    for (const step of ['submit', 'send', 'decide']) await api('quotations/' + id + '/' + step, {accepted: true});
    const order = await api('orders?version=1', {number: 'QA-101', currency: 'INR', customerId: customer.id,
      quotationId: id, lines: [{...line, unitPrice: 99.6}]});
    const analysis = await api('orders/' + order.id + '/verify', {});
    const flagged = analysis.discrepancies.some((d: {ruleCode: string}) => d.ruleCode === 'PRICE_VARIANCE');
    expect(flagged).toBe(index !== 0 && index !== 4);
    const annual = index % 2 === 1;
    const sub = await api('subscription/change', {planCode: 'PROFESSIONAL', billingCycle: annual ? 'ANNUAL' : 'MONTHLY'});
    expect(sub.billingHistory[0].amount).toBe(annual ? 27540 : 2700);
    const next = await api('subscription/change', {planCode: annual ? 'STARTER' : 'BUSINESS', billingCycle: 'MONTHLY'});
    expect(next.nextPlanId).toBeTruthy();
    expect(next.currentPeriodEnd).toBe(sub.currentPeriodEnd);
    expect(next.billingHistory).toHaveLength(1);
    const reset = await api('subscription/change', {planCode: 'PROFESSIONAL', billingCycle: sub.billingCycle});
    expect(reset.nextPlanId).toBeFalsy();
    expect(reset.billingHistory).toHaveLength(1);
    await page.setViewportSize({width: [1363, 390, 768, 360, 1280][index], height: 900});
    await page.addInitScript(tokens => localStorage.setItem('revcheck.tokens', JSON.stringify(tokens)),
      {accessToken: token, refreshToken: auth.refreshToken});
    await page.goto('/dashboard');
    const sector = profileFor(industry);
    await expect(page.getByText(name + ' dashboard', {exact:true}).filter({visible:true}).first()).toBeVisible({timeout: 25000});
    await page.getByText(sector.insight, {exact: false}).first().click();
    await expect(page).toHaveURL(new RegExp('view=' + sector.report));
    await api('reports/' + sector.report);
    // Stay in a single SPA session. Full reloads repeatedly bootstrap /auth/me
    // and exhaust the shared IP's auth quota when testing five tenants.
    const navigate = (path: string) => page.evaluate(url => {
      window.history.pushState(null, '', url);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, path);
    await navigate('/orders/new');
    await expect(page.getByLabel(sector.part, {exact: true}).first()).toBeVisible();
    await page.getByText('AI review of customer instructions').click();
    await page.getByLabel('Instructions for review').fill(sector.example + ' Expedite shipment by Friday.');
    await page.getByRole('button', {name: 'Suggest reviewers'}).click();
    await expect(page.locator('.review-result')).toHaveCount(2);
    await navigate('/settings/subscription');
    await expect(page.getByText('10 users', {exact: false}).first()).toBeVisible();
  });
}
