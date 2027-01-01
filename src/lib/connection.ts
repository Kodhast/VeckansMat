import { refreshAll } from '$app/navigation';

// Without a connection SvelteKit falls back to loading the whole page when the data does not come,
// which leaves the browser's own offline page in place of the app (#302). So the app asks whether
// the server answers before it loads its data again.

/** How long the server has to answer, and how long until it is asked again, in milliseconds. */
const ANSWER_MS = 5_000;
const ASK_AGAIN_MS = 10_000;

/** Whether the server answers. A redirect, as to the login, is an answer too. */
function answers(): Promise<boolean> {
	return fetch('/version.json', {
		cache: 'no-store',
		redirect: 'manual',
		signal: AbortSignal.timeout(ANSWER_MS)
	}).then(
		() => true,
		() => false
	);
}

/** Until the phone says it is online again, or a while has passed: weak coverage says nothing. */
function whileAway(): Promise<void> {
	return new Promise((resolve) => {
		const over = () => {
			clearTimeout(timer);
			removeEventListener('online', over);
			resolve();
		};
		const timer = setTimeout(over, ASK_AGAIN_MS);
		addEventListener('online', over);
	});
}

/** Waits until the server answers, which being online does not mean. */
export async function connected(): Promise<void> {
	while (!(await answers())) await whileAway();
}

/**
 * Loads the page's data again, once there is a connection. Until then the page stays as it is. A
 * form open by then is left alone: it would lose what is written in it, and the view after it loads
 * anew anyway.
 */
export async function loadAgain(): Promise<void> {
	await connected();
	if (!document.querySelector('.form-page')) await refreshAll();
}
