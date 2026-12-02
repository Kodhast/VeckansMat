// How weeks are written in the app. A week is given by its Monday, YYYY-MM-DD.
import { MEAL_LABELS, timesText } from './recipes';
import { listText, plural } from './names';
import type { Meal } from './server/db/menus';

const MONTHS = [
	'januari',
	'februari',
	'mars',
	'april',
	'maj',
	'juni',
	'juli',
	'augusti',
	'september',
	'oktober',
	'november',
	'december'
];

/** The ISO weekdays, 1 = Monday. */
export const WEEK_DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Lunch is planned on Saturday and Sunday, and on a weekday that already has one. */
export const hasLunch = (weekday: number, hasOne: boolean) => weekday >= 6 || hasOne;

export const WEEKDAYS = ['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön'];

export const WEEKDAY_NAMES = [
	'måndag',
	'tisdag',
	'onsdag',
	'torsdag',
	'fredag',
	'lördag',
	'söndag'
];

/** Whether two lines are the same day's dinner or lunch. */
export const sameSlot = (
	a: { weekday: number | null; meal: Meal },
	b: { weekday: number | null; meal: Meal }
) => a.weekday === b.weekday && a.meal === b.meal;

/** Days named in a sentence, in week order: "tisdag, fredag och lunch lördag". */
export function dayList(days: { weekday: number; meal: Meal }[]): string {
	const names = days
		.toSorted(
			(a, b) => a.weekday - b.weekday || Number(a.meal === 'lunch') - Number(b.meal === 'lunch')
		)
		.map(
			(d) =>
				`${d.meal === 'lunch' ? `${MEAL_LABELS.lunch.toLowerCase()} ` : ''}${WEEKDAY_NAMES[d.weekday - 1]}`
		);
	return listText(names);
}

const DAY = 24 * 60 * 60 * 1000;

function addDays(weekStart: string, days: number): Date {
	return new Date(Date.parse(weekStart) + days * DAY);
}

/** The ISO week number and the year it belongs to. */
export function isoWeek(weekStart: string): { week: number; year: number } {
	// The Thursday decides the year, and week 1 is the one with the year's first Thursday.
	const thursday = addDays(weekStart, 3);
	const year = thursday.getUTCFullYear();
	const dayOfYear = (thursday.getTime() - Date.UTC(year, 0, 1)) / DAY;
	return { week: Math.floor(dayOfYear / 7) + 1, year };
}

/** "Vecka 18 2026", or "Utan vecka" for a week nobody knows. */
export function weekName(weekStart: string | null): string {
	if (!weekStart) return 'Utan vecka';
	const { week, year } = isoWeek(weekStart);
	return `Vecka ${week} ${year}`;
}

/** "v. 18 2026", for tight places. */
export function shortWeekName(weekStart: string): string {
	const { week, year } = isoWeek(weekStart);
	return `v. ${week} ${year}`;
}

/** "1 november", from YYYY-MM-DD. */
export function dateText(date: string): string {
	const day = new Date(date);
	return `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
}

/** "27 april – 3 maj", or "2 – 8 september" within one month. */
export function weekDates(weekStart: string): string {
	const monday = new Date(weekStart);
	const sunday = addDays(weekStart, 6);
	const month = (date: Date) => MONTHS[date.getUTCMonth()];
	const first =
		monday.getUTCMonth() === sunday.getUTCMonth()
			? `${monday.getUTCDate()}`
			: `${monday.getUTCDate()} ${month(monday)}`;
	return `${first} – ${sunday.getUTCDate()} ${month(sunday)}`;
}

const iso = (date: Date) => date.toISOString().slice(0, 10);

/** Today's date in Sweden, YYYY-MM-DD, whatever time zone the server runs in. */
export function swedishToday(now = new Date()): string {
	return now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
}

/** The Monday of the week a date is in. */
export function mondayOf(date: string): string {
	const weekday = (new Date(date).getUTCDay() + 6) % 7;
	return iso(addDays(date, -weekday));
}

/** "1 vecka", "4 veckor". */
export const weeksText = (n: number) => plural(n, 'vecka', 'veckor');

/** The date some days after another, both YYYY-MM-DD. */
export const daysAfter = (date: string, days: number) => iso(addDays(date, days));

export function addWeeks(weekStart: string, weeks: number): string {
	return iso(addDays(weekStart, weeks * 7));
}

/** The week planned, and how many weeks a dish rests before it comes again. */
export interface Rest {
	weekStart: string;
	repeatWeeks: number;
	favouriteRepeatWeeks: number;
}

/** The first week the dish may come again, when that is after the week planned. */
export function notBefore(
	dish: { lastWeek: string | null; favourite: boolean },
	rest: Rest
): string | null {
	if (!dish.lastWeek) return null;
	const week = addWeeks(
		dish.lastWeek,
		dish.favourite ? rest.favouriteRepeatWeeks : rest.repeatWeeks
	);
	return week > rest.weekStart ? week : null;
}

/** "Senast v. 43" for a dish eaten too recently to come again, else how often it was eaten. */
export function usualText(
	dish: { timesEaten: number; lastWeek: string | null; favourite: boolean },
	rest: Rest
): string {
	return dish.lastWeek && notBefore(dish, rest)
		? `Senast v. ${isoWeek(dish.lastWeek).week}`
		: timesText(dish.timesEaten);
}

/** "14 gånger · senast v. 38 2026", or "Inte ätit än". */
export function eatenText(dish: { timesEaten: number; lastWeek: string | null }): string {
	if (dish.timesEaten === 0) return 'Inte ätit än';
	const times = timesText(dish.timesEaten);
	return dish.lastWeek ? `${times} · senast ${shortWeekName(dish.lastWeek)}` : times;
}

/** Whether the text is a Monday written YYYY-MM-DD. */
export function isWeekStart(text: string): boolean {
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(text) &&
		// A month or day out of range is no date at all, which iso cannot write.
		!Number.isNaN(Date.parse(text)) &&
		iso(new Date(text)) === text &&
		mondayOf(text) === text
	);
}

/** The week to plan: this week, and next week from Wednesday on. */
export function weekToPlan(today: string): string {
	const thisWeek = mondayOf(today);
	return today >= iso(addDays(thisWeek, 2)) ? addWeeks(thisWeek, 1) : thisWeek;
}

/** The week a view shows: the one asked for if it is this week or the next, else the one to plan. */
export function shownWeek(
	asked: string | null,
	today = swedishToday()
): { weekStart: string; thisWeek: string; nextWeek: string } {
	const thisWeek = mondayOf(today);
	const nextWeek = addWeeks(thisWeek, 1);
	const weekStart = asked === thisWeek || asked === nextWeek ? asked : weekToPlan(today);
	return { weekStart, thisWeek, nextWeek };
}

/**
 * Whether the household may vote on a day's line. A dish checked off as eaten always may, new or
 * not, so that its vote can be changed (#233, ADR 0031). Otherwise only a dish never on a week
 * before, on a day that has passed in Sweden, until the day after its day; after that the question
 * is gone and no vote counts as Ok (#215, ADR 0029).
 */
export function canVote(
	row: { weekday: number; recipeId: number | null; isNew: boolean; done: boolean },
	weekStart: string,
	today: string
): boolean {
	if (row.recipeId === null) return false;
	if (row.done) return true;
	const day = iso(addDays(weekStart, row.weekday - 1));
	return row.isNew && day < today && today <= iso(addDays(day, 1));
}
