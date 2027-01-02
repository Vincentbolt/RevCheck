// Keep the public catalogue available before sign-in. V8 is checked against this list in tests.
export type Code = 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'BUSINESS' | 'ENTERPRISE';
export const PLANS: { code: Code; name: string; inr: number; usd: number; seats: number; features: string[] }[] = [
  { code: 'FREE', name: 'Free evaluation', inr: 0, usd: 0, seats: 2, features: ['20 evaluation orders in total', 'Industry workspace', 'Document upload and extraction', 'Quote-to-PO verification', 'Financial exposure calculation', 'Email support'] },
  { code: 'STARTER', name: 'Starter', inr: 1350, usd: 20, seats: 3, features: ['100 orders per month', 'Everything in Free evaluation', 'Change request management', 'Approval workflows', 'CSV and PDF reports', 'Standard support'] },
  { code: 'PROFESSIONAL', name: 'Professional', inr: 2700, usd: 40, seats: 10, features: ['500 orders per month', 'Everything in Starter', 'Invoice reconciliation and revenue recovery', 'Webhooks and REST API', 'Custom business rules', 'ROI dashboard', 'Priority support'] },
  { code: 'BUSINESS', name: 'Business', inr: 6750, usd: 100, seats: 30, features: ['2,000 orders per month', 'Everything in Professional', 'RevCheck Copilot assistant', 'Scheduled reports', 'Dedicated onboarding'] },
  { code: 'ENTERPRISE', name: 'Enterprise', inr: 0, usd: 0, seats: 0, features: ['Unlimited orders', 'Everything in Business', 'ERP connector setup by agreement', 'Custom rule packages', 'SLA and dedicated success manager'] },
];
export function cyclePrice(monthly: number, annual: boolean) {
  const cents = Math.round(monthly * 100);
  return (annual ? Math.round(cents * 12 * 85 / 100) : cents) / 100;
}
export const professional = PLANS.find(p => p.code === 'PROFESSIONAL')!;
