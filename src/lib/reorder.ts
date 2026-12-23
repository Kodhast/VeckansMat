import type { Attachment } from 'svelte/attachments';

// Dragging a row by its handle to another place in a web-ui `kh-reorder` list (#264). The library
// has the looks, and says the behaviour is the app's own. The handle has `touch-action: none`, so
// a finger on it never scrolls and the row lifts at once, unlike a dish in drag.ts.

/** How far outside the list a row is still held over it, in pixels. */
const MARGIN = 48;

/** The list with the row at `from` moved to `gap`, the place before the row that has that index. */
export function moved<T>(list: readonly T[], from: number, gap: number): T[] {
	const rest = list.filter((_, i) => i !== from);
	return rest.toSpliced(gap > from ? gap - 1 : gap, 0, list[from]);
}

/** The gap at `y` between rows, each given by its top and height, or null outside the list. */
export function gapAt(rows: readonly { top: number; height: number }[], y: number): number | null {
	const last = rows.at(-1);
	if (!last || y < rows[0].top - MARGIN || y > last.top + last.height + MARGIN) return null;
	return rows.filter((row) => row.top + row.height / 2 < y).length;
}

/**
 * Lets the handle drag its row: `onmove` gets how far down the list the lifted row is now and the gap
 * between the list's rows, marked `data-row`, that it is over, and `ondrop` the gap where it is let go, or null
 * when that is outside the list or the drag is broken off.
 */
export function reorderHandle(
	onmove: (top: number, gap: number | null) => void,
	ondrop: (gap: number | null) => void
): Attachment<HTMLElement> {
	return (node) => {
		let pointer: number | null = null;
		let startY = 0;

		function gap(y: number) {
			const rows = node.closest('.kh-reorder')!.querySelectorAll('[data-row]');
			return gapAt(
				[...rows].map((row) => row.getBoundingClientRect()),
				y
			);
		}
		function down(event: PointerEvent) {
			if (pointer !== null || event.button !== 0) return;
			pointer = event.pointerId;
			startY = event.clientY;
			// On the window, as the list may change under the finger and move or remove the handle.
			window.addEventListener('pointermove', move);
			window.addEventListener('pointerup', end);
			window.addEventListener('pointercancel', end);
			move(event);
		}
		function move(event: PointerEvent) {
			if (event.pointerId !== pointer) return;
			const row = node.closest<HTMLElement>('[data-row]')!;
			onmove(row.offsetTop + event.clientY - startY, gap(event.clientY));
		}
		function end(event: PointerEvent) {
			if (event.pointerId !== pointer) return;
			release();
			ondrop(event.type === 'pointerup' ? gap(event.clientY) : null);
		}
		function release() {
			pointer = null;
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', end);
			window.removeEventListener('pointercancel', end);
		}

		node.addEventListener('pointerdown', down);
		return () => {
			node.removeEventListener('pointerdown', down);
			if (pointer === null) return;
			release();
			ondrop(null);
		};
	};
}
