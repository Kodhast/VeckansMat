import { describe, expect, it, vi } from 'vitest';
import { FabRequests } from './fabMenu.ts';

describe('FabRequests', () => {
	it('runs a choice in the view that is open, without going anywhere', async () => {
		const requests = new FabRequests();
		const open = vi.fn();
		requests.register('add-item', open);
		const go = vi.fn(async () => {});
		await requests.request('add-item', go);
		expect(open).toHaveBeenCalledOnce();
		expect(go).not.toHaveBeenCalled();
	});

	it('goes to the view and lets it run the choice as it opens', async () => {
		const requests = new FabRequests();
		const suggest = vi.fn();
		await requests.request('suggest-week', async () => {
			requests.register('suggest-week', suggest);
		});
		expect(suggest).toHaveBeenCalledOnce();
	});

	it('runs another choice only in its own view', async () => {
		const requests = new FabRequests();
		const open = vi.fn();
		await requests.request('suggest-week', async () => {
			requests.register('add-item', open);
		});
		expect(open).not.toHaveBeenCalled();
	});

	it('forgets a choice whose navigation never reached the view', async () => {
		const requests = new FabRequests();
		await requests.request('add-item', async () => {});
		const open = vi.fn();
		requests.register('add-item', open);
		expect(open).not.toHaveBeenCalled();
	});

	it('stops running a choice when its view closes', async () => {
		const requests = new FabRequests();
		const open = vi.fn();
		const close = requests.register('add-item', open);
		close();
		const go = vi.fn(async () => {});
		await requests.request('add-item', go);
		expect(open).not.toHaveBeenCalled();
		expect(go).toHaveBeenCalledOnce();
	});

	it('keeps the next view’s handler when the old view closes after it opened', () => {
		const requests = new FabRequests();
		const closeOld = requests.register('add-item', () => {});
		const next = vi.fn();
		requests.register('add-item', next);
		closeOld();
		return requests
			.request('add-item', async () => {})
			.then(() => {
				expect(next).toHaveBeenCalledOnce();
			});
	});
});
