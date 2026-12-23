// The household's settings for every week, with the limits the form keeps to.

/**
 * What a row of the list sent as text can have: the item's name and its amount, and the number and
 * the price of the product chosen for it at Coop (#266).
 */
export const TEXT_COLUMNS = ['number', 'text', 'amount', 'price'] as const;
export type TextColumn = (typeof TEXT_COLUMNS)[number];

/** Whether the columns need a product chosen at Coop. */
export const usesCoop = (columns: readonly TextColumn[]) =>
	columns.includes('number') || columns.includes('price');

export interface Settings {
	/** Free text that Claude reads, such as "Fish once a week". */
	menuRules: string;
	/** How many dishes the household has not eaten before a week may have. */
	newDishesPerWeek: number;
	/** How many portions extra are cooked of a dish good for lunch boxes. */
	lunchboxExtraPortions: number;
	/** How many weeks after it was eaten a dish may be suggested again. */
	repeatWeeks: number;
	/** The same for a favourite. Read as never more than for other dishes. */
	favouriteRepeatWeeks: number;
	/** Whether offers only for members, such as Stammis or Willys Plus, count. */
	memberPrices: boolean;
	/** What each row of the list sent as text has, from left to right (#264). Always the name. */
	textListColumns: readonly TextColumn[];
}

export const DEFAULT_SETTINGS: Settings = {
	menuRules: '',
	newDishesPerWeek: 1,
	lunchboxExtraPortions: 2,
	repeatWeeks: 4,
	favouriteRepeatWeeks: 2,
	memberPrices: true,
	textListColumns: ['text', 'amount']
};

export const MAX_NEW_DISHES = 3;
export const LUNCHBOX_EXTRA_CHOICES = [1, 2] as const;
export const MAX_REPEAT_WEEKS = 12;

/** How many weeks a favourite waits: its own setting, but never longer than other dishes. */
export const favouriteWeeks = (settings: Settings) =>
	Math.min(settings.favouriteRepeatWeeks, settings.repeatWeeks);

/** A setting that is on or off, as sent and stored; undefined, which no setting may be, for other text. */
export const readSwitch = (value: string): boolean | undefined =>
	value === 'true' ? true : value === 'false' ? false : undefined;

/** The columns in their order, as sent and stored. One that is unknown or comes again is left out. */
export const readTextColumns = (value: string): TextColumn[] =>
	[...new Set(value.split(','))].filter((name): name is TextColumn =>
		(TEXT_COLUMNS as readonly string[]).includes(name)
	);

/** Whether a value is one the form offers. */
export function isValidSetting<K extends keyof Settings>(
	key: K,
	value: Settings[K] | undefined
): boolean {
	if (key === 'menuRules') return typeof value === 'string';
	if (key === 'memberPrices') return typeof value === 'boolean';
	// Without the name, an item that lacks the rest would be an empty row.
	if (key === 'textListColumns') return (value as readonly TextColumn[]).includes('text');
	const n = value as number;
	if (key === 'newDishesPerWeek') return Number.isInteger(n) && n >= 0 && n <= MAX_NEW_DISHES;
	if (key === 'repeatWeeks' || key === 'favouriteRepeatWeeks')
		return Number.isInteger(n) && n >= 1 && n <= MAX_REPEAT_WEEKS;
	return (LUNCHBOX_EXTRA_CHOICES as readonly number[]).includes(n);
}
