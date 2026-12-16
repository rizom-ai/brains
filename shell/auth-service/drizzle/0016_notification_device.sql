ALTER TABLE `auth_sessions` ADD `notification_device` text;--> statement-breakpoint
ALTER TABLE `auth_sessions` ADD `notification_until` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_auth_sessions_notification_device` ON `auth_sessions` (`notification_device`);