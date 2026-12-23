import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { getPlatformProxy } from 'wrangler';

/**
 * A real local D1 database with all migrations applied, of its own for each caller.
 * Call dispose() when done.
 */
export async function createTestDb() {
	const dir = mkdtempSync(join(tmpdir(), 'veckansmat-d1-test-'));
	cpSync(inject('migratedD1'), dir, { recursive: true });
	const proxy = await getPlatformProxy<Env>({ persist: { path: join(dir, 'v3') } });
	return {
		db: proxy.env.DB,
		dispose: async () => {
			await proxy.dispose();
			rmSync(dir, { recursive: true, force: true });
		}
	};
}

/** Empties the database, so each test starts clean. The other tables follow by cascade, and
 * the chains, which are always there, are set back. */
async function clearTestDb(db: D1Database) {
	await db.batch([
		db.prepare('DELETE FROM menu'),
		db.prepare('DELETE FROM recipe'),
		db.prepare('DELETE FROM claude_call'),
		db.prepare('DELETE FROM person'),
		db.prepare('DELETE FROM account'),
		db.prepare('DELETE FROM setting'),
		db.prepare('DELETE FROM offer'),
		db.prepare('DELETE FROM coop_store'),
		db.prepare('DELETE FROM coop_department'),
		db.prepare('DELETE FROM coop_choice'),
		db.prepare(
			'UPDATE offer_chain SET enabled = 0, store_id = NULL, store_name = NULL, fetched_at = NULL, requested_at = NULL, error = NULL'
		)
	]);
}

/** A database of its own for the spec file, handed to `use`, and emptied before each test. */
export function useTestDb(use: (db: D1Database) => void) {
	let test: Awaited<ReturnType<typeof createTestDb>>;
	beforeAll(async () => {
		test = await createTestDb();
		use(test.db);
	});
	afterAll(() => test.dispose());
	beforeEach(() => clearTestDb(test.db));
}
