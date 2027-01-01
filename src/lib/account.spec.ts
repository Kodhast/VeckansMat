import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sendIdentity } from './account';

const IDENTITY = { email: 'alex@exempel.se', name: 'Alex Exempel' };

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }));
afterEach(() => vi.unstubAllGlobals());

/** Answers as Access, and then as the app with `saved`. */
const stubAnswers = (saved: () => Response) =>
	vi.stubGlobal('fetch', async (url: string) =>
		url === '/konto' ? saved() : Response.json(IDENTITY)
	);

it('gives the account as it was saved', async () => {
	const account = { name: 'Alex Exempel', picture: null };
	stubAnswers(() => Response.json(account));
	expect(await sendIdentity()).toEqual(account);
});

it('gives nothing without a connection, or from a server that does not answer with the account', async () => {
	stubAnswers(() => {
		throw new TypeError('Failed to fetch');
	});
	expect(await sendIdentity()).toBeNull();
	stubAnswers(() => new Response(null, { status: 204 }));
	expect(await sendIdentity()).toBeNull();
	stubAnswers(() => new Response(null, { status: 400 }));
	expect(await sendIdentity()).toBeNull();
});
