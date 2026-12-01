import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import pkg from '../package.json' with { type: 'json' };

// The account menu asks /version.json whether a newer version than the page's is out, so the file
// must say the version the build carries.
test('static/version.json has the version in package.json', () => {
	const file = JSON.parse(readFileSync('static/version.json', 'utf8'));
	expect(file).toEqual({ version: pkg.version });
});
