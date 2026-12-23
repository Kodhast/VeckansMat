import { deserialize, type ActionResult } from '$app/forms';

export type Fields = Record<string, string | number | number[]>;

// Writes not yet answered. A change shows at once, before it is saved, so leaving the page
// meanwhile asks first, and <html data-saving> tells the browser tests to wait.
let saving = 0;

function track(change: 1 | -1) {
	saving += change;
	document.documentElement.toggleAttribute('data-saving', saving > 0);
}

/** Counts as being saved until the work is done, as when a write waits for another. */
export async function hold<T>(work: Promise<T>): Promise<T> {
	track(1);
	try {
		return await work;
	} finally {
		track(-1);
	}
}

export const isSaving = () => saving > 0;

let hidden = Promise.withResolvers<void>();
/** When the app is put away, and may be closed: the last chance to send what waits. */
export const putAway = () => hidden.promise;

if (typeof window !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'hidden') hidden.resolve();
		else hidden = Promise.withResolvers();
	});
	window.addEventListener('beforeunload', (event) => {
		if (saving > 0) event.preventDefault();
	});
}

/**
 * Posts to one of the page's form actions, or another page's. The page is not loaded again, so
 * nothing on it moves: what the action answers is for the page to show. Null when no answer came,
 * because the network is down.
 */
export async function postAction(
	action: string,
	fields: Fields,
	page = ''
): Promise<ActionResult | null> {
	const body = new FormData();
	for (const [name, value] of Object.entries(fields)) {
		for (const v of Array.isArray(value) ? value : [value]) body.append(name, String(v));
	}
	let result: ActionResult | null = null;
	track(1);
	try {
		const response = await fetch(`${page}?/${action}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' },
			// Sent to the end even if the app is closed meanwhile.
			keepalive: true
		});
		result = deserialize(await response.text());
	} catch {
		// No answer.
	}
	track(-1);
	return result;
}
