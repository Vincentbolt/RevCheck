-- RevCheck schema — V2: commercial operations, documents, verification, finance, changes, approvals

-- ───────────────────────── Quotations ─────────────────────────

CREATE TABLE quotations (
  id                     uuid PRIMARY KEY,
  organization_id        uuid NOT NULL REFERENCES organizations(id),
  customer_id            uuid NOT NULL REFERENCES customers(id),
  number                 varchar(40)  NOT NULL,
  status                 varchar(30)  NOT NULL DEFAULT 'DRAFT',
  currency               varchar(3)   NOT NULL DEFAULT 'INR',
  current_version        int          NOT NULL DEFAULT 1,
  target_margin_pct      numeric(6,2),
  created_by             uuid,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, number)
);

CREATE TABLE quotation_versions (
  id                     uuid PRIMARY KEY,
  quotation_id           uuid NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  version                int         NOT NULL,
  status                 varchar(30) NOT NULL DEFAULT 'DRAFT',
  currency               varchar(3)  NOT NULL,
  subtotal               numeric(18,2) NOT NULL DEFAULT 0,
  discount_pct           numeric(6,2)  NOT NULL DEFAULT 0,
  discount_amount        numeric(18,2) NOT NULL DEFAULT 0,
  tax_pct                numeric(6,2)  NOT NULL DEFAULT 0,
  tax_amount             numeric(18,2) NOT NULL DEFAULT 0,
  shipping_charge        numeric(18,2) NOT NULL DEFAULT 0,
  tooling_charge         numeric(18,2) NOT NULL DEFAULT 0,
  packaging_charge       numeric(18,2) NOT NULL DEFAULT 0,
  total                  numeric(18,2) NOT NULL DEFAULT 0,
  estimated_cost         numeric(18,2) NOT NULL DEFAULT 0,
  valid_until            date,
  payment_terms_days     int,
  delivery_days          int,
  delivery_location      varchar(200),
  incoterms              varchar(20),
  freight_responsibility varchar(30) DEFAULT 'SELLER',
  packaging_instructions varchar(300),
  terms_text             text,
  revision_note          varchar(500),
  pdf_key                varchar(300),
  created_by             uuid,
  approved_by            uuid,
  approved_at            timestamptz,
  sent_at                timestamptz,
  decided_at             timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quotation_id, version)
);

CREATE TABLE quotation_lines (
  id                    uuid PRIMARY KEY,
  quotation_version_id  uuid NOT NULL REFERENCES quotation_versions(id) ON DELETE CASCADE,
  product_id            uuid REFERENCES products(id),
  sort_order            int NOT NULL DEFAULT 0,
  description           varchar(300) NOT NULL,
  part_number           varchar(80),
  customer_part_number  varchar(80),
  material_grade        varchar(80),
  drawing_number        varchar(80),
  drawing_revision      varchar(20),
  tolerances            varchar(200),
  finish                varchar(120),
  process_notes         varchar(300),
  quantity              numeric(18,4) NOT NULL,
  unit                  varchar(20)  NOT NULL DEFAULT 'PCS',
  unit_price            numeric(18,4) NOT NULL,
  discount_pct          numeric(6,2)  NOT NULL DEFAULT 0,
  unit_cost             numeric(18,4) NOT NULL DEFAULT 0,
  line_total            numeric(18,2) NOT NULL,
  estimated_cost        numeric(18,2) NOT NULL DEFAULT 0
);
CREATE INDEX ix_qlines_version ON quotation_lines (quotation_version_id, sort_order);

-- ───────────────────────── Customer purchase orders ─────────────────────────

CREATE TABLE purchase_orders (
  id                        uuid PRIMARY KEY,
  organization_id           uuid NOT NULL REFERENCES organizations(id),
  customer_id               uuid NOT NULL REFERENCES customers(id),
  number                    varchar(60)  NOT NULL,
  revision_label            varchar(20)  NOT NULL DEFAULT 'ORIGINAL',
  parent_order_id           uuid REFERENCES purchase_orders(id),
  quotation_id              uuid REFERENCES quotations(id),
  status                    varchar(30)  NOT NULL DEFAULT 'RECEIVED',
  currency                  varchar(3)   NOT NULL DEFAULT 'INR',
  order_date                date,
  payment_terms_days        int,
  delivery_date             date,
  delivery_days             int,
  delivery_location         varchar(200),
  incoterms                 varchar(20),
  freight_responsibility    varchar(30),
  packaging_instructions    varchar(300),
  requires_partial_shipment boolean      NOT NULL DEFAULT false,
  notes                     text,
  subtotal                  numeric(18,2) NOT NULL DEFAULT 0,
  discount_pct              numeric(6,2)  NOT NULL DEFAULT 0,
  tax_pct                   numeric(6,2)  NOT NULL DEFAULT 0,
  total                     numeric(18,2) NOT NULL DEFAULT 0,
  production_status         varchar(20)  NOT NULL DEFAULT 'NOT_STARTED',
  production_started_at     timestamptz,
  production_progress_pct   numeric(5,2) NOT NULL DEFAULT 0,
  is_duplicate              boolean      NOT NULL DEFAULT false,
  duplicate_of_id           uuid REFERENCES purchase_orders(id),
  risk_level                varchar(20),
  verification_status       varchar(20)  NOT NULL DEFAULT 'PENDING',
  received_at               timestamptz NOT NULL DEFAULT now(),
  source_document_id        uuid,
  created_by                uuid,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, customer_id, number, revision_label)
);
CREATE INDEX ix_po_org_status ON purchase_orders (organization_id, status);
CREATE INDEX ix_po_org_received ON purchase_orders (organization_id, received_at DESC);

CREATE TABLE purchase_order_lines (
  id                   uuid PRIMARY KEY,
  purchase_order_id    uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id           uuid REFERENCES products(id),
  quotation_line_id    uuid REFERENCES quotation_lines(id),
  sort_order           int NOT NULL DEFAULT 0,
  description          varchar(300) NOT NULL,
  part_number          varchar(80),
  customer_part_number varchar(80),
  material_grade       varchar(80),
  drawing_number       varchar(80),
  drawing_revision     varchar(20),
  tolerances           varchar(200),
  finish               varchar(120),
  quantity             numeric(18,4) NOT NULL,
  unit                 varchar(20)  NOT NULL DEFAULT 'PCS',
  unit_price           numeric(18,4) NOT NULL,
  discount_pct         numeric(6,2)  NOT NULL DEFAULT 0,
  line_total           numeric(18,2) NOT NULL,
  match_status         varchar(20)  NOT NULL DEFAULT 'UNMATCHED',
  match_confidence     numeric(5,2),
  is_corrected         boolean      NOT NULL DEFAULT false
);
CREATE INDEX ix_polines_po ON purchase_order_lines (purchase_order_id, sort_order);

CREATE TABLE order_line_costs (
  id                   uuid PRIMARY KEY,
  organization_id      uuid NOT NULL REFERENCES organizations(id),
  purchase_order_line_id uuid NOT NULL REFERENCES purchase_order_lines(id) ON DELETE CASCADE,
  material_cost        numeric(18,4) NOT NULL DEFAULT 0,
  labour_cost          numeric(18,4) NOT NULL DEFAULT 0,
  machine_cost         numeric(18,4) NOT NULL DEFAULT 0,
  tooling_cost         numeric(18,4) NOT NULL DEFAULT 0,
  subcontract_cost     numeric(18,4) NOT NULL DEFAULT 0,
  packaging_cost       numeric(18,4) NOT NULL DEFAULT 0,
  logistics_cost       numeric(18,4) NOT NULL DEFAULT 0,
  overhead_cost        numeric(18,4) NOT NULL DEFAULT 0,
  source               varchar(20)  NOT NULL DEFAULT 'STANDARD',
  notes                varchar(300),
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (purchase_order_line_id)
);

-- ───────────────────────── Sales orders (accepted POs) ─────────────────────────

CREATE TABLE sales_orders (
  id                uuid PRIMARY KEY,
  organization_id   uuid NOT NULL REFERENCES organizations(id),
  purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id),
  number            varchar(40) NOT NULL,
  status            varchar(20) NOT NULL DEFAULT 'CONFIRMED',
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, number)
);

-- ───────────────────────── Documents & AI processing ─────────────────────────

CREATE TABLE documents (
  id                uuid PRIMARY KEY,
  organization_id   uuid NOT NULL REFERENCES organizations(id),
  name              varchar(300) NOT NULL,
  original_filename varchar(300) NOT NULL,
  category          varchar(40),
  content_type      varchar(120),
  size_bytes        bigint NOT NULL,
  sha256            varchar(64)  NOT NULL,
  storage_key       varchar(300) NOT NULL,
  current_version   int          NOT NULL DEFAULT 1,
  customer_id       uuid REFERENCES customers(id),
  purchase_order_id uuid REFERENCES purchase_orders(id),
  quotation_id      uuid REFERENCES quotations(id),
  status            varchar(20)  NOT NULL DEFAULT 'UPLOADED',
  is_duplicate      boolean      NOT NULL DEFAULT false,
  duplicate_of_id   uuid REFERENCES documents(id),
  page_count        int,
  uploaded_by       uuid,
  notes             varchar(500),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_documents_org ON documents (organization_id, created_at DESC);
CREATE INDEX ix_documents_hash ON documents (organization_id, sha256);

CREATE TABLE document_versions (
  id            uuid PRIMARY KEY,
  document_id   uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version       int         NOT NULL,
  storage_key   varchar(300) NOT NULL,
  sha256        varchar(64)  NOT NULL,
  size_bytes    bigint       NOT NULL,
  uploaded_by   uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version)
);

CREATE TABLE extraction_jobs (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  document_id     uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  mode            varchar(20)  NOT NULL,
  provider        varchar(40),
  model           varchar(80),
  prompt_version  varchar(20),
  status          varchar(20)  NOT NULL DEFAULT 'PENDING',
  attempt         int          NOT NULL DEFAULT 0,
  text_content    text,
  extracted_json  jsonb,
  confidence      numeric(5,4),
  tokens_in       int          NOT NULL DEFAULT 0,
  tokens_out      int          NOT NULL DEFAULT 0,
  cost_usd        numeric(12,6) NOT NULL DEFAULT 0,
  duration_ms     int,
  error_message   varchar(1000),
  started_at      timestamptz,
  finished_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_jobs_doc ON extraction_jobs (document_id, created_at DESC);

CREATE TABLE extracted_fields (
  id                uuid PRIMARY KEY,
  extraction_job_id uuid NOT NULL REFERENCES extraction_jobs(id) ON DELETE CASCADE,
  field_name        varchar(80)  NOT NULL,
  field_value       varchar(2000),
  confidence        numeric(5,4) NOT NULL DEFAULT 0,
  page_number       int,
  source_text       varchar(2000),
  is_corrected      boolean      NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_fields_job ON extracted_fields (extraction_job_id);

CREATE TABLE ai_usage_records (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  provider        varchar(40),
  model           varchar(80),
  operation       varchar(60),
  tokens_in       int NOT NULL DEFAULT 0,
  tokens_out      int NOT NULL DEFAULT 0,
  cost_usd        numeric(12,6) NOT NULL DEFAULT 0,
  duration_ms     int,
  success         boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ai_usage_org ON ai_usage_records (organization_id, created_at DESC);

CREATE TABLE ai_corrections (
  id                 uuid PRIMARY KEY,
  extracted_field_id uuid NOT NULL REFERENCES extracted_fields(id),
  old_value          varchar(2000),
  new_value          varchar(2000),
  corrected_by       uuid,
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────── Verification ─────────────────────────

CREATE TABLE verification_sessions (
  id                      uuid PRIMARY KEY,
  organization_id         uuid NOT NULL REFERENCES organizations(id),
  purchase_order_id       uuid NOT NULL REFERENCES purchase_orders(id),
  quotation_version_id    uuid REFERENCES quotation_versions(id),
  mode                    varchar(20) NOT NULL DEFAULT 'MANUAL',
  status                  varchar(20) NOT NULL DEFAULT 'PENDING',
  lines_compared          int NOT NULL DEFAULT 0,
  fields_compared         int NOT NULL DEFAULT 0,
  discrepancies_found     int NOT NULL DEFAULT 0,
  critical_count          int NOT NULL DEFAULT 0,
  total_financial_impact  numeric(18,2) NOT NULL DEFAULT 0,
  summary                 jsonb,
  started_at              timestamptz,
  completed_at            timestamptz,
  created_by              uuid,
  created_at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_vs_po ON verification_sessions (purchase_order_id, created_at DESC);

CREATE TABLE discrepancies (
  id                    uuid PRIMARY KEY,
  organization_id       uuid NOT NULL REFERENCES organizations(id),
  number                varchar(40)  NOT NULL,
  purchase_order_id     uuid NOT NULL REFERENCES purchase_orders(id),
  verification_session_id uuid REFERENCES verification_sessions(id),
  quotation_line_id     uuid REFERENCES quotation_lines(id),
  purchase_order_line_id uuid REFERENCES purchase_order_lines(id),
  customer_id           uuid REFERENCES customers(id),
  product_id            uuid REFERENCES products(id),
  category              varchar(20)  NOT NULL,
  field_name            varchar(60)  NOT NULL,
  title                 varchar(200) NOT NULL,
  description           text,
  expected_value        varchar(500),
  received_value        varchar(500),
  difference_value      numeric(18,4),
  financial_impact      numeric(18,2) NOT NULL DEFAULT 0,
  impact_type           varchar(30)  NOT NULL DEFAULT 'REQUIRES_CONFIRMATION',
  severity              varchar(20)  NOT NULL DEFAULT 'MEDIUM',
  status                varchar(30)  NOT NULL DEFAULT 'OPEN',
  confidence            numeric(5,4) NOT NULL DEFAULT 0,
  evidence              jsonb,
  recommended_action    varchar(500),
  rule_code             varchar(60),
  department_id         uuid REFERENCES departments(id),
  assigned_to           uuid REFERENCES users(id),
  due_date              date,
  resolution_note       varchar(1000),
  resolved_at           timestamptz,
  resolved_by           uuid,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, number)
);
CREATE INDEX ix_disc_org_status ON discrepancies (organization_id, status);
CREATE INDEX ix_disc_po ON discrepancies (purchase_order_id);
CREATE INDEX ix_disc_severity ON discrepancies (organization_id, severity);

CREATE TABLE discrepancy_events (
  id             uuid PRIMARY KEY,
  discrepancy_id uuid NOT NULL REFERENCES discrepancies(id) ON DELETE CASCADE,
  actor_id       uuid,
  action         varchar(60) NOT NULL,
  comment        varchar(1000),
  from_status    varchar(30),
  to_status      varchar(30),
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE business_rules (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  code            varchar(60)  NOT NULL,
  name            varchar(160) NOT NULL,
  category        varchar(30)  NOT NULL,
  description     varchar(500),
  field_name      varchar(60),
  operator        varchar(20),
  threshold_value numeric(18,6),
  tolerance_pct   numeric(8,4),
  severity        varchar(20)  NOT NULL DEFAULT 'MEDIUM',
  approver_role   varchar(40),
  department_code varchar(30),
  is_active       boolean      NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE TABLE profitability_snapshots (
  id                     uuid PRIMARY KEY,
  organization_id        uuid NOT NULL REFERENCES organizations(id),
  purchase_order_id      uuid NOT NULL REFERENCES purchase_orders(id),
  snapshot_type          varchar(20) NOT NULL,
  currency               varchar(3)  NOT NULL,
  quoted_revenue         numeric(18,2) NOT NULL DEFAULT 0,
  revised_revenue        numeric(18,2) NOT NULL DEFAULT 0,
  expected_cost_original numeric(18,2) NOT NULL DEFAULT 0,
  expected_cost_current  numeric(18,2) NOT NULL DEFAULT 0,
  gross_profit_original  numeric(18,2) NOT NULL DEFAULT 0,
  gross_profit_current   numeric(18,2) NOT NULL DEFAULT 0,
  margin_original_pct    numeric(10,4) NOT NULL DEFAULT 0,
  margin_current_pct     numeric(10,4) NOT NULL DEFAULT 0,
  margin_deterioration_pts numeric(10,4) NOT NULL DEFAULT 0,
  recoverable_charges    numeric(18,2) NOT NULL DEFAULT 0,
  approved_corrections   numeric(18,2) NOT NULL DEFAULT 0,
  realized_improvements  numeric(18,2) NOT NULL DEFAULT 0,
  inputs                 jsonb,
  created_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_snap_po ON profitability_snapshots (purchase_order_id, created_at DESC);

-- ───────────────────────── Change requests & revenue recovery ─────────────────────────

CREATE TABLE change_requests (
  id                            uuid PRIMARY KEY,
  organization_id               uuid NOT NULL REFERENCES organizations(id),
  number                        varchar(40)  NOT NULL,
  purchase_order_id             uuid NOT NULL REFERENCES purchase_orders(id),
  customer_id                   uuid NOT NULL REFERENCES customers(id),
  title                         varchar(200) NOT NULL,
  description                   text,
  source                        varchar(30)  NOT NULL DEFAULT 'MANUAL',
  source_document_id            uuid,
  status                        varchar(40)  NOT NULL DEFAULT 'DETECTED',
  additional_cost               numeric(18,2) NOT NULL DEFAULT 0,
  proposed_price                numeric(18,2) NOT NULL DEFAULT 0,
  approved_price                numeric(18,2),
  currency                      varchar(3)   NOT NULL DEFAULT 'INR',
  production_status_at_request  varchar(20),
  production_progress_at_request numeric(5,2) NOT NULL DEFAULT 0,
  requires_revised_quotation    boolean      NOT NULL DEFAULT true,
  affected_items                varchar(1000),
  customer_message              text,
  customer_response             varchar(1000),
  customer_responded_at         timestamptz,
  implemented_at                timestamptz,
  invoice_id                    uuid,
  created_by                    uuid,
  created_at                    timestamptz NOT NULL DEFAULT now(),
  updated_at                    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, number)
);
CREATE INDEX ix_cr_org_status ON change_requests (organization_id, status);

CREATE TABLE change_request_items (
  id                 uuid PRIMARY KEY,
  change_request_id  uuid NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  category           varchar(40) NOT NULL,
  description        varchar(300) NOT NULL,
  quantity           numeric(18,4) NOT NULL DEFAULT 1,
  unit_cost          numeric(18,4) NOT NULL DEFAULT 0,
  total_cost         numeric(18,2) NOT NULL DEFAULT 0,
  charge_price       numeric(18,2) NOT NULL DEFAULT 0,
  sort_order         int NOT NULL DEFAULT 0
);

CREATE TABLE change_request_history (
  id                 uuid PRIMARY KEY,
  change_request_id  uuid NOT NULL REFERENCES change_requests(id) ON DELETE CASCADE,
  actor_id           uuid,
  from_status        varchar(40),
  to_status          varchar(40),
  note               varchar(1000),
  snapshot           jsonb,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE invoices (
  id                uuid PRIMARY KEY,
  organization_id   uuid NOT NULL REFERENCES organizations(id),
  customer_id       uuid NOT NULL REFERENCES customers(id),
  purchase_order_id uuid REFERENCES purchase_orders(id),
  number            varchar(40)  NOT NULL,
  status            varchar(20)  NOT NULL DEFAULT 'ISSUED',
  currency          varchar(3)   NOT NULL,
  subtotal          numeric(18,2) NOT NULL DEFAULT 0,
  tax_amount        numeric(18,2) NOT NULL DEFAULT 0,
  total             numeric(18,2) NOT NULL DEFAULT 0,
  paid_amount       numeric(18,2) NOT NULL DEFAULT 0,
  issued_at         date,
  due_date          date,
  source_document_id uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, number)
);

CREATE TABLE invoice_items (
  id                  uuid PRIMARY KEY,
  invoice_id          uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description         varchar(300) NOT NULL,
  quantity            numeric(18,4) NOT NULL DEFAULT 1,
  unit_price          numeric(18,4) NOT NULL DEFAULT 0,
  line_total          numeric(18,2) NOT NULL DEFAULT 0,
  change_request_id   uuid REFERENCES change_requests(id),
  purchase_order_line_id uuid REFERENCES purchase_order_lines(id),
  verification_status varchar(30) NOT NULL DEFAULT 'PENDING',
  sort_order          int NOT NULL DEFAULT 0
);

CREATE TABLE revenue_recoveries (
  id                  uuid PRIMARY KEY,
  organization_id     uuid NOT NULL REFERENCES organizations(id),
  purchase_order_id   uuid NOT NULL REFERENCES purchase_orders(id),
  change_request_id   uuid REFERENCES change_requests(id),
  discrepancy_id      uuid REFERENCES discrepancies(id),
  invoice_id          uuid REFERENCES invoices(id),
  invoice_item_id     uuid REFERENCES invoice_items(id),
  type                varchar(30)  NOT NULL,
  description         varchar(300) NOT NULL,
  amount              numeric(18,2) NOT NULL,
  currency            varchar(3)   NOT NULL,
  status              varchar(30)  NOT NULL DEFAULT 'PENDING',
  invoiced_at         timestamptz,
  paid_at             timestamptz,
  waived_at           timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_rr_org_status ON revenue_recoveries (organization_id, status);

CREATE TABLE payments (
  id            uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  invoice_id    uuid NOT NULL REFERENCES invoices(id),
  amount        numeric(18,2) NOT NULL,
  currency      varchar(3)   NOT NULL,
  paid_at       timestamptz NOT NULL DEFAULT now(),
  method        varchar(40),
  reference     varchar(100),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE benefit_records (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  type            varchar(30)  NOT NULL,
  amount          numeric(18,2) NOT NULL DEFAULT 0,
  hours_saved     numeric(8,2)  NOT NULL DEFAULT 0,
  source_type     varchar(40),
  source_id       uuid,
  description     varchar(500),
  status          varchar(30)  NOT NULL DEFAULT 'PENDING_VERIFICATION',
  verified_by     uuid,
  verified_at     timestamptz,
  rejection_reason varchar(300),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_benefit_org ON benefit_records (organization_id, status);

-- ───────────────────────── Approvals ─────────────────────────

CREATE TABLE approval_policies (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  name            varchar(160) NOT NULL,
  entity_type     varchar(40)  NOT NULL,
  condition_field varchar(60),
  condition_op    varchar(10),
  condition_value numeric(18,6),
  condition_text  varchar(200),
  steps           jsonb        NOT NULL,
  is_active       boolean      NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE approval_flows (
  id              uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  entity_type     varchar(40) NOT NULL,
  entity_id       uuid        NOT NULL,
  entity_label    varchar(120),
  amount          numeric(18,2) NOT NULL DEFAULT 0,
  policy_id       uuid REFERENCES approval_policies(id),
  status          varchar(20) NOT NULL DEFAULT 'PENDING',
  current_step    int         NOT NULL DEFAULT 0,
  created_by      uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  completed_at    timestamptz
);
CREATE INDEX ix_flows_entity ON approval_flows (entity_type, entity_id);
CREATE INDEX ix_flows_org ON approval_flows (organization_id, status);

CREATE TABLE approval_tasks (
  id               uuid PRIMARY KEY,
  flow_id          uuid NOT NULL REFERENCES approval_flows(id) ON DELETE CASCADE,
  step_index       int         NOT NULL,
  role             varchar(40) NOT NULL,
  assigned_to      uuid REFERENCES users(id),
  status           varchar(20) NOT NULL DEFAULT 'PENDING',
  due_at           timestamptz,
  decided_at       timestamptz,
  decision_comment varchar(1000),
  decided_by       uuid,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_tasks_role ON approval_tasks (role, status);

CREATE TABLE approval_comments (
  id         uuid PRIMARY KEY,
  flow_id    uuid NOT NULL REFERENCES approval_flows(id) ON DELETE CASCADE,
  author_id  uuid,
  comment    varchar(1000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────── Optimistic locking columns (records edited concurrently) ─────────────────────────
ALTER TABLE purchase_orders      ADD COLUMN version bigint NOT NULL DEFAULT 0;
ALTER TABLE discrepancies        ADD COLUMN version bigint NOT NULL DEFAULT 0;
ALTER TABLE change_requests      ADD COLUMN version bigint NOT NULL DEFAULT 0;
ALTER TABLE approval_tasks       ADD COLUMN version bigint NOT NULL DEFAULT 0;
ALTER TABLE purchase_order_lines ADD COLUMN version bigint NOT NULL DEFAULT 0;
ALTER TABLE quotation_lines     ADD COLUMN version bigint NOT NULL DEFAULT 0;
