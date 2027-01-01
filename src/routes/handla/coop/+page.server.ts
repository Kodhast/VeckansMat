import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { itemKey } from '#lib/coop.ts';
import { chooseByHand, getDelivery } from '#lib/server/db/coop.ts';
import { getShoppingList } from '#lib/server/db/shopping.ts';
import { weekOf } from '#lib/server/forms.ts';
import { shownWeek } from '#lib/weeks.ts';
import { choicesFor, toChoose } from './choices.ts';
import type { Actions, PageServerLoad } from './$types';

// The same week as Handla shows.
export const load: PageServerLoad = async ({ url }) => {
	const { weekStart } = shownWeek(url.searchParams.get('vecka'));
	const [list, delivery] = await Promise.all([
		getShoppingList(env.DB, weekStart),
		getDelivery(env.DB)
	]);
	const items = toChoose(list);
	return {
		weekStart,
		items,
		choices: await choicesFor(items, weekStart),
		hasStore: delivery !== null
	};
};

export const actions: Actions = {
	/** The household's own choice for an item; no number is no product. */
	pick: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		const item = itemKey(String(form.get('item') ?? ''));
		if (!item || item.length > 200) error(400, 'Okänd vara');
		const ean = String(form.get('ean') ?? '') || null;
		const isUnseen = form.get('unseen') === 'true';
		if (!(await chooseByHand(env.DB, weekStart, item, ean, new Date(), isUnseen)))
			return fail(404, { error: 'Varan finns inte längre hos Coop. Välj en annan.' });
	}
};
