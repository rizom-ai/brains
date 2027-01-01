CREATE TABLE `entity_attachments` (
	`attached_type` text NOT NULL,
	`attached_id` text NOT NULL,
	`entry_type` text NOT NULL,
	`entry_id` text NOT NULL,
	`without_entry` text NOT NULL,
	PRIMARY KEY(`attached_type`, `attached_id`, `entry_type`, `entry_id`)
);
--> statement-breakpoint
CREATE INDEX `entity_attachments_entry_idx` ON `entity_attachments` (`entry_type`,`entry_id`);