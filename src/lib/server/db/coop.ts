// The household's store at Coop, the departments read there and the products chosen for the
// shopping list's items (#266). See docs/beslut/0032-varor-hos-coop.md.
import type { CoopChoice, CoopDelivery, CoopProduct } from '../../coop';
import type { CoopStore } from '../coop/pages';

/** How long a department's prices are used before its page is read again. */
export const PRICES_FOR = 7 * 86_400_000;

/** The store, with the postcode it delivers to and when Coop was asked for it. */
export type SavedStore = CoopStore & { postcode: string; foundAt: string };

export async function getCoopStore(db: D1Database): Promise<SavedStore | null> {
	const row = await db
		.prepare(
			`SELECT postcode, store_id AS id, store_name AS name, session, departments, found_at AS foundAt
			 FROM coop_store`
		)
		.first<Record<'postcode' | 'id' | 'name' | 'session' | 'departments' | 'foundAt', string>>();
	if (!row) return null;
	const { session, departments, ...store } = row;
	return { ...store, cookies: JSON.parse(session), departments: JSON.parse(departments) };
}

/** The store's name and postcode, for Inställningar. */
export function getDelivery(db: D1Database) {
	return db
		.prepare('SELECT postcode, store_name AS storeName FROM coop_store')
		.first<CoopDelivery>();
}

const departmentsOfOther = (db: D1Database, storeId: string) =>
	db
		.prepare(
			'DELETE FROM coop_department WHERE NOT EXISTS (SELECT 1 FROM coop_store WHERE store_id = ?)'
		)
		.bind(storeId);

/** Lets go of what was read in the store when the household has got another meanwhile. */
export const forgetOtherStore = (db: D1Database, storeId: string) =>
	departmentsOfOther(db, storeId).run();

/**
 * Saves the store. Another store than before has other products, so what was read is let go, and a
 * product from a department that is gone can no longer be seen.
 */
export async function saveCoopStore(
	db: D1Database,
	postcode: string,
	store: CoopStore,
	now: Date
): Promise<void> {
	await db.batch([
		departmentsOfOther(db, store.id),
		db
			.prepare(
				`INSERT OR REPLACE INTO coop_store
				   (id, postcode, store_id, store_name, session, departments, found_at)
				 VALUES (1, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				postcode,
				store.id,
				store.name,
				JSON.stringify(store.cookies),
				JSON.stringify(store.departments),
				now.toISOString()
			),
		db
			.prepare(
				`UPDATE coop_choice SET missing = 1
				 WHERE ean IS NOT NULL AND department NOT IN (SELECT value ->> 'path' FROM json_each(?))`
			)
			.bind(JSON.stringify(store.departments))
	]);
}

/** When each department was last read and tried. */
export async function departmentTimes(db: D1Database) {
	const { results } = await db
		.prepare('SELECT path, read_at AS readAt, tried_at AS triedAt FROM coop_department')
		.all<{ path: string; readAt: string | null; triedAt: string }>();
	return new Map(results.map((row) => [row.path, row]));
}

/**
 * Saves what a department's page showed, or only that it was tried when `products` is null. The
 * choices from the department get the prices of now, and one no longer there says so.
 */
export async function saveDepartment(
	db: D1Database,
	path: string,
	products: CoopProduct[] | null,
	now: Date
): Promise<void> {
	const at = now.toISOString();
	const tried = db
		.prepare(
			`INSERT INTO coop_department (path, read_at, tried_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT (path) DO UPDATE SET read_at = coalesce(?2, read_at), tried_at = ?3`
		)
		.bind(path, products && at, at);
	if (!products) {
		await tried.run();
		return;
	}
	await db.batch([
		tried,
		db.prepare('DELETE FROM coop_product WHERE department = ?').bind(path),
		db
			.prepare(
				`INSERT OR IGNORE INTO coop_product (department, ean, position, name, brand, size, price, image)
				 SELECT ?1, p.value ->> 'ean', p.key, p.value ->> 'name', p.value ->> 'brand',
				   p.value ->> 'size', p.value ->> 'price', p.value ->> 'image'
				 FROM json_each(?2) p`
			)
			.bind(path, JSON.stringify(products)),
		db
			.prepare(
				`UPDATE coop_choice SET name = coalesce(p.name, c.name), brand = coalesce(p.brand, c.brand),
				   size = coalesce(p.size, c.size), price = coalesce(p.price, c.price),
				   image = coalesce(p.image, c.image), missing = p.ean IS NULL
				 FROM coop_choice c LEFT JOIN coop_product p ON p.department = c.department AND p.ean = c.ean
				 WHERE c.department = ? AND coop_choice.item = c.item`
			)
			.bind(path)
	]);
}

const PRODUCT = 'ean, name, brand, size, price, image';

/** The departments' products, in the order Coop shows them, by department. */
export async function productsOf(
	db: D1Database,
	paths: string[]
): Promise<Map<string, CoopProduct[]>> {
	const { results } = await db
		.prepare(
			`SELECT department, ${PRODUCT} FROM coop_product
			 WHERE department IN (SELECT value FROM json_each(?)) ORDER BY department, position`
		)
		.bind(JSON.stringify(paths))
		.all<CoopProduct & { department: string }>();
	const shelves = new Map<string, CoopProduct[]>();
	for (const { department, ...product } of results) {
		const shelf = shelves.get(department) ?? [];
		if (!shelf.length) shelves.set(department, shelf);
		shelf.push(product);
	}
	return shelves;
}

/**
 * Products to choose among for an item: those of its departments when nothing is searched for,
 * otherwise those in any department read whose name or brand has every word.
 */
export async function findProducts(
	db: D1Database,
	item: string,
	words: string[],
	limit: number
): Promise<CoopProduct[]> {
	const { results } = await db
		.prepare(
			// A product in several departments is listed once. SQLite's lower() leaves å, ä and ö, so
			// the app's own spelling of capitals is matched beside it.
			`SELECT ${PRODUCT} FROM coop_product p
			 WHERE CASE WHEN json_array_length(?2) = 0
			   THEN department IN (SELECT d.value FROM coop_choice c, json_each(c.departments) d WHERE c.item = ?1)
			   ELSE NOT EXISTS (SELECT 1 FROM json_each(?2) w WHERE instr(
			     replace(replace(replace(lower(p.name || ' ' || p.brand), 'Å', 'å'), 'Ä', 'ä'), 'Ö', 'ö'),
			     w.value) = 0) END
			 GROUP BY ean ORDER BY min(position), name LIMIT ?3`
		)
		.bind(item, JSON.stringify(words), limit)
		.all<CoopProduct>();
	return results;
}

/** What is saved about an item: where to look, and the choice once it is made. */
export interface SavedChoice {
	item: string;
	departments: string[];
	chosenAt: string | null;
	weekStart: string | null;
	origin: 'claude' | 'hand';
	reason: string;
	/** Where the product was found. */
	department: string | null;
	missing: boolean;
	product: CoopProduct | null;
}

/** What is saved about the items, for those there is something for; null is every item. */
export async function savedChoices(db: D1Database, items: string[] | null): Promise<SavedChoice[]> {
	const { results } = await db
		.prepare(
			`SELECT item, departments, chosen_at AS chosenAt, week_start AS weekStart, origin, reason,
			   department, missing, ${PRODUCT}
			 FROM coop_choice WHERE ?1 IS NULL OR item IN (SELECT value FROM json_each(?1))`
		)
		.bind(items && JSON.stringify(items))
		.all<
			Omit<SavedChoice, 'departments' | 'missing' | 'product'> &
				Omit<CoopProduct, 'ean'> & { ean: string | null; departments: string; missing: number }
		>();
	return results.map(({ ean, name, brand, size, price, image, ...row }) => ({
		...row,
		departments: JSON.parse(row.departments),
		missing: Boolean(row.missing),
		product: ean ? { ean, name, brand, size, price, image } : null
	}));
}

/** The choices made for the items, or for every item ever chosen for, as the week's list shows them. */
export async function getCoopChoices(
	db: D1Database,
	items: string[] | null,
	weekStart: string,
	now = new Date()
): Promise<CoopChoice[]> {
	const [saved, times] = await Promise.all([savedChoices(db, items), departmentTimes(db)]);
	const isRead = (path: string | null) => {
		const at = times.get(path ?? '')?.readAt;
		return !!at && now.getTime() - Date.parse(at) <= PRICES_FOR;
	};
	return saved
		.filter((c) => c.chosenAt)
		.map((c) => ({
			item: c.item,
			product: c.product,
			reason: c.missing ? 'Syns inte längre på Coops sida' : c.reason,
			byHand: c.origin === 'hand',
			isNew: c.weekStart === weekStart,
			isOld: !!c.product && !c.missing && !isRead(c.department)
		}));
}

/** Saves where to look for the items. A choice made before is let go, unless it is by hand. */
export async function saveDepartments(
	db: D1Database,
	items: { item: string; departments: string[] }[]
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO coop_choice (item, departments)
			 SELECT value ->> 'item', value -> 'departments' FROM json_each(?) WHERE true
			 ON CONFLICT (item) DO UPDATE SET departments = excluded.departments, chosen_at = NULL,
			   reason = '', ean = NULL, department = NULL, missing = 0
			 WHERE origin = 'claude'`
		)
		.bind(JSON.stringify(items))
		.run();
}

/** A product for an item as Claude chose it; no ean when there is none. */
export interface NewChoice {
	item: string;
	ean: string | null;
	department: string | null;
	reason: string;
}

/** Saves what Claude chose. What the household chose meanwhile is kept. */
export async function saveChoices(
	db: D1Database,
	weekStart: string,
	choices: NewChoice[],
	now: Date
): Promise<void> {
	await db
		.prepare(
			`UPDATE coop_choice SET chosen_at = ?2, week_start = ?3, missing = 0, reason = c.value ->> 'reason',
			   ean = p.ean, department = p.department, name = coalesce(p.name, ''),
			   brand = coalesce(p.brand, ''), size = coalesce(p.size, ''), price = coalesce(p.price, ''),
			   image = p.image
			 FROM json_each(?1) c LEFT JOIN coop_product p
			   ON p.department = c.value ->> 'department' AND p.ean = c.value ->> 'ean'
			 WHERE coop_choice.item = c.value ->> 'item' AND coop_choice.chosen_at IS NULL`
		)
		.bind(JSON.stringify(choices), now.toISOString(), weekStart)
		.run();
}

/**
 * Saves the product the household chose for the item, or that it wants none. Answers false when
 * the product is not among those read.
 */
export async function chooseByHand(
	db: D1Database,
	weekStart: string,
	item: string,
	ean: string | null,
	now: Date
): Promise<boolean> {
	const { meta } = await db
		.prepare(
			`INSERT INTO coop_choice
			   (item, chosen_at, week_start, origin, ean, department, name, brand, size, price, image)
			 SELECT ?1, ?2, ?3, 'hand', p.ean, p.department, coalesce(p.name, ''), coalesce(p.brand, ''),
			   coalesce(p.size, ''), coalesce(p.price, ''), p.image
			 FROM (SELECT 1) LEFT JOIN (SELECT * FROM coop_product WHERE ean = ?4 LIMIT 1) p
			 WHERE ?4 IS NULL OR p.ean IS NOT NULL
			 ON CONFLICT (item) DO UPDATE SET chosen_at = excluded.chosen_at, origin = 'hand', reason = '',
			   week_start = excluded.week_start, ean = excluded.ean, department = excluded.department,
			   name = excluded.name, brand = excluded.brand, size = excluded.size, price = excluded.price,
			   image = excluded.image, missing = 0`
		)
		.bind(item, now.toISOString(), weekStart, ean)
		.run();
	return meta.changes > 0;
}
