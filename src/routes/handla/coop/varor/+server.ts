import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { itemKey } from '#lib/coop.ts';
import { findProducts } from '#lib/server/db/coop.ts';
import type { RequestHandler } from './$types';

// What the sheet for another product shows: without a search the most bought in the departments
// the item was looked for in, otherwise what matches in every department read.
export const GET: RequestHandler = async ({ url }) => {
	const item = itemKey(url.searchParams.get('vara') ?? '');
	const words = itemKey((url.searchParams.get('q') ?? '').slice(0, 60))
		.split(' ')
		.filter(Boolean);
	return json(await findProducts(env.DB, item, words, 30));
};
