-- Existing jobs keep null provenance until a new extraction is requested.
ALTER TABLE extraction_jobs ADD COLUMN source_version integer;
ALTER TABLE extraction_jobs ADD COLUMN source_hash varchar(64);
ALTER TABLE payments ADD COLUMN request_id uuid;
CREATE UNIQUE INDEX ux_payment_request ON payments (organization_id, invoice_id, request_id) WHERE request_id IS NOT NULL;
CREATE INDEX ix_pending_orders ON purchase_orders(organization_id,verification_status,received_at DESC,id DESC);
