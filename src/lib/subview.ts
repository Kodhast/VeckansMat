// Inställningar and Om open from the account menu, over the four main views, and slide in and out
// as the other Kodhäst apps' account menus do (web-ui's `kh-forward` and `kh-back`).

const subviews = ['/installningar', '/om'];
const mainViews = ['/', '/handla', '/ratter', '/veckor'];

export type TransitionType = 'kh-forward' | 'kh-back';

/** Which slide a move between two paths gets; null for every other move, which changes at once. */
export function transitionType(from?: string, to?: string): TransitionType | null {
	if (!from || !to) return null;
	if (mainViews.includes(from) && subviews.includes(to)) return 'kh-forward';
	if (subviews.includes(from) && mainViews.includes(to)) return 'kh-back';
	return null;
}

// How many steps back in the history are views of the app. A view opened by itself (a link, a
// reload) has none, also after another view of the app has taken its place.
let stepsBack = 0;
let replacing = false;
// From when a form goes back until the next view is there.
let leaving: Promise<void> | undefined;
let arrived = () => {};

/** Before every navigation: a `home` that was cancelled is not what a link then leads to. */
export function noteLeaving({ type }: { type: string }) {
	if (type === 'link') replacing = false;
}

/** Keeps count of the steps, after every navigation. */
export function noteArrival({ type, delta }: { type: string; delta?: number }) {
	if (type === 'enter') stepsBack = 0;
	else if (type === 'popstate') stepsBack = Math.max(0, stepsBack + (delta ?? -1));
	else if (!replacing) stepsBack++;
	settled();
}

/** After a navigation that was stopped: the view is not being left any more. */
export function noteStayed() {
	settled();
}

function settled() {
	replacing = false;
	leaving = undefined;
	arrived();
}

/** Back button: one step back in the history, or `home`, which takes the place of the view. */
export function goBack(history: Pick<History, 'back'>, home: () => unknown) {
	if (stepsBack > 0) return history.back();
	replacing = true;
	home();
}

/**
 * Leaves a form as the back button does, unless it is being left already, by a quick second tap or
 * by the navigation `underWay`: then it answers when that is over, and does not go back again.
 */
export function leaveForm(
	history: Pick<History, 'back'>,
	home: () => unknown,
	underWay: Promise<void> | null
) {
	if (underWay) return underWay.catch(() => {});
	if (leaving) return leaving;
	leaving = new Promise((resolve) => (arrived = resolve));
	goBack(history, home);
}
