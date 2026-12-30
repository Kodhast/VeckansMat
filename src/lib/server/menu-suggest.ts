// Claude suggests a week's dinners and lunches, and new dishes for a day the household swaps.
// See docs/beslut/0014-veckoforslag.md.
import { answerText, nameKey, stripTags } from '../names';
import { askJson, type Ask } from './claude/claude';
import {
	MENU_PROMPT,
	menuContent,
	menuSchema,
	type MenuRequest,
	type Slot
} from './claude/menu-prompt';
import { getSettings, listPeople } from './db/household';
import {
	getMenuHistory,
	getWeek,
	neverSuggested,
	setWeekWish,
	setWeekRow,
	setWeekRows,
	type Choice,
	type RowInput,
	type Week
} from './db/menus';
import { offerOf } from '../offers';
import { daysAfter, hasLunch, notBefore, sameSlot, swedishToday, WEEK_DAYS } from '../weeks';
import { currentOffers } from './db/offers';
import { recipeKeys } from './db/recipes';

/** Why there is no suggestion: Claude failed, or the month's cap for Claude is spent. */
export class MenuSuggestError extends Error {
	constructor(readonly reason: 'failed' | 'limit') {
		super(`No suggestion: ${reason}`);
	}
}

/** How many weeks back Claude sees day by day. Older weeks count in how often a dish is eaten. */
const PAST_WEEKS = 8;
/** Reserves kept for each day, so a swap needs no new call until they are used up. */
const RESERVES = 2;
/** Dinners built on an offer in a week, as the prompt asks. */
const MAX_OFFER_DINNERS = 2;

/** A suggested day: the dish, why, and what to swap to. */
export type SuggestedRow = Slot & Choice & { alternatives: Choice[] };

/**
 * A dish as Claude named it, without the tags the prompt lists after each name, which Claude now
 * and then copies: "Linssoppa [matlåda]" (#293). A name that itself ends in brackets is kept when
 * the household has the dish only by that name.
 */
function withoutTags(dish: string, known: Set<string>): string {
	const name = dish.replace(/\s*\[[^[\]]*\]$/, '');
	return known.has(nameKey(dish)) && !known.has(nameKey(name)) ? dish : name;
}

/** Asks Claude, and keeps each day it answered right even when another is not. */
export async function suggestMenu(request: MenuRequest, ask: Ask): Promise<SuggestedRow[]> {
	const [material, plan] = menuContent(request);
	const answer = await askJson(
		ask,
		{
			max_tokens: 16000,
			system: MENU_PROMPT,
			output_config: {
				effort: 'medium',
				format: { type: 'json_schema', schema: menuSchema(!!request.offers?.length) }
			},
			messages: [
				{
					role: 'user',
					content: [
						// The same until a dish or a week changes, so a second call soon after is cheaper.
						{ type: 'text', text: material, cache_control: { type: 'ephemeral' } },
						{ type: 'text', text: plan }
					]
				}
			]
		},
		(reason) => new MenuSuggestError(reason),
		'menu',
		'rows'
	);
	const { rows } = answer;

	const known = new Set(
		[...request.dishes.map((dish) => dish.name), ...request.neverSuggest].map((name) =>
			nameKey(stripTags(name))
		)
	);
	// What was passed on, is never wanted again, or was eaten too recently is left out even when
	// Claude chooses it.
	const excluded = new Set([
		...(request.passedOn ?? []).map((name) => nameKey(withoutTags(name, known))),
		...request.neverSuggest.map(nameKey),
		// Named as Claude saw them.
		...request.dishes
			.filter((dish) => notBefore(dish, request))
			.map((dish) => nameKey(stripTags(dish.name)))
	]);
	const suggested: SuggestedRow[] = [];
	// Dinners built on an offer so far: two at most, as the prompt asks.
	let offerDinners = 0;
	for (const slot of request.slots) {
		const row = rows.find((r) => r && sameSlot(r, slot));
		if (!row) continue;
		// The dish first, then its alternatives, each named once and none left out above.
		const seen = new Set(excluded);
		const choices: Choice[] = [];
		for (const c of [row, ...(Array.isArray(row.alternatives) ? row.alternatives : [])]) {
			// A reason marks a line as Claude's, so it is never blank.
			// The offer Claude gave the number of, as it is kept with the dish. Only dinners have one.
			const offer = slot.meal === 'dinner' ? offerOf(request.offers?.[Number(c?.offer) - 1]) : null;
			const choice: Choice = {
				// Cut last, so that a long list of tags is left out whole.
				text: withoutTags(answerText(c?.dish, Infinity), known).slice(0, 100),
				reason: answerText(c?.reason, 60) || 'Förslag',
				...(offer && { offer })
			};
			const key = nameKey(choice.text);
			if (!key || seen.has(key)) continue;
			seen.add(key);
			choices.push(choice);
		}
		const [first, ...rest] = choices;
		if (first?.offer && ++offerDinners > MAX_OFFER_DINNERS) delete first.offer;
		if (first) suggested.push({ ...slot, ...first, alternatives: rest.slice(0, RESERVES) });
	}
	if (!suggested.length) throw new MenuSuggestError('failed');
	return suggested;
}

const DINNERS: Slot[] = WEEK_DAYS.map((weekday) => ({ weekday, meal: 'dinner' }));

/** Every day's dinner, lunch at the weekend, and lunch on a weekday that has one. */
function weekSlots(week: Week): Slot[] {
	const lunches = WEEK_DAYS.filter((d) =>
		hasLunch(
			d,
			week.rows.some((r) => r.weekday === d && r.meal === 'lunch')
		)
	).map((weekday): Slot => ({ weekday, meal: 'lunch' }));
	return [...DINNERS, ...lunches];
}

/**
 * The last day an offer must hold for Claude to see it. The household shops the week it plans, so
 * the offers that hold now count, and for a couple of days more, so there is time to shop.
 */
export const offersUntil = (today: string) => daysAfter(today, 2);

async function request(
	db: D1Database,
	week: Week,
	fill: Slot[],
	planned: Week['rows'],
	eaters = week.eaters,
	wish = week.wish ?? ''
): Promise<MenuRequest> {
	const today = swedishToday();
	const [people, settings, history] = await Promise.all([
		listPeople(db),
		getSettings(db),
		getMenuHistory(db, week.weekStart, PAST_WEEKS)
	]);
	const offers = await currentOffers(db, today, offersUntil(today), settings.memberPrices);
	return {
		weekStart: week.weekStart,
		...history,
		rules: settings.menuRules,
		eaters: people.filter((p) => eaters.includes(p.id)),
		wish,
		offers,
		planned: planned.map(({ weekday, meal, text }) => ({ weekday, meal, text })),
		slots: fill,
		newDishes: settings.newDishesPerWeek,
		repeatWeeks: settings.repeatWeeks,
		favouriteRepeatWeeks: settings.favouriteRepeatWeeks
	};
}

/**
 * Fills the week with Claude's suggestion for those who eat, replacing Claude's earlier one. What
 * was written by hand stays, unless the whole week is asked for, and what is checked off always
 * does. Nothing is written when Claude fails.
 */
export async function suggestWeek(
	db: D1Database,
	weekStart: string,
	wish: string,
	eaters: number[],
	ask: Ask,
	wholeWeek = false
): Promise<void> {
	const week = await getWeek(db, weekStart);
	const byHand = week.rows.filter((r) => r.reason === null);
	// A dish checked off as eaten stays even when the whole week is asked for (#212).
	const kept = week.rows.filter((r) => r.done || (!wholeWeek && r.reason === null));
	const fill = weekSlots(week).filter((slot) => !kept.some((r) => sameSlot(r, slot)));
	if (!fill.length) return;
	const rows = await suggestMenu(await request(db, week, fill, kept, eaters, wish), ask);
	await setWeekWish(db, weekStart, wish, eaters);
	// A day written by hand is replaced only when the whole week is asked for.
	const replaces = (slot: Slot) => byHand.find((r) => sameSlot(r, slot))?.text;
	await setWeekRows(
		db,
		weekStart,
		wholeWeek ? rows.map((row) => ({ ...row, replaces: replaces(row) })) : rows,
		eaters
	);
}

/** A swap: the day as it was, so it can be put back, and the dish it got. */
interface Swap {
	before: RowInput;
	text: string;
}

/**
 * Swaps the dish Claude chose for a day for the next alternative, or for new ones from Claude
 * when they are used up. Null when the day has no dish from Claude, or it is checked off.
 */
export async function swapRow(
	db: D1Database,
	weekStart: string,
	slot: Slot,
	ask: Ask
): Promise<Swap | null> {
	const week = await getWeek(db, weekStart);
	const row = week.rows.find((r) => sameSlot(r, slot));
	if (!row || row.reason === null || row.done) return null;
	const others = week.rows.filter((r) => !sameSlot(r, slot));
	const passedOn = [...row.passedOn, row.text];
	const [never, known] = await Promise.all([neverSuggested(db), recipeKeys(db)]);
	// What was written before #293 may still have its tags in the name.
	// An alternative passed on here, written on another day since, or voted never again, is passed over.
	const taken = new Set(
		[
			...passedOn.map((name) => withoutTags(name, known)),
			...others.map((r) => r.text),
			...never
		].map(nameKey)
	);
	let choices = row.alternatives
		.map((c) => ({ ...c, text: withoutTags(c.text, known) }))
		.filter((c) => c.text && !taken.has(nameKey(c.text)));
	if (!choices.length) {
		const fresh = await request(db, week, [slot], others);
		const [suggested] = await suggestMenu({ ...fresh, passedOn }, ask);
		choices = [suggested, ...suggested.alternatives];
	}
	const [chosen, ...rest] = choices;
	// Two dinners on an offer at most, as for the week: an alternative brings its offer only when
	// the other days leave room for it.
	const onOffer = others.filter((r) => r.meal === 'dinner' && r.offer).length;
	const next =
		slot.meal === 'dinner' && onOffer >= MAX_OFFER_DINNERS
			? { ...chosen, offer: undefined }
			: chosen;
	await setWeekRow(
		db,
		weekStart,
		{
			...slot,
			text: next.text,
			reason: next.reason,
			offer: next.offer,
			alternatives: rest,
			passedOn
		},
		week.eaters
	);
	const { weekday, meal, text, reason, offer, alternatives } = row;
	return {
		before: { weekday, meal, text, reason, offer, alternatives, passedOn: row.passedOn },
		text: next.text
	};
}
