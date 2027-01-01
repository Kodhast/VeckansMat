import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { expect, test } from 'vitest';

// The migration rebuilds two tables that hold the household's list, so it is run here on a database
// as it was before, with items and lines in it. node:sqlite, since test/d1.ts has every migration.
const MIGRATION = '0023_shopping_item_ids.sql';
const read = (file: string) => readFileSync(`migrations/${file}`, 'utf8');

test('migration 0023 keeps every item, line and id, and gives no id out again', () => {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON');
	for (const file of readdirSync('migrations').sort())
		if (file.endsWith('.sql') && file < MIGRATION) db.exec(read(file));
	db.exec(`
		INSERT INTO recipe (id, name, name_key) VALUES (1, 'Linsgryta', 'linsgryta'), (2, 'Tacos', 'tacos');
		INSERT INTO menu (id, week_start, source) VALUES (1, '2030-01-07', 'app');
		INSERT INTO shopping_item (id, menu_id, position, text, amount, section, dishes, origin, checked,
		  amount_edited, amount_before, amount_suggested, amount_change, text_before)
		VALUES (3, 1, 0, 'Gul lök', '3 st', 'Frukt och grönt', 'Tacos', 'claude', 1, 1, '2 st', '4 st', 'added', 'Lök'),
		  (7, 1, 1, 'Kaffe', NULL, NULL, NULL, 'hand', 0, 0, NULL, NULL, NULL, NULL),
		  (8, 1, 1, '400 g torsk', NULL, 'Tacos', NULL, 'recipe', 0, 0, NULL, NULL, NULL, NULL);
		-- The second dish first, which is the order its item shows them in.
		INSERT INTO shopping_item_source (item_id, recipe_id, position) VALUES (3, 2, 1), (3, 1, 0), (8, 2, 0);`);
	const rows = () => ({
		items: db.prepare('SELECT * FROM shopping_item ORDER BY id').all(),
		lines: db.prepare('SELECT rowid, * FROM shopping_item_source ORDER BY rowid').all(),
		indexes: db
			.prepare("SELECT name, sql FROM sqlite_schema WHERE type = 'index' AND sql IS NOT NULL")
			.all()
			.map((index) => index.name)
			.sort()
	});
	const before = rows();
	expect(before.items).toHaveLength(3);
	expect(before.lines).toHaveLength(3);

	db.exec(read(MIGRATION));
	expect(rows()).toEqual(before);
	expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);

	// The lines still go with their item, and the highest id is not used again.
	db.exec('DELETE FROM shopping_item WHERE id = 8');
	expect(rows().lines).toEqual(before.lines.slice(0, 2));
	db.exec(
		"INSERT INTO shopping_item (menu_id, position, text, origin) VALUES (1, 2, 'Te', 'hand')"
	);
	expect(rows().items.map((item) => item.id)).toEqual([3, 7, 9]);
	db.close();
});
