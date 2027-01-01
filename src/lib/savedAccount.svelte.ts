import { page } from '$app/state';
import type { LayoutData } from '../routes/$types';
import type { ShownAccount } from './account.ts';

// The name and picture saved after the page loaded. They are shown from here instead of loading the
// page's data again: without a connection that load fails, and SvelteKit then loads the whole page,
// which leaves the browser's own offline page in place of the app.
let saved = $state.raw<ShownAccount | null>(null);

export function showSaved(account: ShownAccount) {
	saved = account;
}

/** The logged-in account, with what was saved since the page loaded, or null. */
export function currentAccount(): LayoutData['account'] {
	const account = (page.data as LayoutData).account;
	return account && { ...account, ...saved };
}
