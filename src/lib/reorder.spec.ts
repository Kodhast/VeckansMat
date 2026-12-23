import { describe, expect, it } from 'vitest';
import { gapAt, moved } from './reorder';

describe('a row moved to a gap in the list', () => {
	it('lands before the row that has the gap’s index', () => {
		expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
		expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'a', 'c']);
		expect(moved(['a', 'b', 'c'], 0, 3)).toEqual(['b', 'c', 'a']);
	});

	it('stays in the gaps next to itself', () => {
		expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
		expect(moved(['a', 'b', 'c'], 1, 2)).toEqual(['a', 'b', 'c']);
	});
});

describe('the gap under the pointer', () => {
	const rows = [
		{ top: 100, height: 60 },
		{ top: 160, height: 60 }
	];

	it('changes at the middle of each row', () => {
		expect(gapAt(rows, 129)).toBe(0);
		expect(gapAt(rows, 131)).toBe(1);
		expect(gapAt(rows, 191)).toBe(2);
	});

	it('is the first or last a little outside the list, and none farther away', () => {
		expect(gapAt(rows, 60)).toBe(0);
		expect(gapAt(rows, 260)).toBe(2);
		expect(gapAt(rows, 20)).toBeNull();
		expect(gapAt(rows, 300)).toBeNull();
		expect(gapAt([], 100)).toBeNull();
	});
});
