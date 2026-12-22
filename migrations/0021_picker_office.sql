CREATE TABLE `price_picker_offer_numbers` (
	`year` integer PRIMARY KEY NOT NULL,
	`sequence` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `price_picker_offers` ADD `owner` text;--> statement-breakpoint
ALTER TABLE `price_picker_offers` ADD `summary` text;--> statement-breakpoint
ALTER TABLE `price_picker_offers` ADD `revision` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `price_picker_offers` ADD `saved_at` integer;--> statement-breakpoint
ALTER TABLE `price_picker_offers` ADD `order_ref` text;--> statement-breakpoint
ALTER TABLE `price_picker_offers` ADD `ordered_at` integer;--> statement-breakpoint
ALTER TABLE `price_picker_offers` ADD `order_mode` text;--> statement-breakpoint
CREATE INDEX `price_picker_offers_owner` ON `price_picker_offers` (`owner`,`saved_at`);--> statement-breakpoint
CREATE INDEX `price_picker_offers_saved_at` ON `price_picker_offers` (`saved_at`);--> statement-breakpoint
ALTER TABLE `price_picker_settings` ADD `fixed_campaign_from` text;--> statement-breakpoint
ALTER TABLE `price_picker_settings` ADD `fixed_campaign_until` text;
--> statement-breakpoint
-- Preserve later catalog imports and CMS changes. The old import omitted MP_profil.
UPDATE price_picker_locations
SET chain='Tempo', details=json_set(details,'$.profile','Tempo')
WHERE flow='butikstv' AND id='900905' AND chain='Willys'
  AND name LIKE '%Tempo%' AND coalesce(json_extract(details,'$.profile'),'Tempo')='Tempo';
--> statement-breakpoint
UPDATE price_picker_locations
SET details=json_set(details,'$.profile','Willys')
WHERE flow='butikstv' AND chain='Willys' AND name LIKE 'Willys %'
  AND json_extract(details,'$.profile') IS NULL;
--> statement-breakpoint
UPDATE price_picker_locations
SET details=json_set(details,'$.stillFormat','jpg, png')
WHERE flow='storbild' AND id='5246' AND name LIKE '%Rojan Food%'
  AND coalesce(json_extract(details,'$.stillFormat'),'')='';
