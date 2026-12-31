-- RevCheck schema — V4: per-organization document numbering sequences

CREATE TABLE number_sequences (
  organization_id uuid   NOT NULL REFERENCES organizations(id),
  seq_type        varchar(30) NOT NULL,
  period          varchar(7)  NOT NULL,
  last_value      int         NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, seq_type, period)
);
