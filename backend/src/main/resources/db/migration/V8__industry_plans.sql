-- Keep plan IDs, issued invoices, payments, memberships and negotiated plans intact.
ALTER TABLE plans ADD COLUMN max_users integer NOT NULL DEFAULT 0 CHECK (max_users >= 0);
ALTER TABLE subscriptions ADD COLUMN next_plan_id uuid REFERENCES plans(id),
  ADD COLUMN next_cycle varchar(16) CHECK (next_cycle IN ('MONTHLY','ANNUAL'));

UPDATE plans SET price_inr = 0, price_usd = 0, max_users = 2,
  features = '["20 evaluation orders in total", "Industry workspace", "Document upload and extraction", "Quote-to-PO verification", "Financial exposure calculation", "Email support"]'::jsonb WHERE code = 'FREE';
UPDATE plans SET price_inr = 1350, price_usd = 20, max_users = 3,
  features = '["100 orders per month", "Everything in Free evaluation", "Change request management", "Approval workflows", "CSV and PDF reports", "Standard support"]'::jsonb WHERE code = 'STARTER';
UPDATE plans SET price_inr = 2700, price_usd = 40, max_users = 10,
  features = '["500 orders per month", "Everything in Starter", "Invoice reconciliation and revenue recovery", "Webhooks and REST API", "Custom business rules", "ROI dashboard", "Priority support"]'::jsonb WHERE code = 'PROFESSIONAL';
UPDATE plans SET price_inr = 6750, price_usd = 100, max_users = 30,
  features = '["2,000 orders per month", "Everything in Professional", "RevCheck Copilot assistant", "Scheduled reports", "Dedicated onboarding"]'::jsonb WHERE code = 'BUSINESS';
ALTER TABLE billing_records ADD COLUMN checkout_url text;
-- Historical invoices were issued without automated collection controls.
ALTER TABLE billing_records ADD COLUMN enforce_terms boolean NOT NULL DEFAULT false;
ALTER TABLE billing_records ALTER COLUMN enforce_terms SET DEFAULT true;
CREATE INDEX ix_billing_outstanding ON billing_records(due_date, organization_id)
  WHERE status='PENDING' AND enforce_terms;
