import { getContext, onMount, setContext } from 'svelte';

// The main button beside the tabs at the bottom (web-ui's kh-toolbar__action) is the same FAB menu on
// every tab (Kodhast/android-ui#144). The layout draws it; a choice that belongs to a view, such as
// Handla's add sheet or Veckan's suggestion, is run by that view: at once when it is open, otherwise
// once the layout has gone there.

/** A choice in the FAB menu that a view runs. */
export type FabRequest = 'add-item' | 'suggest-week';

/** Who runs each choice, and the one waiting for its view to open. */
export class FabRequests {
	#handlers: Partial<Record<FabRequest, () => void>> = {};
	#pending: FabRequest | undefined;

	/** Runs `choice` in the view open now, or goes to its view with `go` and lets the view run it. */
	async request(choice: FabRequest, go: () => Promise<unknown>) {
		const handler = this.#handlers[choice];
		if (handler) return handler();
		this.#pending = choice;
		// A navigation that never got there leaves nothing waiting for the next time.
		try {
			await go();
		} finally {
			this.#pending = undefined;
		}
	}

	/** A view says what `choice` does there, and runs it if it was asked for on the way; returns the undo. */
	register(choice: FabRequest, handler: () => void) {
		this.#handlers[choice] = handler;
		if (this.#pending === choice) {
			this.#pending = undefined;
			handler();
		}
		return () => {
			if (this.#handlers[choice] === handler) delete this.#handlers[choice];
		};
	}
}

const key = Symbol('fab-requests');

/** Called by the layout, which draws the menu and sends its choices on. */
export function provideFabRequests() {
	const requests = new FabRequests();
	setContext(key, requests);
	return (choice: FabRequest, go: () => Promise<unknown>) => requests.request(choice, go);
}

/** Called by a view with what a choice does there, for as long as the view is open. */
export function onFabRequest(choice: FabRequest, handler: () => void) {
	const requests = getContext<FabRequests>(key);
	onMount(() => requests.register(choice, handler));
}
