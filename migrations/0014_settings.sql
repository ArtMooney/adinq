CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`email_from` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "settings_single_row" CHECK("settings"."id" = 1)
);
