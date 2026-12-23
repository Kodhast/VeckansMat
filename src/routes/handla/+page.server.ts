import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { askFor } from '#lib/server/claude/claude.ts';
import {
	getShoppingBasis,
	getShoppingList,
	setShoppingItemChecked
} from '#lib/server/db/shopping.ts';
import {
	listChanged,
	makeShoppingListWithClaude,
	shoppingPlan,
	ShoppingListError
} from '#lib/server/shopping-make.ts';
import { idOf, itemActions } from '#lib/server/shopping-actions.ts';
import { weekOf } from '#lib/server/forms.ts';
import { shownWeek } from '#lib/weeks.ts';
import type { Actions, PageServerLoad } from './$types';

// The same week as Veckan shows.
export const load: PageServerLoad = async ({ url }) => {
	const { weekStart, thisWeek, nextWeek } = shownWeek(url.searchParams.get('vecka'));
	const [items, plan, basis] = await Promise.all([
		getShoppingList(env.DB, weekStart),
		shoppingPlan(env.DB, weekStart),
		getShoppingBasis(env.DB, weekStart)
	]);
	return {
		weekStart,
		thisWeek,
		nextWeek,
		items,
		dishes: plan.dishes.map(({ id, name, ingredients }) => ({
			id,
			name,
			hasIngredients: ingredients.length > 0
		})),
		changed: listChanged(basis, plan.basis, items),
		basis: plan.basis
	};
};

const askShopping = askFor('shopping');

export const actions: Actions = {
	make: async ({ request }) => {
		try {
			await makeShoppingListWithClaude(env.DB, weekOf(await request.formData()), askShopping);
		} catch (e) {
			// The list is made of the recipes' lines instead, and the page says why.
			if (e instanceof ShoppingListError) return fail(503, { shoppingError: e.reason });
			throw e;
		}
	},
	...itemActions,
	check: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		await setShoppingItemChecked(env.DB, idOf(form), form.get('checked') === 'true');
		return { items: await getShoppingList(env.DB, weekStart) };
	}
};
