import type { Attachment } from 'svelte/attachments';

// A day's dish is held still for a moment, then dragged to another day and let go (#212). The
// finger first moving counts as a scroll, so the page scrolls as before. Touch events for a
// finger, as in swipe.ts: once lifted, a touch can stop the page from scrolling, which a pointer
// cannot. A mouse drags with pointer events.

/** How long a finger is held still before the dish lifts, in milliseconds. */
const HOLD = 450;
/** How far a finger moves before it counts as a scroll, in pixels. */
const SLOP = 10;
/** How near the top or bottom of the screen the page scrolls along, in pixels. */
const EDGE = 72;

/** The line under a point, by its `data-slot`, other than the one being dragged. */
function slotAt(x: number, y: number, from: string): string | null {
	const slot = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot]')?.dataset.slot;
	return slot && slot !== from ? slot : null;
}

/**
 * Stops the click that follows letting go of a mouse on the line, which would open the day for
 * writing. Let go on another line, the click goes to a parent of both, where nothing happens.
 */
function swallowClick(node: HTMLElement) {
	const swallow = (event: Event) => {
		event.preventDefault();
		event.stopPropagation();
	};
	node.addEventListener('click', swallow, { capture: true, once: true });
	// The click comes before any timer, so one that never comes is not waited for.
	setTimeout(() => node.removeEventListener('click', swallow, { capture: true }));
}

/**
 * Lets the line, marked `data-slot`, be dragged to another line: `onover` gets the line under the
 * finger as it moves, and `ondrop` the line it is let go on. The line has `data-dragging` while
 * lifted, which swipe.ts leaves alone.
 */
export function dragLine(
	onover: (slot: string | null) => void,
	ondrop: (slot: string) => void
): Attachment<HTMLElement> {
	return (node) => {
		const from = node.dataset.slot ?? '';
		let start: { x: number; y: number } | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let lifted = false;
		let over: string | null = null;

		function press(x: number, y: number) {
			start = { x, y };
			timer = setTimeout(lift, HOLD);
		}

		function lift() {
			lifted = true;
			node.toggleAttribute('data-dragging', true);
			navigator.vibrate?.(10);
		}

		/** Follows the finger; false when it is a scroll, not a drag. */
		function follow(x: number, y: number): boolean {
			if (!start) return false;
			if (!lifted) {
				if (Math.hypot(x - start.x, y - start.y) > SLOP) reset();
				return false;
			}
			// Found before the line moves, so the browser lays out the page once per move. The
			// lifted line lets the finger through to the line below, wherever it is.
			const slot = slotAt(x, y, from);
			if (slot !== over) onover((over = slot));
			node.style.translate = `0 ${y - start.y}px`;
			if (y < EDGE) window.scrollBy(0, -8);
			else if (y > window.innerHeight - EDGE) window.scrollBy(0, 8);
			return true;
		}

		/** Lets go: the dish moves to the line under the finger, if any. */
		function release(): boolean {
			const wasLifted = lifted;
			const to = over;
			reset();
			if (!wasLifted) return false;
			if (to) ondrop(to);
			return true;
		}

		function reset() {
			clearTimeout(timer);
			start = null;
			lifted = false;
			node.toggleAttribute('data-dragging', false);
			node.style.translate = '';
			if (over) onover((over = null));
		}

		const touchStart = (e: TouchEvent) => {
			if (e.touches.length > 1) return reset();
			press(e.touches[0].clientX, e.touches[0].clientY);
		};
		const touchMove = (e: TouchEvent) => {
			if (follow(e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault();
		};
		// Stopped, the touch leaves no click behind.
		const touchEnd = (e: TouchEvent) => {
			if (release() && e.cancelable) e.preventDefault();
		};
		const pointerDown = (e: PointerEvent) => {
			if (e.pointerType !== 'mouse' || e.button !== 0) return;
			press(e.clientX, e.clientY);
			window.addEventListener('pointermove', pointerMove);
			window.addEventListener('pointerup', pointerUp, { once: true });
		};
		const pointerMove = (e: PointerEvent) => {
			if (follow(e.clientX, e.clientY)) e.preventDefault();
		};
		const pointerUp = () => {
			window.removeEventListener('pointermove', pointerMove);
			if (release()) swallowClick(node);
		};
		// A long press would otherwise open the phone's menu for the text.
		const menu = (e: Event) => start && e.preventDefault();

		node.addEventListener('touchstart', touchStart, { passive: true });
		node.addEventListener('touchmove', touchMove, { passive: false });
		node.addEventListener('touchend', touchEnd);
		node.addEventListener('touchcancel', reset);
		node.addEventListener('pointerdown', pointerDown);
		node.addEventListener('contextmenu', menu);
		return () => {
			reset();
			node.removeEventListener('touchstart', touchStart);
			node.removeEventListener('touchmove', touchMove);
			node.removeEventListener('touchend', touchEnd);
			node.removeEventListener('touchcancel', reset);
			node.removeEventListener('pointerdown', pointerDown);
			node.removeEventListener('contextmenu', menu);
			window.removeEventListener('pointermove', pointerMove);
		};
	};
}
