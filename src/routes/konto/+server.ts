import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { saveIdentity, shownAccount } from '#lib/server/account.ts';
import { getAccount } from '#lib/server/db/account.ts';
import type { RequestHandler } from './$types';

/** Saves the name and Google picture from the identity Access gave the browser, and answers with
 * them as saved, so the page can show them without loading again. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const email = locals.email;
	if (!email) error(401);
	const identity: unknown = await request.json().catch(() => null);
	// Shown in Workers Logs, so a failure is no longer silent.
	if (identity === null) {
		console.error('The browser sent no identity from Access');
		error(400);
	}
	if (!(await saveIdentity(env.DB, email, identity, env.ALLOW_LOCAL_FETCH === 'true'))) {
		console.error('An identity that is not the account’s own was not saved');
		error(400);
	}
	return json(shownAccount(await getAccount(env.DB, email)));
};
