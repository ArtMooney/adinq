CREATE TABLE `price_picker_catalog` (
	`id` integer PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `price_picker_occupancy` (
	`id` integer PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `price_picker_sessions` (
	`email` text PRIMARY KEY NOT NULL,
	`code_hash` text,
	`requested_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`token_hash` text,
	`expires_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_picker_sessions_token_hash_unique` ON `price_picker_sessions` (`token_hash`);--> statement-breakpoint
CREATE TABLE `price_picker_settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`sort_order` integer,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`channels` text NOT NULL,
	`default_flow` text NOT NULL,
	`max_discount` integer,
	`max_commission_discount` integer,
	`commission_tier` text
);
--> statement-breakpoint
CREATE TABLE `price_picker_staff` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`sort_order` integer,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_picker_staff_email_unique` ON `price_picker_staff` (`email` COLLATE NOCASE);
--> statement-breakpoint
CREATE TRIGGER price_picker_staff_changed AFTER UPDATE OF email, role ON price_picker_staff
BEGIN
  DELETE FROM price_picker_sessions WHERE email = OLD.email;
END;
--> statement-breakpoint
CREATE TRIGGER price_picker_staff_removed AFTER DELETE ON price_picker_staff
BEGIN
  DELETE FROM price_picker_sessions WHERE email = OLD.email;
END;
--> statement-breakpoint
INSERT INTO price_picker_settings (title, channels, default_flow, commission_tier, sort_order)
VALUES ('Prisväljaren', 'Båda', 'Välj medium', 'Excel', 1);
--> statement-breakpoint
CREATE TABLE `price_picker_requests` (
	`ref` text PRIMARY KEY NOT NULL,
	`client` text NOT NULL,
	`fingerprint` text NOT NULL,
	`created_at` integer NOT NULL
);
