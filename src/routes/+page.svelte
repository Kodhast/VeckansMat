<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import type { Fields } from '#lib/actions.ts';
	import { Answers } from '#lib/answers.svelte.ts';
	import DayEditor from '#lib/DayEditor.svelte';
	import DishPicker from '#lib/DishPicker.svelte';
	import { onFabRequest } from '#lib/fabMenu.ts';
	import Icon from '#lib/Icon.svelte';
	import MenuCard from '#lib/MenuCard.svelte';
	import MenuLine from '#lib/MenuLine.svelte';
	import OffersSheet from '#lib/OffersSheet.svelte';
	import Snackbar from '#lib/Snackbar.svelte';
	import { chainLabel } from '#lib/offers.ts';
	import WeekHeader from '#lib/WeekHeader.svelte';
	import WhoEats from '#lib/WhoEats.svelte';
	import { listText, plural } from '#lib/names.ts';
	import { isDish, MEAL_LABELS, usualDishes, type Vote } from '#lib/recipes.ts';
	import type { Slot } from '#lib/server/claude/menu-prompt.ts';
	import type { Meal, RowInput, Week } from '#lib/server/db/menus.ts';
	import type { RecipeSummary } from '#lib/server/db/recipes.ts';
	import {
		WEEK_DAYS,
		WEEKDAY_NAMES,
		WEEKDAYS,
		canVote,
		dayList,
		hasLunch,
		isoWeek,
		swedishToday,
		notBefore,
		sameSlot,
		weekDates
	} from '#lib/weeks.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Answer = { week: Week; recipes: RecipeSummary[] };
	const answers = new Answers<Answer>((answer) =>
		answer.week ? [(answer as Answer).week.weekStart, answer as Answer] : null
	);
	$effect.pre(() => {
		void data;
		answers.clear();
	});
	let week = $derived(answers.of(data.week.weekStart)?.week ?? data.week);
	let recipes = $derived(answers.of(data.week.weekStart)?.recipes ?? data.recipes);

	// Text just written shows at once, before the server has answered.
	let pending = $state<Record<string, string>>({});
	// Weekday lunches added but not written in yet, per week.
	let addedLunches = $state<Record<string, number[]>>({});
	let choosingLunch = $state(false);
	let editing = $state<string | null>(null);
	let draft = $state('');
	// The day all the dishes are open for.
	let browsing = $state<{ weekday: number; meal: Meal } | null>(null);
	let picking = $state(false);
	let rest = $derived({
		weekStart: week.weekStart,
		repeatWeeks: data.settings.repeatWeeks,
		favouriteRepeatWeeks: data.settings.favouriteRepeatWeeks
	});
	// What is on the week, as shown, is not offered again; a dish resting comes after the free ones.
	let usual = $derived(
		usualDishes(
			recipes,
			WEEK_DAYS.flatMap((d) => [textOf(d, 'dinner'), textOf(d, 'lunch')]),
			(r) => !!notBefore({ ...r, favourite: r.vote === 'favorit' }, rest)
		)
	);
	// Who eats, as just tapped, before the server has answered.
	let pendingEaters = $state<Record<string, number[]>>({});
	let eaterIds = $derived(pendingEaters[week.weekStart] ?? week.eaters);

	// Claude's suggestion: the week being suggested, a day being swapped, and what went wrong.
	// The wish as written, per week, so that the page loading again does not wipe it.
	let wishes = $state<Record<string, string>>({});
	let wish = $derived(wishes[week.weekStart] ?? week.wish ?? '');
	// Per week, so that one week waiting on Claude leaves the other free.
	let suggestingWeeks = $state<Record<string, boolean>>({});
	let suggesting = $derived(!!suggestingWeeks[week.weekStart]);
	let swapping = $state<string | null>(null);
	let busy = $derived(suggesting || !!swapping?.startsWith(`${week.weekStart}-`));
	let suggestError = $state<{ weekStart: string; reason: 'failed' | 'limit' } | null>(null);
	// The latest swap, which the snackbar can undo.
	let swapped = $state<{ key: string; weekStart: string; before: RowInput; text: string } | null>(
		null
	);
	// The question before a week that has a menu is suggested again.
	let asking = $state(false);
	// Votes just tapped, per dish, before the server has answered.
	let pendingVotes = $state<Record<number, Vote | null>>({});
	// The day in Sweden, as the server saw it and then as the phone sees it once the page is up.
	let phoneToday = $state<string | null>(null);
	$effect(() => {
		void data;
		phoneToday = swedishToday();
	});
	let today = $derived(phoneToday ?? data.today);

	// A day's dinner or lunch, as the lines name it for a dish dragged there.
	const slotOf = (weekday: number, meal: Meal) => `${meal}-${weekday}`;
	const parseSlot = (slot: string): Slot => {
		const [meal, weekday] = slot.split('-');
		return { meal: meal as Meal, weekday: Number(weekday) };
	};
	const keyOf = (weekday: number, meal: Meal) => `${week.weekStart}-${slotOf(weekday, meal)}`;

	// Dishes just moved and days just checked off, shown before the server has answered (#212).
	let pendingMoves = $state<{ weekStart: string; from: Slot; to: Slot }[]>([]);
	let pendingDone = $state<Record<string, boolean>>({});
	let rows = $derived(
		!pendingMoves.length && !Object.keys(pendingDone).length
			? week.rows
			: week.rows.map((row) => {
					let { weekday, meal } = row;
					for (const m of pendingMoves) {
						if (m.weekStart !== week.weekStart) continue;
						if (sameSlot({ weekday, meal }, m.from)) ({ weekday, meal } = m.to);
						else if (sameSlot({ weekday, meal }, m.to)) ({ weekday, meal } = m.from);
					}
					const done = pendingDone[keyOf(weekday, meal)] ?? row.done;
					return { ...row, weekday, meal, done };
				})
	);
	// The line a dish being dragged is over.
	let dropTarget = $state<string | null>(null);
	// The latest move, which the snackbar tells of and can undo.
	let moved = $state<{ weekStart: string; from: Slot; to: Slot; text: string } | null>(null);

	const stored = (weekday: number, meal: Meal) =>
		rows.find((r) => r.weekday === weekday && r.meal === meal);
	let hasSuggestion = $derived(rows.some((r) => r.reason !== null));
	// Days written by hand, which a new suggestion keeps unless the whole week is asked for.
	let byHand = $derived(dayList(rows.filter((r) => r.reason === null)));
	const textOf = (weekday: number, meal: Meal) =>
		pending[keyOf(weekday, meal)] ?? stored(weekday, meal)?.text ?? '';

	let lunchDays = $derived(
		WEEK_DAYS.filter((d) =>
			hasLunch(
				d,
				!!(stored(d, 'lunch') || textOf(d, 'lunch') || addedLunches[week.weekStart]?.includes(d))
			)
		)
	);
	let freeLunchDays = $derived(WEEK_DAYS.filter((d) => !lunchDays.includes(d)));

	let extra = $derived(data.settings.lunchboxExtraPortions);

	// The offers sheet, and the offers the week's dishes were chosen for, by day.
	let showingOffers = $state(false);
	// Only dinners as shown, so a day being written anew has let its offer go, and only offers
	// that still hold, as the sheet lists what holds today.
	let usedOffers = $derived(
		rows.flatMap((r) =>
			r.offer &&
			r.meal === 'dinner' &&
			r.text === textOf(r.weekday, 'dinner') &&
			r.offer.validTo >= today
				? [{ offer: r.offer, day: WEEKDAYS[r.weekday - 1] }]
				: []
		)
	);
	let offerChains = $derived(listText(data.offerChains.map(chainLabel)));

	const post = (action: string, fields: Fields) => answers.post(action, fields);

	/** Posts to Claude's actions, and shows when Claude could not help. */
	async function postSuggest(action: string, fields: Fields) {
		const weekStart = week.weekStart;
		suggestError = null;
		const result = await post(action, { weekStart, ...fields });
		if (result?.type === 'failure')
			suggestError = { weekStart, reason: result.data?.suggestError as 'failed' | 'limit' };
		return result;
	}

	async function suggest(wholeWeek = false) {
		editing = null;
		const weekStart = week.weekStart;
		suggestingWeeks[weekStart] = true;
		await postSuggest('suggest', { wish, eaters: eaterIds, wholeWeek: String(wholeWeek) });
		delete suggestingWeeks[weekStart];
	}

	// Days still being saved, which the question before a suggestion waits for: a day written by
	// hand shows at once, but the week has it only when the server has answered.
	let rowsSaving: Promise<unknown>[] = [];

	// A week with nothing in it is suggested at once; otherwise the dialog asks first.
	async function askSuggest() {
		await Promise.all(rowsSaving);
		if (week.rows.length) asking = true;
		else suggest();
	}

	// Föreslå veckan in the FAB menu, from this tab or another: the same as the button here.
	onFabRequest('suggest-week', () => {
		if (!busy) askSuggest();
	});

	let question: HTMLDialogElement;
	$effect(() => {
		if (asking && !question.open) question.showModal();
	});

	// The answer is the value of the button that closed the dialog; Avbryt and Escape have none.
	function onAnswer() {
		const answer = question.returnValue;
		question.returnValue = '';
		asking = false;
		if (answer) suggest(answer === 'week');
	}

	async function swap(weekday: number, meal: Meal) {
		const weekStart = week.weekStart;
		const key = keyOf(weekday, meal);
		swapping = key;
		const result = await postSuggest('swap', { weekday, meal });
		if (result?.type === 'success' && result.data?.before) {
			const { before, text } = result.data as { before: RowInput; text: string };
			swapped = { key, weekStart, before, text };
		}
		if (swapping === key) swapping = null;
	}

	async function undoSwap(undo: boolean) {
		if (!swapped) return;
		const { before, weekStart } = swapped;
		swapped = null;
		if (!undo) return;
		await post('restore', {
			weekStart,
			weekday: before.weekday,
			meal: before.meal,
			text: before.text,
			reason: before.reason ?? '',
			offer: JSON.stringify(before.offer ?? null),
			alternatives: JSON.stringify(before.alternatives ?? []),
			passedOn: JSON.stringify(before.passedOn ?? [])
		});
	}

	// The sheet gives focus back to what had it, so the day's line takes it before the sheet opens.
	async function browse(weekday: number, meal: Meal) {
		editing = null;
		browsing = { weekday, meal };
		await tick();
		document
			.querySelector<HTMLElement>(
				`.menu-line button[aria-label^="${MEAL_LABELS[meal]} ${WEEKDAY_NAMES[weekday - 1]}:"]`
			)
			?.focus();
		picking = true;
	}

	function edit(weekday: number, meal: Meal) {
		editing = keyOf(weekday, meal);
		draft = textOf(weekday, meal);
		choosingLunch = false;
	}

	async function write(weekday: number, meal: Meal, text: string) {
		editing = null;
		const k = keyOf(weekday, meal);
		if (text.trim() === textOf(weekday, meal)) return;
		if (swapped?.key === k) swapped = null;
		pending[k] = text.trim();
		const saving = post('row', {
			weekStart: week.weekStart,
			weekday,
			meal,
			text,
			eaters: eaterIds
		});
		rowsSaving.push(saving);
		await saving;
		rowsSaving = rowsSaving.filter((s) => s !== saving);
		// A newer text for the same day stays until its own answer comes.
		if (pending[k] === text.trim()) delete pending[k];
	}

	// Enter writes the day and goes on to the next one, as on the note.
	function keydown(event: KeyboardEvent, weekday: number, meal: Meal) {
		if (event.key === 'Escape') editing = null;
		if (event.key !== 'Enter') return;
		event.preventDefault();
		write(weekday, meal, draft);
		const days = meal === 'dinner' ? WEEK_DAYS : lunchDays;
		const next = days[days.indexOf(weekday) + 1];
		if (next) edit(next, meal);
	}

	// The latest tap per week, whose answer clears what is shown.
	const eaterRequests: Record<string, number> = {};

	async function toggleEater(id: number, selected: boolean) {
		const weekStart = week.weekStart;
		const request = (eaterRequests[weekStart] = (eaterRequests[weekStart] ?? 0) + 1);
		const ids = selected ? [...eaterIds, id] : eaterIds.filter((e) => e !== id);
		pendingEaters[weekStart] = ids;
		await post('eaters', { weekStart, eaters: ids });
		if (request === eaterRequests[weekStart]) delete pendingEaters[weekStart];
	}

	function addLunch(weekday: number) {
		addedLunches[week.weekStart] = [...(addedLunches[week.weekStart] ?? []), weekday];
		edit(weekday, 'lunch');
	}

	// One vote is sent at a time, so the last tap is the one saved.
	let sendingVote: Promise<unknown> = Promise.resolve();

	function vote(recipeId: number, value: Vote | null) {
		pendingVotes[recipeId] = value;
		const weekStart = week.weekStart;
		sendingVote = sendingVote.then(async () => {
			await post('vote', { weekStart, recipeId, vote: value ?? '' });
			// A newer tap stays until its own answer comes.
			if (pendingVotes[recipeId] === value) delete pendingVotes[recipeId];
		});
	}

	// One check at a time per day, so the last tap is the one saved.
	async function toggleDone(weekday: number, meal: Meal) {
		const key = keyOf(weekday, meal);
		const done = !stored(weekday, meal)?.done;
		pendingDone[key] = done;
		await post('done', { weekStart: week.weekStart, weekday, meal, done: String(done) });
		if (pendingDone[key] === done) delete pendingDone[key];
	}

	// Moves are sent one at a time, so each answer has the ones before it.
	let sendingMove: Promise<unknown> = Promise.resolve();

	/** Moves a day's dish to another day, swapping with what is there (#212). */
	function move(from: Slot, to: Slot) {
		const weekStart = week.weekStart;
		// The state's own copy, which is what the list holds.
		const shown = pendingMoves[pendingMoves.push({ weekStart, from, to }) - 1];
		if (swapped?.weekStart === weekStart) swapped = null;
		sendingMove = sendingMove.then(async () => {
			await post('move', {
				weekStart,
				weekday: from.weekday,
				meal: from.meal,
				toweekday: to.weekday,
				tomeal: to.meal
			});
			pendingMoves = pendingMoves.filter((m) => m !== shown);
		});
	}

	/** A dish let go on another day: the two swap places, or it moves to an empty day. */
	function drop(from: Slot, to: Slot) {
		const text = textOf(from.weekday, from.meal);
		const other = textOf(to.weekday, to.meal);
		moved = {
			weekStart: week.weekStart,
			from,
			to,
			text: other ? `${text} och ${other} bytte plats` : `${text} flyttades till ${dayList([to])}`
		};
		move(from, to);
	}

	function undoMove(undo: boolean) {
		if (!moved) return;
		const { from, to, weekStart } = moved;
		moved = null;
		if (undo && weekStart === week.weekStart) move(to, from);
	}

	// A dish on the week has a pot that opens it in Laga for that day (#137, #174).
	const cookable = (row?: { recipeId: number | null; text: string } | null) =>
		row?.recipeId != null && isDish(row.text) ? row.recipeId : null;

	const cookHref = (recipeId: number, weekday: number) =>
		`${resolve('/ratter/[id]/laga', { id: String(recipeId) })}?vecka=${week.weekStart}&dag=${weekday}`;

	const extraText = (n: number) => `Matlåda · ${plural(n, 'portion', 'portioner')} extra`;
	// Why Claude chose the dish, and how much extra to cook of a lunch-box dish.
	const metaText = (row: { reason: string | null; lunchbox: boolean }) =>
		[row.reason, row.lunchbox && extraText(extra)].filter(Boolean).join(' · ');
</script>

<svelte:head>
	<title>Veckan – Veckans mat</title>
</svelte:head>

{#snippet line(weekday: number, meal: Meal)}
	{const name = $derived(`${MEAL_LABELS[meal]} ${WEEKDAY_NAMES[weekday - 1]}`)}
	{#if editing === keyOf(weekday, meal)}
		<DayEditor
			lunch={meal === 'lunch'}
			{name}
			bind:draft
			{recipes}
			{usual}
			{rest}
			onwrite={(text) => write(weekday, meal, text)}
			onleave={() => editing === keyOf(weekday, meal) && write(weekday, meal, draft)}
			onkeydown={(e) => keydown(e, weekday, meal)}
			onbrowse={() => browse(weekday, meal)}
		/>
	{:else}
		{const text = $derived(textOf(weekday, meal))}
		{const current = $derived(stored(weekday, meal))}
		{const saved = $derived(current && text === current.text ? current : null)}
		{const votable = $derived(saved && canVote(saved, week.weekStart, today) ? saved : null)}
		{const cookId = $derived(cookable(saved))}
		<MenuLine
			{name}
			lunch={meal === 'lunch'}
			{text}
			meta={saved ? metaText(saved) : ''}
			swapped={swapped?.key === keyOf(weekday, meal) ||
				(moved?.weekStart === week.weekStart && sameSlot(moved.to, { weekday, meal }))}
			swappable={!!saved?.reason}
			swapping={swapping === keyOf(weekday, meal)}
			{busy}
			onedit={() => edit(weekday, meal)}
			onswap={() => swap(weekday, meal)}
			vote={votable &&
				(votable.recipeId! in pendingVotes ? pendingVotes[votable.recipeId!] : votable.vote)}
			onvote={votable ? (v) => vote(votable.recipeId!, v) : undefined}
			offer={saved?.offer}
			onoffer={() => (showingOffers = true)}
			cookHref={cookId === null ? undefined : cookHref(cookId, weekday)}
			slot={slotOf(weekday, meal)}
			done={!!saved?.done}
			ondone={saved && !busy ? () => toggleDone(weekday, meal) : undefined}
			dropping={dropTarget === slotOf(weekday, meal)}
			onover={(over) => (dropTarget = over)}
			ondrop={(to) => drop({ weekday, meal }, parseSlot(to))}
		/>
	{/if}
{/snippet}

<WeekHeader weekStart={week.weekStart} thisWeek={data.thisWeek} nextWeek={data.nextWeek}>
	{#snippet actions()}
		{#if hasSuggestion}
			<button
				type="button"
				class="kh-icon-btn"
				aria-label="Nytt förslag på hela veckan"
				disabled={busy}
				onclick={askSuggest}
			>
				<Icon name="suggest" />
			</button>
		{/if}
	{/snippet}
</WeekHeader>

<main class="page">
	<div class="kh-cards">
		{#if !hasSuggestion && !suggesting}
			<section class="kh-card">
				<label class="kh-field">
					<input
						class="kh-field__input"
						placeholder=" "
						autocomplete="off"
						bind:value={() => wish, (value) => (wishes[week.weekStart] = value)}
					/>
					<span class="kh-field__label">Något särskilt den här veckan? (frivilligt)</span>
				</label>
				{#if offerChains}
					<p class="offers">
						<Icon name="tag" />
						{week.weekStart === data.nextWeek
							? `Med erbjudandena som gäller nu, när ni handlar: ${offerChains}.`
							: `Med erbjudanden från ${offerChains}.`}
					</p>
				{/if}
				<button type="button" class="kh-btn suggest" disabled={busy} onclick={askSuggest}>
					<Icon name="suggest" />Föreslå veckan
				</button>
			</section>
		{/if}

		{#if answers.failed}
			<p class="error" role="alert">Det gick inte att spara. Kontrollera nätet och försök igen.</p>
		{/if}
		{#if suggestError?.weekStart === week.weekStart}
			<p class="error" role="alert">
				{#if suggestError.reason === 'limit'}
					Appen har föreslagit så mycket som månadens tak tillåter. Skriv in rätterna själv, eller
					vänta till nästa månad.
				{:else}
					Claude kunde inte föreslå något just nu. Skriv in rätterna själv, eller försök igen.
				{/if}
			</p>
		{/if}

		<MenuCard dates={weekDates(week.weekStart)}>
			{#snippet eaters()}
				<WhoEats people={data.people} {eaterIds} ontoggle={toggleEater} />
			{/snippet}
			{#if suggesting}
				<div class="suggesting">
					<kh-dots bouncing></kh-dots>
					<p role="status">Claude sätter ihop veckan …</p>
					<p class="hint">Utgår från era gamla veckor och rätter. Brukar ta 10–20 sekunder.</p>
				</div>
			{:else}
				<ol class="days">
					{#each WEEK_DAYS as weekday (weekday)}
						<li>
							<span class="day ink" aria-hidden="true">{WEEKDAYS[weekday - 1]}</span>
							<div class="meals">
								{@render line(weekday, 'dinner')}
								{#if lunchDays.includes(weekday)}
									{@render line(weekday, 'lunch')}
								{/if}
							</div>
						</li>
					{/each}
				</ol>
				{#if freeLunchDays.length}
					<div class="add-lunch">
						<button
							type="button"
							class="kh-btn kh-btn--text"
							aria-expanded={choosingLunch}
							onclick={() => (choosingLunch = !choosingLunch)}
						>
							<Icon name="add" />Lunch en vardag
						</button>
						{#if choosingLunch}
							<div class="kh-chips" role="group" aria-label="Välj dag för lunch">
								{#each freeLunchDays as weekday (weekday)}
									<button type="button" class="kh-chip" onclick={() => addLunch(weekday)}>
										{WEEKDAYS[weekday - 1]}
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/if}
			{/if}
		</MenuCard>
	</div>
</main>

<DishPicker
	name={browsing ? `${MEAL_LABELS[browsing.meal]} ${WEEKDAY_NAMES[browsing.weekday - 1]}` : ''}
	open={picking}
	{recipes}
	onpick={(text) => {
		if (browsing) write(browsing.weekday, browsing.meal, text);
		picking = false;
	}}
	onclose={() => {
		picking = false;
		browsing = null;
	}}
/>

<OffersSheet open={showingOffers} used={usedOffers} onclose={() => (showingOffers = false)} />

<dialog bind:this={question} class="kh-dialog" aria-labelledby="question" onclose={onAnswer}>
	<h2 id="question" class="kh-dialog__title">
		{hasSuggestion ? 'Föreslå veckan igen?' : 'Föreslå veckan?'}<Icon name="suggest" />
	</h2>
	<p class="kh-dialog__text">
		{#if byHand}
			Du har skrivit in {byHand} själv. Ska Claude {hasSuggestion
				? 'byta bara sina rätter, eller hela veckan'
				: 'fylla i resten, eller föreslå hela veckan'}?
		{:else}
			Claudes rätter för vecka {isoWeek(week.weekStart).week} byts mot nya förslag.
		{/if}
	</p>
	<form method="dialog" class="kh-dialog__actions">
		<button class="kh-btn kh-btn--text" value="">Avbryt</button>
		{#if byHand}
			<button class="kh-btn kh-btn--text" value="rest">
				{hasSuggestion ? 'Bara Claudes rätter' : 'Fyll i resten'}
			</button>
		{/if}
		<button class="kh-btn kh-btn--text" value="week">
			{byHand ? 'Hela veckan' : 'Föreslå igen'}
		</button>
	</form>
</dialog>

{#key moved}
	{#if moved}
		<Snackbar text={moved.text} action="Ångra" onclose={undoMove} />
	{/if}
{/key}

{#key swapped}
	{#if swapped}
		<Snackbar
			text="{swapped.before.text} byttes mot {swapped.text}"
			action="Ångra"
			onclose={undoSwap}
		/>
	{/if}
{/key}

<style>
	.kh-dialog__title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.kh-dialog__title :global(svg) {
		flex-shrink: 0;
		color: var(--kh-primary);
	}

	.suggest {
		align-self: flex-start;
	}

	.offers {
		margin: 0;
		padding: 0 0.25rem;
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		font-size: 0.875rem;
		color: var(--kh-on-surface-variant);
	}

	.offers :global(svg) {
		width: 1.125rem;
		height: 1.125rem;
		flex-shrink: 0;
	}

	.suggesting {
		padding: 2rem 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		text-align: center;
	}

	.suggesting p {
		margin: 0;
	}

	.days {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.days li {
		padding: 0.25rem 0;
		border-bottom: 1px dotted var(--menu-rule);
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
	}

	.day {
		width: 2.5rem;
		flex-shrink: 0;
		padding-top: 0.75rem;
		font-family: var(--menu-hand);
		font-size: 1.375rem;
		font-weight: 700;
		line-height: 1;
		color: var(--kh-primary);
	}

	.meals {
		flex-grow: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}

	.add-lunch {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.5rem;
	}
</style>
