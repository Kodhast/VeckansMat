import { env } from 'cloudflare:workers';
import { itemKey } from '#lib/coop.ts';
import { getCoopChoices } from '#lib/server/db/coop.ts';
import type { ShoppingItem } from '#lib/server/db/shopping.ts';

/** What is still to buy, as the view shows it: an item written twice is one product. */
export function toChoose(items: ShoppingItem[]) {
	const wanted = new Map<string, { text: string; amount: string | null }>();
	for (const { text, amount, checked } of items) {
		const key = itemKey(text);
		if (!checked && !wanted.has(key)) wanted.set(key, { text, amount });
	}
	return [...wanted.values()];
}

/** The products chosen for the items. */
export const choicesFor = (items: { text: string }[], weekStart: string) =>
	getCoopChoices(
		env.DB,
		items.map((item) => itemKey(item.text)),
		weekStart
	);
