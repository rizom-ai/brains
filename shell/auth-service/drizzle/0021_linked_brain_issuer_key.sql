DROP INDEX `idx_person_identity_claims_active_key`;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_person_identity_claims_active_issuer_key` ON `person_identity_claims` (`issuer`,`identity_key_hash`) WHERE revoked_at IS NULL AND type = 'oauth';--> statement-breakpoint
CREATE UNIQUE INDEX `idx_person_identity_claims_active_key` ON `person_identity_claims` (`identity_key_hash`) WHERE revoked_at IS NULL AND type <> 'oauth';
