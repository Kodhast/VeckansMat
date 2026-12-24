import { json } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { itemKey } from '#lib/coop.ts';
import { askFor } from '#lib/server/claude/claude.ts';
import { lookAtCoop } from '#lib/server/coop/choose.ts';
import { NO_ANSWER } from '#lib/server/coop/pages.ts';
import { coopShop } from '#lib/server/coop/shop.ts';
import { findProducts } from '#lib/server/db/coop.ts';
import { failure } from '../choices.ts';
import type { RequestHandler } from './$types';

const LIMIT = 30;

const askCoop = askFor('coop');

const cut = (query: unknown) => String(query ?? '').slice(0, 60);
const wordsOf = (query: string) => itemKey(query).split(' ').filter(Boolean);

// What the sheet for another product shows: without a search the most bought in the departments
// the item was looked for in, otherwise what matches in every department read.
export const GET: RequestHandler = async ({ url }) => {
	const item = itemKey(url.searchParams.get('vara') ?? '');
	return json(await findProducts(env.DB, item, wordsOf(cut(url.searchParams.get('q'))), LIMIT));
};

// Looks at Coop for what the departments read do not have (#276), and searches again.
export const POST: RequestHandler = async ({ request }) => {
	const query = cut((await request.formData()).get('q')).trim();
	const words = wordsOf(query);
	if (!words.length) return json({ error: 'Skriv vad ni letar efter.' }, { status: 400 });
	try {
		const looked = lookAtCoop(env.DB, coopShop(env), askCoop, query);
		// Also when the sheet is closed, so that what was read is saved.
		waitUntil(looked.catch(() => {}));
		const isWhole = await looked;
		const products = await findProducts(env.DB, '', words, LIMIT);
		return json({ products, error: isWhole ? null : NO_ANSWER });
	} catch (e) {
		return failure(e);
	}
};
