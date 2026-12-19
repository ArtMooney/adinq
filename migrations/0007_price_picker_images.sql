CREATE TABLE `price_picker_images` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`sort_order` integer,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`marketplace_id` text NOT NULL,
	`photo` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_picker_images_marketplace_id_unique` ON `price_picker_images` (`marketplace_id`);--> statement-breakpoint
ALTER TABLE `price_picker_settings` ADD `butikstv_image` text;--> statement-breakpoint
ALTER TABLE `price_picker_settings` ADD `storbild_image` text;
--> statement-breakpoint
INSERT INTO price_picker_images (title, marketplace_id, photo, sort_order) VALUES
  ('Gislaved - Järnvägsgatan', '800801', 'prisvaljare-800801-78f5dff7017d.jpg', 1),
  ('Borås - ICA Maxi Öst', '800818', 'prisvaljare-800818-5a73063b5003.webp', 2),
  ('Eskilstuna GK - Skärmar i klubbhuset', '5237', NULL, 3),
  ('Eskilstuna GK - Skärm vid vägen', '5252', 'prisvaljare-5252-92e8428105bc.webp', 4),
  ('Eskilstuna - E20/Svista', '11', 'prisvaljare-11-8c7dfe961bce.webp', 5),
  ('Torshälla - Ellfolk Arena', '10', 'prisvaljare-10-3f7658dcdfd5.webp', 6),
  ('Torshälla - Eskilstunavägen 18', '5262', 'prisvaljare-5262-8cb617722c62.webp', 7),
  ('Eskilstuna - ICA Maxi', '800010', 'prisvaljare-800010-80b1dca8647e.webp', 8),
  ('Eskilstuna - ICA Stenby', '5212', 'prisvaljare-5212-f14420cd3607.webp', 9),
  ('Eskilstuna - Rojan Food', '5246', 'prisvaljare-5246-49d857fe644e.jpg', 10),
  ('Strängnäs - Friskishuset', '5225', 'prisvaljare-5225-0ae9c6f50ee8.webp', 11);
