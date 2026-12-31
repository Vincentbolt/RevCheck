ALTER TABLE purchase_orders ADD COLUMN agreed_version integer,
  ADD CONSTRAINT po_agreed_version_fk FOREIGN KEY (quotation_id, agreed_version)
  REFERENCES quotation_versions (quotation_id, version),
  ADD CONSTRAINT po_agreed_quote CHECK (agreed_version IS NULL OR quotation_id IS NOT NULL);

-- Never infer an agreement from the newest revision or an unrelated order.
WITH last_run AS (
  SELECT DISTINCT ON (purchase_order_id) purchase_order_id, organization_id, quotation_version_id, completed_at
  FROM verification_sessions WHERE status='COMPLETED'
  ORDER BY purchase_order_id, created_at DESC, id DESC
)
UPDATE purchase_orders p SET agreed_version=v.version
FROM last_run s JOIN quotation_versions v ON s.quotation_version_id=v.id
JOIN quotations q ON q.id=v.quotation_id
WHERE p.id=s.purchase_order_id AND p.organization_id=s.organization_id
 AND p.organization_id=q.organization_id AND p.customer_id=q.customer_id
 AND p.quotation_id=q.id AND p.currency=v.currency AND q.status<>'CANCELLED'
 AND v.status='CUSTOMER_ACCEPTED' AND v.decided_at <= s.completed_at;

ALTER TABLE invoices ADD COLUMN import_source varchar(32);
CREATE TABLE sales_requests (
 id uuid PRIMARY KEY, submitted_at timestamptz NOT NULL DEFAULT now(),
 name varchar(150) NOT NULL, email varchar(254) NOT NULL, company varchar(200) NOT NULL,
 country varchar(100) NOT NULL, industry varchar(120) NOT NULL, volume varchar(60) NOT NULL,
 message varchar(2000), attempts integer NOT NULL DEFAULT 0,
 next_attempt_at timestamptz NOT NULL DEFAULT now(), emailed_at timestamptz
);
CREATE INDEX sales_pending ON sales_requests(next_attempt_at) WHERE emailed_at IS NULL;
