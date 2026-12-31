-- RevCheck schema — V1: organizations, security, master data
-- Every tenant-owned table carries organization_id (enforced by Hibernate @TenantId filtering
-- and by explicit repository scoping). Money = numeric(18,2); quantities = numeric(18,4).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ───────────────────────── Organizations & security ─────────────────────────

CREATE TABLE organizations (
  id                        uuid PRIMARY KEY,
  name                      varchar(200) NOT NULL,
  slug                      varchar(120) NOT NULL UNIQUE,
  industry                  varchar(60)  NOT NULL DEFAULT 'PRECISION_MANUFACTURING',
  country                   varchar(80),
  currency                  varchar(3)   NOT NULL DEFAULT 'INR',
  timezone                  varchar(64)  NOT NULL DEFAULT 'Asia/Kolkata',
  logo_key                  varchar(300),
  settings                  jsonb        NOT NULL DEFAULT '{}'::jsonb,
  default_profit_margin_pct numeric(6,2) NOT NULL DEFAULT 15.00,
  preferred_uom             varchar(20),
  employee_count            varchar(30),
  monthly_order_volume      varchar(30),
  erp_software              varchar(100),
  accounting_software       varchar(100),
  approval_hierarchy        varchar(40)  NOT NULL DEFAULT 'ROLE_BASED',
  onboarding_step           varchar(40)  NOT NULL DEFAULT 'PROFILE',
  onboarding_completed_at   timestamptz,
  is_demo                   boolean      NOT NULL DEFAULT false,
  created_at                timestamptz  NOT NULL DEFAULT now(),
  updated_at                timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id                   uuid PRIMARY KEY,
  email                varchar(320) NOT NULL,
  password_hash        varchar(120) NOT NULL,
  name                 varchar(120) NOT NULL,
  job_title            varchar(120),
  phone                varchar(40),
  avatar_key           varchar(300),
  email_verified_at    timestamptz,
  mfa_enabled          boolean      NOT NULL DEFAULT false,
  mfa_secret           varchar(200),
  status               varchar(20)  NOT NULL DEFAULT 'ACTIVE',
  failed_login_count   int          NOT NULL DEFAULT 0,
  locked_until         timestamptz,
  last_login_at        timestamptz,
  must_change_password boolean      NOT NULL DEFAULT false,
  is_platform_admin    boolean      NOT NULL DEFAULT false,
  created_at           timestamptz  NOT NULL DEFAULT now(),
  updated_at           timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_users_email ON users (lower(email));

CREATE TABLE departments (
  id               uuid PRIMARY KEY,
  organization_id  uuid NOT NULL REFERENCES organizations(id),
  code             varchar(30)  NOT NULL,
  name             varchar(100) NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE TABLE organization_memberships (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  user_id         uuid NOT NULL REFERENCES users(id),
  role            varchar(40)  NOT NULL,
  department_id   uuid REFERENCES departments(id),
  is_owner        boolean      NOT NULL DEFAULT false,
  status          varchar(20)  NOT NULL DEFAULT 'ACTIVE',
  invited_by      uuid REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE TABLE invitations (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  email           varchar(320) NOT NULL,
  role            varchar(40) NOT NULL,
  department_id   uuid REFERENCES departments(id),
  token_hash      varchar(128) NOT NULL UNIQUE,
  expires_at      timestamptz NOT NULL,
  accepted_at     timestamptz,
  invited_by      uuid REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_invitations_org ON invitations (organization_id);

CREATE TABLE action_tokens (
  id         uuid PRIMARY KEY,
  user_id    uuid REFERENCES users(id),
  email      varchar(320),
  purpose    varchar(40)  NOT NULL,
  token_hash varchar(128) NOT NULL UNIQUE,
  payload    jsonb,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id                  uuid PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES users(id),
  refresh_token_hash  varchar(128) NOT NULL UNIQUE,
  organization_id     uuid REFERENCES organizations(id),
  device_info         varchar(300),
  ip_address          varchar(64),
  created_at          timestamptz NOT NULL DEFAULT now(),
  last_used_at        timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz NOT NULL,
  revoked_at          timestamptz
);
CREATE INDEX ix_sessions_user ON sessions (user_id);

CREATE TABLE auth_events (
  id         uuid PRIMARY KEY,
  user_id    uuid,
  email      varchar(320),
  event_type varchar(40) NOT NULL,
  success    boolean     NOT NULL,
  ip_address varchar(64),
  details    varchar(500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_auth_events_user ON auth_events (user_id, created_at DESC);

CREATE TABLE audit_logs (
  id              uuid PRIMARY KEY,
  organization_id uuid,
  actor_id        uuid,
  actor_name      varchar(120),
  action          varchar(80)  NOT NULL,
  entity_type     varchar(60),
  entity_id       uuid,
  entity_label    varchar(200),
  before_data     jsonb,
  after_data      jsonb,
  ip_address      varchar(64),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_org ON audit_logs (organization_id, created_at DESC);
CREATE INDEX ix_audit_entity ON audit_logs (entity_type, entity_id);

CREATE TABLE notifications (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  user_id         uuid NOT NULL REFERENCES users(id),
  type            varchar(60)  NOT NULL,
  title           varchar(200) NOT NULL,
  message         varchar(1000),
  link            varchar(300),
  read_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_notifications_user ON notifications (user_id, created_at DESC);

CREATE TABLE delegations (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  from_user_id    uuid NOT NULL REFERENCES users(id),
  to_user_id      uuid NOT NULL REFERENCES users(id),
  start_at        timestamptz NOT NULL,
  end_at          timestamptz NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────── Master data ─────────────────────────

CREATE TABLE customers (
  id                  uuid PRIMARY KEY,
  organization_id     uuid NOT NULL REFERENCES organizations(id),
  code                varchar(40)  NOT NULL,
  name                varchar(200) NOT NULL,
  legal_name          varchar(200),
  email               varchar(320),
  phone               varchar(40),
  website             varchar(200),
  tax_id              varchar(60),
  billing_address     jsonb,
  shipping_address    jsonb,
  currency            varchar(3)   NOT NULL DEFAULT 'INR',
  payment_terms_days  int          NOT NULL DEFAULT 30,
  status              varchar(20)  NOT NULL DEFAULT 'ACTIVE',
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);
CREATE INDEX ix_customers_org ON customers (organization_id, name);

CREATE TABLE customer_contacts (
  id           uuid PRIMARY KEY,
  customer_id  uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  name         varchar(120) NOT NULL,
  email        varchar(320),
  phone        varchar(40),
  designation  varchar(100),
  is_primary   boolean     NOT NULL DEFAULT false
);

CREATE TABLE materials (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  code            varchar(40)  NOT NULL,
  name            varchar(160) NOT NULL,
  grade           varchar(80),
  specification   varchar(300),
  unit            varchar(20)  NOT NULL DEFAULT 'KG',
  standard_cost   numeric(18,4),
  density_kg_m3   numeric(12,4),
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE TABLE products (
  id                 uuid PRIMARY KEY,
  organization_id    uuid NOT NULL REFERENCES organizations(id),
  code               varchar(60)  NOT NULL,
  name               varchar(200) NOT NULL,
  description        text,
  category           varchar(80),
  unit               varchar(20)  NOT NULL DEFAULT 'PCS',
  material_id        uuid REFERENCES materials(id),
  standard_cost      numeric(18,4) NOT NULL DEFAULT 0,
  labour_cost        numeric(18,4) NOT NULL DEFAULT 0,
  machine_cost       numeric(18,4) NOT NULL DEFAULT 0,
  tooling_cost       numeric(18,4) NOT NULL DEFAULT 0,
  packaging_cost     numeric(18,4) NOT NULL DEFAULT 0,
  subcontract_cost   numeric(18,4) NOT NULL DEFAULT 0,
  overhead_pct       numeric(6,2)  NOT NULL DEFAULT 0,
  drawing_number     varchar(80),
  drawing_revision   varchar(20),
  revision           varchar(20)  NOT NULL DEFAULT 'A',
  specification      text,
  tolerances         varchar(300),
  finish             varchar(120),
  min_order_qty      numeric(18,4) NOT NULL DEFAULT 1,
  status             varchar(20)  NOT NULL DEFAULT 'ACTIVE',
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);
CREATE INDEX ix_products_org ON products (organization_id, code);

CREATE TABLE product_revisions (
  id               uuid PRIMARY KEY,
  product_id       uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  revision         varchar(20) NOT NULL,
  drawing_revision varchar(20),
  change_summary   text,
  changed_by       uuid,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE product_customer_mappings (
  id                    uuid PRIMARY KEY,
  product_id            uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  customer_id           uuid NOT NULL REFERENCES customers(id),
  customer_part_number  varchar(80),
  customer_description  varchar(200),
  approved_price        numeric(18,4),
  currency              varchar(3) NOT NULL DEFAULT 'INR',
  created_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, customer_part_number)
);

CREATE TABLE bom_items (
  id             uuid PRIMARY KEY,
  product_id     uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  material_id    uuid REFERENCES materials(id),
  component_id   uuid REFERENCES products(id),
  quantity       numeric(18,4) NOT NULL,
  unit           varchar(20)  NOT NULL DEFAULT 'KG',
  notes          varchar(300),
  sort_order     int NOT NULL DEFAULT 0
);

CREATE TABLE pricing_agreements (
  id                  uuid PRIMARY KEY,
  organization_id     uuid NOT NULL REFERENCES organizations(id),
  customer_id         uuid NOT NULL REFERENCES customers(id),
  product_id          uuid REFERENCES products(id),
  agreement_number    varchar(60),
  price               numeric(18,4) NOT NULL,
  currency            varchar(3)   NOT NULL DEFAULT 'INR',
  min_qty             numeric(18,4) NOT NULL DEFAULT 1,
  max_qty             numeric(18,4),
  discount_pct        numeric(6,2)  NOT NULL DEFAULT 0,
  payment_terms_days  int,
  valid_from          date,
  valid_to            date,
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_pricing_org ON pricing_agreements (organization_id, customer_id);

CREATE TABLE exchange_rates (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  base_currency   varchar(3) NOT NULL,
  target_currency varchar(3) NOT NULL,
  rate            numeric(18,8) NOT NULL,
  effective_date  date NOT NULL DEFAULT current_date,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, base_currency, target_currency, effective_date)
);
