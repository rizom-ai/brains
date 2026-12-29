CREATE TABLE `entity_read_text` (
	`content_hash` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`text` text,
	`unit` text,
	`parts_read` integer,
	`parts_total` integer,
	`error` text,
	`read_at` integer NOT NULL
);
