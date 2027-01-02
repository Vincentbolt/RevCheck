-- Historical verification remains intact. New finance decisions carry an event identifier.
ALTER TABLE benefit_records ADD COLUMN evidence_ref varchar(120);
CREATE UNIQUE INDEX uq_benefit_verified_event ON benefit_records (organization_id, evidence_ref)
    WHERE status = 'VERIFIED' AND evidence_ref IS NOT NULL;
