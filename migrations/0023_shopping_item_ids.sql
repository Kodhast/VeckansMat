-- An item's id is never given out again (#306). Without AUTOINCREMENT SQLite reuses the highest ids
-- once their rows are gone, so when the list was made again on one phone, another phone that still
-- showed the old list ticked off or removed a different item.
-- SQLite cannot add AUTOINCREMENT to a table, so the table is rebuilt. Its lines are deleted with an
-- item (ON DELETE CASCADE), and DROP TABLE counts as deleting every row, so they are copied and
-- their old table dropped before the items'. Renaming a table also renames it in what refers to it.
CREATE TABLE shopping_item_new (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	menu_id INTEGER NOT NULL REFERENCES menu (id) ON DELETE CASCADE,
	-- Not unique: two phones adding at once may get the same, and the id breaks the tie.
	position INTEGER NOT NULL,
	text TEXT NOT NULL CHECK (trim(text) <> ''),
	amount TEXT,
	section TEXT,
	-- No longer written, see 0009.
	dishes TEXT,
	origin TEXT NOT NULL CHECK (origin IN ('recipe', 'claude', 'hand')),
	checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
	amount_edited INTEGER NOT NULL DEFAULT 0 CHECK (amount_edited IN (0, 1)),
	amount_before TEXT,
	amount_suggested TEXT,
	amount_change TEXT CHECK (amount_change IN ('added', 'removed', 'changed')),
	text_before TEXT
);
INSERT INTO shopping_item_new
	(id, menu_id, position, text, amount, section, dishes, origin, checked, amount_edited,
	 amount_before, amount_suggested, amount_change, text_before)
SELECT id, menu_id, position, text, amount, section, dishes, origin, checked, amount_edited,
	amount_before, amount_suggested, amount_change, text_before
FROM shopping_item;

CREATE TABLE shopping_item_source_new (
	item_id INTEGER NOT NULL REFERENCES shopping_item_new (id) ON DELETE CASCADE,
	recipe_id INTEGER NOT NULL REFERENCES recipe (id) ON DELETE CASCADE,
	-- Not tied to recipe_ingredient, whose lines are written anew each time a dish is saved.
	position INTEGER NOT NULL,
	PRIMARY KEY (item_id, recipe_id, position)
);
-- The rowid too: an item's dishes are shown in its order.
INSERT INTO shopping_item_source_new (rowid, item_id, recipe_id, position)
SELECT rowid, item_id, recipe_id, position FROM shopping_item_source;

DROP TABLE shopping_item_source;
DROP TABLE shopping_item;
ALTER TABLE shopping_item_new RENAME TO shopping_item;
ALTER TABLE shopping_item_source_new RENAME TO shopping_item_source;
CREATE INDEX shopping_item_menu ON shopping_item (menu_id, position);
CREATE INDEX shopping_item_source_line ON shopping_item_source (recipe_id, position);
