// Finds the shopping list's items at Coop, a step at a time: Claude says which departments to look
// in, their pages are read, and Claude chooses a product for each item. Every step is saved, so
// one that is cut off goes on where it was. See docs/beslut/0032-varor-hos-coop.md.
import { itemKey, type ChooseStep, type CoopProduct } from '../../coop';
import { answerText } from '../../names';
import { askJson, type Ask } from '../claude/claude';
import {
	DEPARTMENT_PROMPT,
	DEPARTMENT_SCHEMA,
	departmentContent,
	PRODUCT_PROMPT,
	PRODUCT_SCHEMA,
	productContent,
	type Shelf,
	type Wanted
} from '../claude/coop-prompt';
import {
	departmentTimes,
	forgetOtherStore,
	getCoopStore,
	getDelivery,
	isThisWeek,
	productsOf,
	RETRY_AFTER,
	saveChoices,
	saveCoopStore,
	savedChoices,
	saveDepartment,
	saveDepartments,
	saveLooked,
	type NewChoice,
	type SavedChoice,
	type SavedStore
} from '../db/coop';
import { CoopError, NO_ANSWER, StoreLostError, type CoopShop, type Department } from './pages';

const DAY = 86_400_000;
/** How many times in a row a department may fail before an item is no longer kept waiting for it. */
const GIVE_UP_AFTER = 2;
/** How long the store and its cookies are used before Coop is asked again. */
const STORE_FOR = 30 * DAY;
/** Departments read in one step: some ten seconds, so that the view can say how it goes. */
const READ_AT_ONCE = 8;
/** Items in one call to Claude, and calls in one step. */
const PICK_AT_ONCE = 12;
const CALLS_AT_ONCE = 3;
const MAX_DEPARTMENTS = 3;
const NO_POSTCODE = 'Skriv in ert postnummer under Textlistan först.';

/** Why Claude chose nothing: it failed, or the month's cap is spent. */
export class CoopChoiceError extends Error {
	constructor(readonly reason: 'failed' | 'limit') {
		super(`No products: ${reason}`);
	}
}

const isOlder = (at: string, age: number, now: Date) => now.getTime() - Date.parse(at) > age;

/** The items by their key, each once. */
export function wantedItems(items: Wanted[]): Map<string, Wanted> {
	const wanted = new Map<string, Wanted>();
	for (const { text, amount } of items) {
		const key = itemKey(text);
		if (!wanted.has(key)) wanted.set(key, { text, amount });
	}
	return wanted;
}

type Times = { readAt: string | null; triedAt: string; failed: number } | undefined;

const isFresh = (time: Times, now: Date) => !!time?.readAt && isThisWeek(time.readAt, now);

const isGivenUp = (time: Times) => !!time && time.failed >= GIVE_UP_AFTER;

/** Whether a department's page is to be read: its prices are old, or it never was and may be now. */
function isDue(time: Times, now: Date): boolean {
	if (!time) return true;
	return (
		!isFresh(time, now) && (time.triedAt === time.readAt || isOlder(time.triedAt, RETRY_AFTER, now))
	);
}

/**
 * Reads and saves the departments, and says how many were tried and how many could be read. Null
 * when the store had to be found again instead, and they are to be asked for anew.
 */
async function readFrom(
	db: D1Database,
	shop: CoopShop,
	store: SavedStore,
	paths: string[],
	now: Date
): Promise<{ read: number; tried: number } | null> {
	let read = 0;
	let tried = 0;
	const findAgain = async () => {
		const found = await shop.findStore(store.postcode);
		// Another postcode may have been written in meanwhile.
		if ((await getDelivery(db))?.postcode === store.postcode)
			await saveCoopStore(db, store.postcode, found, now);
		return null;
	};
	if (isOlder(store.foundAt, STORE_FOR, now)) return findAgain();
	try {
		await shop.readDepartments(store, paths, async (path, products) => {
			tried++;
			if (products) read++;
			await saveDepartment(db, path, products, now);
		});
	} catch (e) {
		if (!(e instanceof StoreLostError)) throw e;
		if (isOlder(store.foundAt, RETRY_AFTER, now)) return await findAgain();
		// The store was just found, so it is the department that does not answer. Finding the store
		// again and again would spend the day's browser time.
		await saveDepartment(db, e.path, null, now);
		tried++;
	} finally {
		// Also when the reading stopped, as what was read until then is saved.
		await forgetOtherStore(db, store.id);
	}
	return { read, tried };
}

/**
 * Reads the departments at Coop where what is searched for most likely is, unless they are read
 * already. False when one of them could not be read, so that nothing found does not mean that Coop
 * has none. Throws when there is no store, and as chooseStep() does.
 */
export async function lookAtCoop(
	db: D1Database,
	shop: CoopShop,
	ask: Ask,
	text: string,
	now = new Date()
): Promise<boolean> {
	const store = await getCoopStore(db);
	if (!store) throw new CoopError(NO_POSTCODE);
	const places = await askDepartments(store.departments, [{ text, amount: null }], ask);
	const paths = places.get(0);
	if (!paths) throw new CoopChoiceError('failed');
	// Those the store has, which may be another one once it was found again.
	const look = async () => {
		const current = await getCoopStore(db);
		const known = new Set(current?.departments.map((d) => d.path));
		const times = await departmentTimes(db);
		return { current, times, there: paths.filter((path) => known.has(path)) };
	};
	// Once for every department, as one that stops the reading leaves the others for the next round,
	// and once to find the store again.
	for (let round = 0; round <= MAX_DEPARTMENTS; round++) {
		const { current, times, there } = await look();
		const due = there.filter((path) => isDue(times.get(path), now));
		if (!current || !due.length) break;
		await readFrom(db, shop, current, due, now);
	}
	const { times, there } = await look();
	return there.every((path) => isFresh(times.get(path), now));
}

/**
 * Takes the next step towards a product for every item, and says which it was. Throws a CoopError
 * when Coop could not be read, and a CoopChoiceError when Claude could not choose.
 */
export async function chooseStep(
	db: D1Database,
	shop: CoopShop,
	ask: Ask,
	weekStart: string,
	items: Wanted[],
	now = new Date()
): Promise<ChooseStep> {
	const wanted = wantedItems(items);
	const store = await getCoopStore(db);
	if (!store) throw new CoopError(NO_POSTCODE);
	const saved = new Map((await savedChoices(db, [...wanted.keys()])).map((c) => [c.item, c]));

	// What Claude did not find for another week's list may be there now.
	const known = new Set(store.departments.map((d) => d.path));
	const isPlaced = (choice?: SavedChoice) =>
		choice &&
		(choice.chosenAt ||
			!choice.departments.length ||
			choice.departments.some((d) => known.has(d))) &&
		(!choice.chosenAt ||
			choice.product ||
			choice.origin === 'hand' ||
			choice.weekStart === weekStart);
	const unplaced = [...wanted].filter(([key]) => !isPlaced(saved.get(key)));
	if (unplaced.length) {
		const rows = unplaced.map(([, row]) => row);
		const places = await askDepartments(store.departments, rows, ask);
		// Items left out of the answer are asked about again in the next step, but what is left out
		// also then must not keep the others from being chosen.
		if (!places.size) {
			if (unplaced.length === wanted.size) throw new CoopChoiceError('failed');
			unplaced.forEach((_, i) => places.set(i, []));
		}
		await saveDepartments(
			db,
			[...places].map(([i, departments]) => ({ item: unplaced[i][0], departments }))
		);
		return { step: 'departments', left: new Set([...places.values()].flat()).size };
	}

	const times = await departmentTimes(db);
	const isStale = (path: string) => known.has(path) && isDue(times.get(path), now);
	const all = [...saved.values()];
	const waiting = all.filter((c) => !c.chosenAt);
	// What is not chosen yet goes before new prices for what is.
	const needed = [
		...waiting.flatMap((c) => c.departments),
		...all.flatMap((c) => (c.chosenAt && c.department) || [])
	];
	const stale = [...new Set(needed)].filter(isStale);
	const readAt = (path: string) => times.get(path)?.readAt;
	// An item is chosen for once its departments have been tried and one was read, or it has none.
	// What Claude has looked through without finding it is not looked through again.
	const unchosen = waiting.filter(
		(c) =>
			!c.departments.length || c.departments.some((d) => readAt(d) && c.looked[d] !== readAt(d))
	);
	const isRead = (path: string) => isFresh(times.get(path), now);
	/**
	 * Whether the item is in none of its departments when Claude has not found it: they are read this
	 * week, given up or gone. One of them must be read, as Coop may not have answered at all.
	 */
	const isLookedFor = (c: SavedChoice) =>
		!c.departments.length ||
		(c.departments.some(isRead) &&
			c.departments.every((d) => isRead(d) || !known.has(d) || isGivenUp(times.get(d))));
	const isWaited = waiting.some((c) => c.departments.some(isStale));
	if (stale.length && (isWaited || !unchosen.length)) {
		const paths = stale.slice(0, READ_AT_ONCE);
		const done = await readFrom(db, shop, store, paths, now);
		if (done && !done.read) {
			// Given up, an item that waited only for them can be said not to be found.
			const after = await departmentTimes(db);
			const goesOn =
				paths.every((path) => isGivenUp(after.get(path))) &&
				waiting.some(
					(c) => c.departments.some(isRead) && c.departments.some((d) => paths.includes(d))
				);
			if (!goesOn) throw new CoopError(NO_ANSWER);
		}
		return { step: 'read', left: stale.length - (done?.tried ?? 0) };
	}

	if (unchosen.length) {
		// Items from the same departments are asked about together, so fewer products are sent twice.
		const sorted = unchosen
			.toSorted((a, b) => (a.departments[0] ?? '').localeCompare(b.departments[0] ?? ''))
			.slice(0, PICK_AT_ONCE * CALLS_AT_ONCE);
		const batches = Array.from({ length: Math.ceil(sorted.length / PICK_AT_ONCE) }, (_, i) =>
			sorted.slice(i * PICK_AT_ONCE, (i + 1) * PICK_AT_ONCE)
		);
		const names = new Map(store.departments.map((d) => [d.path, d.name]));
		const answers = await Promise.allSettled(
			batches.map(async (batch) => {
				const paths = [...new Set(batch.flatMap((c) => c.departments))];
				const products = await productsOf(db, paths);
				const shelves = paths.flatMap((path) => {
					const found = products.get(path);
					return found ? [{ path, department: names.get(path) ?? path, products: found }] : [];
				});
				const rows = batch.map((c) => wanted.get(c.item)!);
				const picked = await askProducts(shelves, rows, ask);
				// Items left out of the answer are asked about again in the next step.
				const choices: NewChoice[] = [];
				const looked: { item: string; looked: Record<string, string> }[] = [];
				for (const [i, pick] of picked) {
					const { item, departments } = batch[i];
					if (!pick && !isLookedFor(batch[i])) {
						const read = departments.flatMap((d) => [[d, readAt(d)]]).filter(([, at]) => at);
						looked.push({ item, looked: Object.fromEntries(read) });
						continue;
					}
					choices.push({
						item,
						ean: pick?.product.ean ?? null,
						department: pick ? shelves[pick.shelf].path : null,
						reason: pick?.reason ?? ''
					});
				}
				if (!picked.size) throw new CoopChoiceError('failed');
				await saveChoices(db, weekStart, choices, now);
				await saveLooked(db, looked);
			})
		);
		// What the other calls answered is saved, though one failed.
		const failed = answers.find((a) => a.status === 'rejected');
		if (failed) throw failed.reason;
		return { step: 'pick', left: 0 };
	}

	// Claude has looked through what there is for all of these.
	const notFound = waiting.filter(isLookedFor);
	if (notFound.length) {
		const none = notFound.map(({ item }) => ({ item, ean: null, department: null, reason: '' }));
		await saveChoices(db, weekStart, none, now);
		return { step: 'pick', left: 0 };
	}

	if (waiting.length)
		throw new CoopError('Några av Coops avdelningar gick inte att läsa. Försök igen om en stund.');
	return { step: 'done', left: 0 };
}

/** Asks Claude where to look for each row: the departments' paths by the row's place in `rows`. */
export async function askDepartments(
	departments: Department[],
	rows: Wanted[],
	ask: Ask
): Promise<Map<number, string[]>> {
	const names = departments.map((d) => d.name);
	const parsed = await askJson(
		ask,
		{
			max_tokens: 8000,
			system: DEPARTMENT_PROMPT,
			output_config: { effort: 'low', format: { type: 'json_schema', schema: DEPARTMENT_SCHEMA } },
			messages: [
				{ role: 'user', content: [{ type: 'text', text: departmentContent(names, rows) }] }
			]
		},
		(reason) => new CoopChoiceError(reason),
		'departments at Coop',
		'rows'
	);
	const places = new Map<number, string[]>();
	for (const answer of parsed.rows) {
		const i = Number(answer?.row) - 1;
		if (!rows[i] || !Array.isArray(answer.departments)) continue;
		const paths = answer.departments.flatMap(
			(n: unknown) => departments[Number(n) - 1]?.path ?? []
		);
		places.set(i, [...new Set<string>(paths)].slice(0, MAX_DEPARTMENTS));
	}
	return places;
}

/** A product chosen for a row, the shelf it is on, and why to look at it, or empty. */
interface Pick {
	product: CoopProduct;
	shelf: number;
	reason: string;
}

/**
 * Asks Claude for the product each row means, by the row's place in `rows`: null when it found
 * none, and nothing for a row it left out of its answer. The app's own rules may make a choice
 * less sure, never more.
 */
export async function askProducts(
	shelves: Shelf[],
	rows: Wanted[],
	ask: Ask
): Promise<Map<number, Pick | null>> {
	const products = shelves.flatMap((s, shelf) => s.products.map((product) => ({ product, shelf })));
	if (!products.length) return new Map(rows.map((_, i) => [i, null]));
	const parsed = await askJson(
		ask,
		{
			max_tokens: 8000,
			system: PRODUCT_PROMPT,
			output_config: { effort: 'medium', format: { type: 'json_schema', schema: PRODUCT_SCHEMA } },
			messages: [{ role: 'user', content: [{ type: 'text', text: productContent(shelves, rows) }] }]
		},
		(reason) => new CoopChoiceError(reason),
		'products at Coop',
		'rows'
	);
	const picks = new Map<number, Pick | null>();
	for (const answer of parsed.rows) {
		const i = Number(answer?.row) - 1;
		if (!rows[i] || picks.has(i)) continue;
		const found = products[Number(answer.product) - 1];
		if (!found) {
			picks.set(i, null);
			continue;
		}
		const claudes = answer.sure === true ? '' : answerText(answer.reason, 60) || 'Claude är osäker';
		picks.set(i, { ...found, reason: claudes || doubt(rows[i], found.product) });
	}
	return picks;
}

/** The start of a longer word, which is the same in most of its forms: "tomater" and "tomat". */
const stem = (word: string) => (word.length > 5 ? word.slice(0, 4) : word);

/** What about a choice Claude is sure of the household should still look at, or empty. */
export function doubt(row: Wanted, product: CoopProduct): string {
	const said = itemKey(`${row.text} ${row.amount ?? ''}`);
	const found = itemKey(`${product.name} ${product.brand} ${product.size}`);
	// A pot is a living herb, and the shop has the same herb dried and cut.
	if (/\bkruk/.test(said) && !/kruk/.test(found)) return 'Kanske inte i kruka';
	const words = itemKey(row.text).match(/\p{L}{3,}/gu) ?? [];
	// "Mjölk" is in "Mellanmjölk". A name with nothing of what was written may be something else.
	if (words.length && !words.some((word) => found.includes(stem(word))))
		return 'Heter något annat hos Coop';
	return '';
}
