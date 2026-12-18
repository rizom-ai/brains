CREATE TABLE `entity_grant_receipts` (
	`operation_id` text PRIMARY KEY NOT NULL,
	`request_hash` text NOT NULL,
	`grant_id` text NOT NULL,
	`changed` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `entity_read_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`person_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`sharing_key` text NOT NULL,
	`granted_by` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `auth_people`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_entity_read_grants_person_instance` ON `entity_read_grants` (`person_id`,`entity_type`,`entity_id`,`sharing_key`);--> statement-breakpoint
CREATE INDEX `idx_entity_read_grants_instance` ON `entity_read_grants` (`entity_type`,`entity_id`,`sharing_key`);