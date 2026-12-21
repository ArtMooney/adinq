-- The CMS submits the entire staff record even when only the name or phone changes.
DROP TRIGGER IF EXISTS price_picker_staff_changed;
--> statement-breakpoint
CREATE TRIGGER price_picker_staff_changed AFTER UPDATE OF email, role ON price_picker_staff
WHEN OLD.email IS NOT NEW.email OR OLD.role IS NOT NEW.role
BEGIN
  DELETE FROM price_picker_sessions WHERE email = OLD.email;
END;
