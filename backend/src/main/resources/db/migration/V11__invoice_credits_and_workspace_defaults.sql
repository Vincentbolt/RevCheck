ALTER TABLE invoices ADD COLUMN credited_amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (credited_amount >= 0);
CREATE TABLE invoice_credits (
  organization_id uuid NOT NULL REFERENCES organizations(id),
  invoice_id uuid NOT NULL REFERENCES invoices(id),
  reference varchar(80) NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  reason varchar(300) NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,reference)
);
CREATE INDEX invoice_credit_history ON invoice_credits(invoice_id,created_at);
CREATE TABLE workspace_defaults (
  organization_id uuid NOT NULL REFERENCES organizations(id),
  kind varchar(32) NOT NULL,
  setting_key varchar(200) NOT NULL,
  payload jsonb NOT NULL,
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,kind,setting_key)
);

CREATE TABLE customer_pack_sizes (
  organization_id uuid NOT NULL REFERENCES organizations(id),
  customer_id uuid NOT NULL REFERENCES customers(id),
  part varchar(120) NOT NULL,
  pieces integer NOT NULL CHECK (pieces BETWEEN 1 AND 1000000),
  evidence varchar(160) NOT NULL,
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,customer_id,part)
);
