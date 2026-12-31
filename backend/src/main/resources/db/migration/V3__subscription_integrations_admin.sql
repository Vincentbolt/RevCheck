-- RevCheck schema — V3: subscriptions, integrations, platform administration, seed plans

CREATE TABLE plans (
  id             uuid PRIMARY KEY,
  code           varchar(40)  NOT NULL UNIQUE,
  name           varchar(80)  NOT NULL,
  price_inr      numeric(12,2) NOT NULL DEFAULT 0,
  price_usd      numeric(12,2) NOT NULL DEFAULT 0,
  monthly_orders int          NOT NULL DEFAULT 0,
  features       jsonb        NOT NULL DEFAULT '[]'::jsonb,
  is_active      boolean      NOT NULL DEFAULT true,
  sort_order     int          NOT NULL DEFAULT 0
);

CREATE TABLE subscriptions (
  id                    uuid PRIMARY KEY,
  organization_id       uuid NOT NULL UNIQUE REFERENCES organizations(id),
  plan_id               uuid NOT NULL REFERENCES plans(id),
  status                varchar(20) NOT NULL DEFAULT 'TRIALING',
  billing_cycle         varchar(20) NOT NULL DEFAULT 'MONTHLY',
  current_period_start  timestamptz NOT NULL DEFAULT now(),
  current_period_end    timestamptz NOT NULL,
  trial_ends_at         timestamptz,
  cancel_at_period_end  boolean      NOT NULL DEFAULT false,
  cancelled_at          timestamptz,
  external_ref          varchar(120),
  discount_code         varchar(40),
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE usage_counters (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  period          varchar(7)  NOT NULL,
  metric          varchar(40) NOT NULL,
  value           int         NOT NULL DEFAULT 0,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, period, metric)
);

CREATE TABLE billing_records (
  id                   uuid PRIMARY KEY,
  organization_id      uuid NOT NULL REFERENCES organizations(id),
  subscription_id      uuid REFERENCES subscriptions(id),
  type                 varchar(30) NOT NULL,
  invoice_number       varchar(40) NOT NULL,
  description          varchar(300),
  amount               numeric(14,2) NOT NULL,
  currency             varchar(3)   NOT NULL,
  status               varchar(20) NOT NULL DEFAULT 'PENDING',
  period_start         date,
  period_end           date,
  due_date             date,
  paid_at              timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX ux_billing_org_invoice ON billing_records (organization_id, invoice_number);

CREATE TABLE subscription_payments (
  id                  uuid PRIMARY KEY,
  organization_id     uuid NOT NULL REFERENCES organizations(id),
  billing_record_id   uuid NOT NULL REFERENCES billing_records(id),
  provider            varchar(30) NOT NULL,
  external_id         varchar(160),
  amount              numeric(14,2) NOT NULL,
  currency            varchar(3)   NOT NULL,
  status              varchar(20)  NOT NULL,
  signature_verified  boolean      NOT NULL DEFAULT false,
  idempotency_key     varchar(160) NOT NULL UNIQUE,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE discount_codes (
  id          uuid PRIMARY KEY,
  code        varchar(40)  NOT NULL UNIQUE,
  pct         numeric(6,2) NOT NULL,
  valid_from  date,
  valid_to    date,
  max_uses    int,
  used_count  int NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true
);

-- ───────────────────────── Integrations ─────────────────────────

CREATE TABLE integrations (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  type            varchar(40) NOT NULL,
  name            varchar(120) NOT NULL,
  config          jsonb NOT NULL DEFAULT '{}'::jsonb,
  status          varchar(20) NOT NULL DEFAULT 'CONFIGURED',
  last_sync_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE webhook_endpoints (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  url             varchar(500) NOT NULL,
  secret          varchar(80)  NOT NULL,
  events          jsonb NOT NULL DEFAULT '["*"]'::jsonb,
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE webhook_deliveries (
  id            uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  endpoint_id   uuid NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
  event         varchar(60)  NOT NULL,
  payload       jsonb        NOT NULL,
  status        varchar(20) NOT NULL DEFAULT 'PENDING',
  attempts      int          NOT NULL DEFAULT 0,
  response_code int,
  error_message varchar(500),
  next_retry_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  delivered_at  timestamptz
);
CREATE INDEX ix_webhook_pending ON webhook_deliveries (status, next_retry_at);

CREATE TABLE sync_records (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  integration_id  uuid NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  direction       varchar(10) NOT NULL,
  entity_type     varchar(40) NOT NULL,
  external_id     varchar(120),
  status          varchar(20) NOT NULL,
  items_processed int NOT NULL DEFAULT 0,
  error_message   varchar(1000),
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────── Platform administration ─────────────────────────

CREATE TABLE support_tickets (
  id              uuid PRIMARY KEY,
  organization_id uuid REFERENCES organizations(id),
  user_id         uuid REFERENCES users(id),
  subject         varchar(200) NOT NULL,
  body            text,
  status          varchar(20) NOT NULL DEFAULT 'OPEN',
  priority        varchar(20) NOT NULL DEFAULT 'NORMAL',
  assigned_to     uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE job_runs (
  id           uuid PRIMARY KEY,
  organization_id uuid,
  job_type     varchar(60) NOT NULL,
  status       varchar(20) NOT NULL DEFAULT 'RUNNING',
  ref_id       uuid,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  result       varchar(500),
  error_message varchar(1000)
);

-- ───────────────────────── Seed: subscription plans (configurable commercial assumptions) ─────────────────────────

INSERT INTO plans (id, code, name, price_inr, price_usd, monthly_orders, features, sort_order) VALUES
 ('a0000000-0000-4000-8000-000000000001', 'FREE',       'Free evaluation', 0,      0,    20,
  '["20 evaluation orders in total","Document upload and AI extraction","Quote-to-PO verification","Financial exposure calculation","Email support"]'::jsonb, 0),
 ('a0000000-0000-4000-8000-000000000002', 'STARTER',    'Starter',         4999,   99,   100,
  '["100 orders per month","Everything in Free evaluation","Change request management","Approval workflows","CSV and PDF reports","Standard support"]'::jsonb, 1),
 ('a0000000-0000-4000-8000-000000000003', 'PROFESSIONAL', 'Professional',   12999,  249,  500,
  '["500 orders per month","Everything in Starter","Invoice reconciliation and revenue recovery","Webhooks and REST API","Customer-specific business rules","ROI dashboard","Priority support"]'::jsonb, 2),
 ('a0000000-0000-4000-8000-000000000004', 'BUSINESS',   'Business',        29999,  599,  2000,
  '["2,000 orders per month","Everything in Professional","RevCheck Copilot assistant","Scheduled reports","Multi-location analytics","Dedicated onboarding"]'::jsonb, 3),
 ('a0000000-0000-4000-8000-000000000005', 'ENTERPRISE',  'Enterprise',      0,      0,    0,
  '["Unlimited orders","Everything in Business","ERP integrations (SAP, NetSuite, Dynamics 365)","Custom rule packages","SSO and audit exports","SLA and dedicated success manager"]'::jsonb, 4);

INSERT INTO discount_codes (id, code, pct, max_uses, is_active) VALUES
 ('b0000000-0000-4000-8000-000000000001', 'EARLY20', 20, 100, true);

CREATE TABLE scheduled_reports (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  report_code     varchar(40)  NOT NULL,
  name            varchar(120) NOT NULL,
  format          varchar(10)  NOT NULL DEFAULT 'PDF',
  frequency       varchar(20)  NOT NULL DEFAULT 'MONTHLY',
  recipients      jsonb        NOT NULL DEFAULT '[]'::jsonb,
  filters         jsonb        NOT NULL DEFAULT '{}'::jsonb,
  is_active       boolean      NOT NULL DEFAULT true,
  last_run_at     timestamptz,
  next_run_at     timestamptz,
  created_at      timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE platform_settings (
  key        varchar(80) PRIMARY KEY,
  value      jsonb        NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
