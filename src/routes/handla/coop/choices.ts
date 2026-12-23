import { env } from 'cloudflare:workers';
import { itemKey } from '#lib/coop.ts';
import { wantedItems } from '#lib/server/coop/choose.ts';
import { getCoopChoices } from '#lib/server/db/coop.ts';
import type { ShoppingItem } from '#lib/server/db/shopping.ts';

/** What is still to buy, as the view shows it: an item written twice is one product. */
export const toChoose = (items: ShoppingItem[]) => [
	...wantedItems(items.filter((item) => !item.checked)).values()
];

/** The products chosen for the items. */
export const choicesFor = (items: { text: string }[], weekStart: string) =>
	getCoopChoices(
		env.DB,
		items.map((item) => itemKey(item.text)),
		weekStart
	);
