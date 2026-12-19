ALTER TABLE `settings` ADD `title` text DEFAULT 'E-post' NOT NULL;
--> statement-breakpoint
-- Password resets need a sender even when an editor clicks Delete.
CREATE TRIGGER settings_keep_sender BEFORE DELETE ON settings
BEGIN
  SELECT RAISE(ABORT, 'Edit the password email sender instead of deleting it');
END;
