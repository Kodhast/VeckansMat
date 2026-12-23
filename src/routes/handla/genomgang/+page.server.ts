import { env } from 'cloudflare:workers';
import { textColumns } from '#lib/household.ts';
import { getSettings } from '#lib/server/db/household.ts';
import { getShoppingList } from '#lib/server/db/shopping.ts';
import { itemActions } from '#lib/server/shopping-actions.ts';
import { shownWeek } from '#lib/weeks.ts';
import type { Actions, PageServerLoad } from './$types';

// The same week as Handla shows.
export const load: PageServerLoad = async ({ url }) => {
	const { weekStart } = shownWeek(url.searchParams.get('vecka'));
	const [items, settings] = await Promise.all([
		getShoppingList(env.DB, weekStart),
		getSettings(env.DB)
	]);
	return { weekStart, items, columns: textColumns(settings) };
};

export const actions: Actions = itemActions;
