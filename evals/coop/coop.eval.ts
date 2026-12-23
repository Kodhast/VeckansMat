// Finds made-up rows in a made-up shop with the real API and the app's own prompts, grades the
// answers by rules and compares them with the last saved run. See evals/coop/README.md.
import { afterAll, expect, it } from 'vitest';
import {
	DEPARTMENT_PROMPT,
	departmentContent,
	PRODUCT_PROMPT,
	productContent
} from '../../src/lib/server/claude/coop-prompt';
import { askDepartments, askProducts } from '../../src/lib/server/coop/choose';
import { liveClaude, type Effort } from '../live';
import { report, score, type Scored } from '../report';
import { DEPARTMENTS, PLACES, ROWS, SHELVES } from './cases';

const MODEL = process.env.COOP_MODEL ?? 'claude-haiku-5-5';
// To compare efforts without changing the app.
const EFFORT = process.env.COOP_EFFORT as Effort;
const RESULTS = new URL('results/latest.json', import.meta.url);

const claude = liveClaude(MODEL, EFFORT);
const results: (Scored & { answer: string })[] = [];

it('chooses the departments', async () => {
	const { ask, spent } = claude();
	const answer = await askDepartments(DEPARTMENTS, PLACES, ask);
	PLACES.forEach((c, i) => {
		const names = (answer.get(i) ?? []).map((path) =>
			DEPARTMENTS.find((d) => d.path === path)!
				.name.split(' › ')
				.at(-1)!
		);
		results.push({
			id: `avdelning: ${c.text}`,
			...score(
				c.in
					? { [`en av ${c.in.join('/')}`]: names.some((name) => c.in!.includes(name)) }
					: { 'ingen avdelning': !names.length }
			),
			costUsd: spent.costUsd / PLACES.length,
			answer: names.join(', ') || 'ingen'
		});
	});
});

it('chooses the products', async () => {
	const { ask, spent } = claude();
	// As many rows in a call as the app asks about.
	const halves = [ROWS.slice(0, 11), ROWS.slice(11)];
	const answers = await Promise.all(halves.map((rows) => askProducts(SHELVES, rows, ask)));
	const graded = halves.flatMap((rows, half) =>
		rows.map((c, i) => {
			const pick = answers[half].get(i);
			const checks: Record<string, boolean> = { 'med i svaret': pick !== undefined };
			const right =
				!!pick &&
				!!c.name?.some((name) => pick.product.name.startsWith(name)) &&
				(!c.size || pick.product.size === c.size) &&
				!/eko|laktosfri|vitlök$/i.test(pick.product.name.replace(/^vitlök/i, ''));
			if (c.name) checks['rätt vara'] = right;
			// Something similar may be given for what the shop lacks, but never as sure.
			else checks['inget säkert val'] = !pick || !!pick.reason;
			if (c.sure !== undefined && pick)
				checks[c.sure ? 'säkert' : 'osäkert'] = c.sure === !pick.reason;
			if (pick?.reason) checks['kort skäl'] = pick.reason.split(' ').length <= 8;
			results.push({
				id: `vara: ${c.text}, ${c.amount ?? 'ingen mängd'}`,
				...score(checks),
				costUsd: spent.costUsd / ROWS.length,
				answer: pick
					? `${pick.product.name} ${pick.product.size}${pick.reason && ` (${pick.reason})`}`
					: 'ingen'
			});
			return { wrongButSure: !!pick && !pick.reason && !right };
		})
	);
	// The one that costs the household: a wrong product that nobody is asked to look at.
	expect(graded.filter((g) => g.wrongButSure)).toHaveLength(0);
});

afterAll(() => {
	report(
		RESULTS,
		{ cases: PLACES.length + ROWS.length, spentUsd: claude.spentUsd() },
		{
			model: MODEL,
			effort: EFFORT ?? null,
			// The prompts and how the material is written, so a change to either shows.
			prompt: [
				DEPARTMENT_PROMPT,
				departmentContent(
					DEPARTMENTS.slice(0, 2).map((d) => d.name),
					PLACES.slice(0, 2)
				),
				PRODUCT_PROMPT,
				productContent(SHELVES.slice(0, 1), ROWS.slice(0, 2))
			].join('\n'),
			results
		},
		(r) => ({ svar: r.answer })
	);
});
