CREATE TABLE `price_picker_locations` (
	`flow` text NOT NULL,
	`id` text NOT NULL,
	`sort_order` integer NOT NULL,
	`name` text NOT NULL,
	`chain` text NOT NULL,
	`sales_only` integer NOT NULL,
	`admin_only` integer NOT NULL,
	`details` text NOT NULL,
	PRIMARY KEY(`flow`, `id`)
);
--> statement-breakpoint
CREATE TABLE `price_picker_materials` (
	`id` text PRIMARY KEY NOT NULL,
	`flow` text NOT NULL,
	`sort_order` integer NOT NULL,
	`name` text NOT NULL,
	`price` real NOT NULL,
	`days` integer NOT NULL,
	`sales_only` integer NOT NULL,
	`admin_only` integer NOT NULL,
	`details` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `price_picker_player_occupancy` (
	`player_id` text PRIMARY KEY NOT NULL,
	`updated_at` text NOT NULL,
	`days` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `price_picker_prices` (
	`category` text NOT NULL,
	`rate_card` text NOT NULL,
	`tier` text NOT NULL,
	`rates` text NOT NULL,
	PRIMARY KEY(`category`, `rate_card`, `tier`)
);
--> statement-breakpoint
CREATE TABLE `price_picker_rules` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);

--> statement-breakpoint
-- Copy the two private snapshots in place. Older deployments still read them.
-- Keep workbook order for multi-screen packages and rounding.
INSERT INTO price_picker_locations (flow, id, sort_order, name, chain, sales_only, admin_only, details)
SELECT CASE channel.key WHEN 'butiksTv' THEN 'butikstv' ELSE 'storbild' END,
       item.value ->> 'id', item.key, item.value ->> 'name', item.value ->> 'chain',
       item.value ->> 'salesOnly', item.value ->> 'adminOnly',
       json_remove(item.value, '$.id', '$.name', '$.chain', '$.salesOnly', '$.adminOnly')
FROM price_picker_catalog AS c, json_each(c.data) AS channel, json_each(channel.value) AS item
WHERE c.id = 1 AND channel.key IN ('butiksTv', 'storbild');
--> statement-breakpoint
INSERT INTO price_picker_materials (id, flow, sort_order, name, price, days, sales_only, admin_only, details)
SELECT item.value ->> 'id', item.value ->> 'flow', item.key, item.value ->> 'name',
       item.value ->> 'price', item.value ->> 'days',
       item.value ->> 'salesOnly', item.value ->> 'adminOnly',
       json_remove(item.value, '$.id', '$.flow', '$.name', '$.price', '$.days', '$.salesOnly', '$.adminOnly')
FROM price_picker_catalog AS c, json_each(c.data, '$.materials') AS item
WHERE c.id = 1;
--> statement-breakpoint
-- One row per tier. Rates may be a scalar, a package array or a duration map.
INSERT INTO price_picker_prices (category, rate_card, tier, rates)
SELECT category.key, '', tier.key, tier.value
FROM price_picker_catalog AS c, json_each(c.data, '$.pricing') AS category,
     json_each(category.value) AS tier
WHERE c.id = 1 AND category.key IN ('standardPrices', 'willysRiks')
UNION ALL
SELECT category.key, card.key, tier.key, tier.value
FROM price_picker_catalog AS c, json_each(c.data, '$.pricing') AS category,
     json_each(category.value) AS card, json_each(card.value) AS tier
WHERE c.id = 1 AND category.key IN ('specialPrices', 'storbild');
--> statement-breakpoint
INSERT INTO price_picker_rules (key, value)
SELECT rule.key, c.data -> 'pricing' -> rule.key
FROM price_picker_catalog AS c, json_each(c.data, '$.pricing') AS rule
WHERE c.id = 1 AND rule.key NOT IN ('standardPrices', 'specialPrices', 'willysRiks', 'storbild');
--> statement-breakpoint
INSERT INTO price_picker_player_occupancy (player_id, updated_at, days)
SELECT player.key, o.data ->> 'updatedAt', player.value
FROM price_picker_occupancy AS o, json_each(o.data, '$.players') AS player
WHERE o.id = 1;
