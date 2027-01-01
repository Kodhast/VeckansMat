import { env } from 'cloudflare:workers';
import { needsRefresh, shownAccount } from '#lib/server/account.ts';
import { getAccount } from '#lib/server/db/account.ts';
import type { LayoutServerLoad } from './$types';

/** Who is logged in, as Access tells it, and whether the browser should fetch the name and
 * picture. */
export const load: LayoutServerLoad = async ({ locals }) => {
	const email = locals.email;
	if (!email) return { account: null };
	const stored = await getAccount(env.DB, email);
	return {
		account: {
			email,
			...shownAccount(stored),
			refresh: needsRefresh(stored, new Date())
		}
	};
};
