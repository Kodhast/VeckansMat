import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { askFor } from '#lib/server/claude/claude.ts';
import {
	addShoppingItem,
	deleteShoppingItem,
	getShoppingBasis,
	getShoppingList,
	keepShoppingItemAmount,
	resetShoppingItemAmount,
	resetShoppingItemText,
	setShoppingItemAmount,
	setShoppingItemChecked,
	setShoppingItemText,
	takeSuggestedAmount
} from '#lib/server/db/shopping.ts';
import {
	listChanged,
	makeShoppingListWithClaude,
	shoppingPlan,
	ShoppingListError
} from '#lib/server/shopping-make.ts';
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

function toId(value: FormDataEntryValue | null): number {
	const id = Number(value || NaN);
	if (!Number.isInteger(id)) error(400, 'Okänd vara');
	return id;
}
const idOf = (form: FormData) => toId(form.get('id'));

// The review before the list is sent (#256) posts here too.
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
	// A change answers with the list, so the page shows it without loading again. The week is read
	// before anything is written, so a form with an unknown week changes nothing.
	add: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		await addShoppingItem(env.DB, weekStart, String(form.get('text') ?? '').slice(0, 200));
		return { items: await getShoppingList(env.DB, weekStart) };
	},
	check: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		await setShoppingItemChecked(env.DB, idOf(form), form.get('checked') === 'true');
		return { items: await getShoppingList(env.DB, weekStart) };
	},
	// The item changed in the sheet: a text written in (#208), blank changes nothing; an amount
	// written in (#163), blank is none. Only the fields sent are changed.
	edit: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		const id = idOf(form);
		const text = form.get('text');
		const amount = form.get('amount');
		if (text !== null) await setShoppingItemText(env.DB, id, String(text));
		if (amount !== null) await setShoppingItemAmount(env.DB, id, String(amount).slice(0, 200));
		return { items: await getShoppingList(env.DB, weekStart) };
	},
	// "Som Claude skrev": the text before it was changed.
	resetText: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		await resetShoppingItemText(env.DB, idOf(form));
		return { items: await getShoppingList(env.DB, weekStart) };
	},
	// "Som Claude räknade": the amount before it was changed.
	resetAmount: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		await resetShoppingItemAmount(env.DB, idOf(form));
		return { items: await getShoppingList(env.DB, weekStart) };
	},
	// The dishes changed since the amount was changed by hand: keep it, or take Claude's (#197).
	keepAmount: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		await keepShoppingItemAmount(env.DB, weekStart, idOf(form));
		return { items: await getShoppingList(env.DB, weekStart) };
	},
	takeSuggested: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		await takeSuggestedAmount(env.DB, weekStart, idOf(form));
		return { items: await getShoppingList(env.DB, weekStart) };
	},
	// Removed for good: Handla has asked first (android-ui #140), and the review lets it be undone.
	remove: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		const ids = form.getAll('id').map(toId);
		await Promise.all(ids.map((id) => deleteShoppingItem(env.DB, id)));
		return { items: await getShoppingList(env.DB, weekStart) };
	}
};
