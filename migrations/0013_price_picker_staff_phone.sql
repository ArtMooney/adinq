ALTER TABLE `price_picker_staff` ADD `phone` text;
--> statement-breakpoint
-- Preserve the previous employee lookup only for unambiguous matches.
UPDATE price_picker_staff
SET phone = (
  SELECT NULLIF(trim(m.phone), '')
  FROM medarbetare AS m
  WHERE lower(m.email) = lower(price_picker_staff.email)
  GROUP BY lower(m.email)
  HAVING count(*) = 1
);
