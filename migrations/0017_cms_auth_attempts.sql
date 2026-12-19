CREATE TABLE `cms_auth_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bucket` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cms_auth_bucket_expiry` ON `cms_auth_attempts` (`bucket`,`expires_at`);--> statement-breakpoint
CREATE INDEX `cms_auth_expiry` ON `cms_auth_attempts` (`expires_at`);