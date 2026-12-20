CREATE INDEX `price_picker_offers_expires_at` ON `price_picker_offers` (`expires_at`);--> statement-breakpoint
CREATE INDEX `price_picker_requests_created_at` ON `price_picker_requests` (`created_at`);--> statement-breakpoint
CREATE INDEX `price_picker_history_staff_location_id` ON `price_picker_sign_history` (`staff_key`,`location`,`id`);