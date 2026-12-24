import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { itemKey } from '#lib/coop.ts';
import { CoopChoiceError, wantedItems } from '#lib/server/coop/choose.ts';
import { CoopError } from '#lib/server/coop/pages.ts';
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

/** The answer that says in words why Claude or Coop gave nothing; other errors go on. */
export function failure(e: unknown): Response {
	if (e instanceof CoopChoiceError)
		return json(
			{
				error:
					e.reason === 'limit'
						? 'Månadens tak för Claude är nått. Välj varorna själv, eller vänta till nästa månad.'
						: 'Claude kunde inte välja varor just nu. Försök igen om en stund.'
			},
			{ status: 503 }
		);
	if (e instanceof CoopError) {
		console.error('Coop could not be read', e);
		return json({ error: e.message }, { status: 502 });
	}
	throw e;
}
