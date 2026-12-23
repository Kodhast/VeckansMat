import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import {
	addShoppingItem,
	deleteShoppingItem,
	getShoppingList,
	keepShoppingItemAmount,
	resetShoppingItemAmount,
	resetShoppingItemText,
	setShoppingItemAmount,
	setShoppingItemText,
	takeSuggestedAmount
} from './db/shopping';
import { weekOf } from './forms';

function toId(value: FormDataEntryValue | null): number {
	const id = Number(value || NaN);
	if (!Number.isInteger(id)) error(400, 'Okänd vara');
	return id;
}
export const idOf = (form: FormData) => toId(form.get('id'));

/** What can be changed on the list, both on Handla and in the review before it is sent (#256). */
export const itemActions = {
	// A change answers with the list, so the page shows it without loading again. The week is read
	// before anything is written, so a form with an unknown week changes nothing.
	add: async ({ request }) => {
		const form = await request.formData();
		const weekStart = weekOf(form);
		await addShoppingItem(env.DB, weekStart, String(form.get('text') ?? '').slice(0, 200));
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
} satisfies Record<string, (event: { request: Request }) => Promise<unknown>>;
