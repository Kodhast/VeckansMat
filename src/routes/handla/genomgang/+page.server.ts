import { env } from 'cloudflare:workers';
import { usesCoop } from '#lib/household.ts';
import { getCoopChoices } from '#lib/server/db/coop.ts';
import { getSettings } from '#lib/server/db/household.ts';
import { getShoppingList } from '#lib/server/db/shopping.ts';
import { shownWeek } from '#lib/weeks.ts';
import type { PageServerLoad } from './$types';

// The same week as Handla shows.
export const load: PageServerLoad = async ({ url }) => {
	const { weekStart } = shownWeek(url.searchParams.get('vecka'));
	const [items, settings] = await Promise.all([
		getShoppingList(env.DB, weekStart),
		getSettings(env.DB)
	]);
	const columns = settings.textListColumns;
	// Only when the text has something of them. Every one, as an item added or changed in the review
	// may be one bought before.
	const choices = usesCoop(columns) ? await getCoopChoices(env.DB, null, weekStart) : null;
	return { weekStart, items, columns, choices };
};
