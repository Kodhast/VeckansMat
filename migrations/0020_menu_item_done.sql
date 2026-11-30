-- A day's dish checked off as cooked and eaten (#212). Writing the day anew clears it.
ALTER TABLE menu_item ADD COLUMN done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1));
