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

// Whether the view on screen was reached from another view in the app, so that back in the history
// leads there. A view opened by itself (a link, a reload) has no earlier view of the app.
let cameFromApp = false;

export function noteArrival(from: unknown) {
	cameFromApp = from != null;
}

/** Back button: one step back in the history, or to Veckan without adding a step to it. */
export function goBack(history: Pick<History, 'back'>, home: () => unknown) {
	if (cameFromApp) history.back();
	else home();
}
