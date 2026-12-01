import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// D1 records which migrations have run and never reruns one. Editing a migration that is already
// on main would let local, preview and production databases drift apart without any test noticing,
// so a change to the schema is always a new migration.
const git = (...args: string[]) =>
	execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function hasRef(ref: string) {
	try {
		git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
		return true;
	} catch {
		return false;
	}
}

test('migrations already on origin/main are unchanged', (ctx) => {
	if (!hasRef('origin/main')) {
		// CI fetches main before the tests; locally a thread without it only skips.
		expect(process.env.CI, 'origin/main is missing in CI – fetching main failed').toBeFalsy();
		ctx.skip();
	}
	// The merge base, so a migration main got after the branch does not look deleted. CI's shallow
	// clone has none; its checkout already contains main, so the tip will do.
	let base = 'origin/main';
	try {
		base = git('merge-base', 'origin/main', 'HEAD').trim();
	} catch {
		// shallow clone
	}
	const changed = git('ls-tree', '--name-only', base, 'migrations/')
		.split('\n')
		.filter((file) => file.endsWith('.sql'))
		.filter(
			(file) => !existsSync(file) || readFileSync(file, 'utf8') !== git('show', `${base}:${file}`)
		);
	expect(changed, 'a migration that has run was edited or deleted – add a new one').toEqual([]);
});
