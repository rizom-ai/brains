CREATE TABLE `auth_people_group_members` (
	`id` text NOT NULL,
	`group_id` text NOT NULL,
	`person_id` text NOT NULL,
	`added_by` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`group_id`, `person_id`),
	FOREIGN KEY (`group_id`) REFERENCES `auth_people_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `auth_people`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_auth_people_group_members_person` ON `auth_people_group_members` (`person_id`);--> statement-breakpoint
CREATE TABLE `auth_people_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_auth_people_groups_name` ON `auth_people_groups` (lower("name"));--> statement-breakpoint
CREATE TABLE `entity_group_read_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`sharing_key` text NOT NULL,
	`granted_by` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `auth_people_groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_entity_group_read_grants_group_instance` ON `entity_group_read_grants` (`group_id`,`entity_type`,`entity_id`,`sharing_key`);--> statement-breakpoint
CREATE INDEX `idx_entity_group_read_grants_instance` ON `entity_group_read_grants` (`entity_type`,`entity_id`,`sharing_key`);