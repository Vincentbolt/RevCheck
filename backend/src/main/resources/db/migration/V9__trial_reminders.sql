-- Preserve previously promised trial dates. Milestones are delivered in-app.
ALTER TABLE subscriptions ADD COLUMN reminder_days integer CHECK (reminder_days IN (1,3));
CREATE INDEX IF NOT EXISTS subscription_trials_due ON subscriptions (trial_ends_at) WHERE status = 'TRIALING';
