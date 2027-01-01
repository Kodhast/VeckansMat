-- The text of the recipe line an item covers, as it was when the list was made (#307). Lines are
-- known again by their text and not by their place, so a line added above one in the basket is not
-- taken for it. See docs/beslut/0035-raden-kanns-igen-pa-sin-text.md.
-- NULL for lines saved before this, which are still known by their place.
ALTER TABLE shopping_item_source ADD COLUMN raw TEXT;
-- How many lines with the same text come before it in the dish, so that two "1 dl grädde" are two.
ALTER TABLE shopping_item_source ADD COLUMN repeat INTEGER NOT NULL DEFAULT 0;
