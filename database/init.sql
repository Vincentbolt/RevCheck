-- PostgreSQL bootstrap for RevCheck (applied by docker-compose on first initialisation).
-- The schema itself is created and versioned exclusively by Flyway migrations
-- (backend/src/main/resources/db/migration/V*.sql); do not add tables here.
CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- trigram indexes for document search / fuzzy lookups
COMMENT ON DATABASE revcheck IS 'RevCheck — manufacturing order intelligence, change management and profit protection';
