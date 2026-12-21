CREATE TABLE `oauth_sign_in_approvals` (
	`user_id` text NOT NULL,
	`client_id` text NOT NULL,
	`approved_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `client_id`),
	FOREIGN KEY (`user_id`) REFERENCES `auth_users`(`id`) ON UPDATE no action ON DELETE cascade
);
