CREATE TABLE buyer_reviews (
 id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES organizations(id),
 change_id uuid NOT NULL REFERENCES change_requests(id),
 change_version bigint NOT NULL,
 token_hash varchar(128) UNIQUE NOT NULL,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now() + interval '48 hours',
 revoked_at timestamptz,
 responded_at timestamptz,
 approved boolean,
 signer varchar(100),
 response varchar(400)
);
CREATE UNIQUE INDEX buyer_review_open ON buyer_reviews(change_id) WHERE revoked_at IS NULL AND responded_at IS NULL;
CREATE INDEX buyer_review_history ON buyer_reviews(organization_id,change_id,created_at);
