CREATE TABLE `price_picker_offers` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`sealed` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `price_picker_sign_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`staff_key` text NOT NULL,
	`location` text NOT NULL,
	`amount` integer NOT NULL,
	`mode` text NOT NULL,
	`percent` real,
	`saved_at` integer NOT NULL
);
