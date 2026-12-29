-- Migration 0002: Reconcile the production legacy paste schema
-- Existing rows remain non-expiring when expires_at is NULL.

ALTER TABLE pastes ADD COLUMN expires_at INTEGER;
