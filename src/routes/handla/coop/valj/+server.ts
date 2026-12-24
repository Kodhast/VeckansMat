import { json } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { askFor } from '#lib/server/claude/claude.ts';
import { chooseStep } from '#lib/server/coop/choose.ts';
import { coopShop } from '#lib/server/coop/shop.ts';
import { getShoppingList } from '#lib/server/db/shopping.ts';
import { weekOf } from '#lib/server/forms.ts';
import { choicesFor, failure, toChoose } from '../choices.ts';
import type { RequestHandler } from './$types';

const askCoop = askFor('coop');

// One step towards a product for every item on the week's list. The view asks for the next until
// it is done, so it can say how far it has come, and a phone put away loses only one step.
export const POST: RequestHandler = async ({ request }) => {
	const weekStart = weekOf(await request.formData());
	const items = toChoose(await getShoppingList(env.DB, weekStart));
	try {
		const taken = chooseStep(env.DB, coopShop(env), askCoop, weekStart, items);
		// Also when the view is left, so that what was read is saved and the browser let go.
		waitUntil(taken.catch(() => {}));
		const step = await taken;
		return json({ ...step, choices: await choicesFor(items, weekStart) });
	} catch (e) {
		return failure(e);
	}
};
