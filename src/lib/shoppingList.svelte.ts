import type { ActionResult } from '$app/forms';
import { resolve } from '$app/paths';
import { hold, postAction, putAway, type Fields } from './actions';
import { Answers } from './answers.svelte';
import { cleanText } from './names';
import type { ShoppingItem } from './server/db/shopping';
import { stepAmount } from './shopping';

type Edit = Partial<
	Pick<
		ShoppingItem,
		| 'checked'
		| 'text'
		| 'textBefore'
		| 'amount'
		| 'amountEdited'
		| 'amountBefore'
		| 'amountChange'
		| 'amountSuggested'
	>
>;

// The page whose actions save the list, whichever page shows it: while going back the address is
// already another page's.
const HANDLA = resolve('/handla');

// The dishes changed since the item was changed by hand (#197): an amount chosen now asks no more.
const ASKS_NO_MORE = { amountChange: null, amountSuggested: null };

/** The text as it will be saved; the one before is kept until the text is that again. */
function textEdit(item: ShoppingItem, text: string): Edit {
	const before = item.textBefore ?? item.text;
	return { text, textBefore: item.origin !== 'hand' && text !== before ? before : null };
}

/** The same for the amount; empty is no amount. */
function amountEdit(item: ShoppingItem, amount: string): Edit {
	const before = item.amountEdited ? item.amountBefore : item.amount;
	const changed = item.origin !== 'hand' && amount !== (before ?? '');
	return {
		amount: amount || null,
		amountEdited: changed,
		amountBefore: changed ? before : null,
		...ASKS_NO_MORE
	};
}

/**
 * A week's shopping list as a page shows it, with what is changed on it: each change shows at
 * once and is saved in the background, and the answer is the list, so the page is not loaded
 * again (ADR 0016). Shared by Handla and the review before the list is sent (#256). Made while
 * the page's component is set up.
 */
export class ShoppingList {
	// The list as the latest change answered with it, per week.
	#answers = new Answers<ShoppingItem[]>(
		(answer, fields) =>
			answer.items ? [String(fields.weekStart), answer.items as ShoppingItem[]] : null,
		HANDLA
	);
	// Changes saved but not yet answered.
	#edits = $state<Record<number, Edit & { change: number }>>({});
	#editCount = 0;
	// Every save so far, which the next one waits for. Saved one at a time, in the order made, each
	// answer has every change before it, so none is shown as it was before. When the app is put
	// away all are sent at once, or those still waiting could be lost.
	#latest: Promise<unknown> = Promise.resolve();
	#saving = 0;
	#failures = 0;
	// Items written in but not yet saved, per week.
	#adding = $state<Record<string, string[]>>({});
	// Items removed, hidden until the server has answered.
	#removing = $state<Record<number, boolean>>({});
	/** The item the sheet changes, and the field it opens at. */
	editing = $state<{ item: ShoppingItem; focus: 'text' | 'amount' } | null>(null);

	constructor(private data: () => { weekStart: string; items: ShoppingItem[] }) {
		$effect.pre(() => {
			data();
			this.#answers.clear();
		});
	}

	/** The items as they will be once every change is saved. */
	items = $derived.by(() => {
		const { weekStart, items } = this.data();
		return (this.#answers.of(weekStart) ?? items)
			.filter((item) => !this.#removing[item.id])
			.map((item) => {
				const edit = this.#edits[item.id];
				return edit ? { ...item, ...edit } : item;
			});
	});
	/** The texts of items not yet saved. */
	adding = $derived.by(() => this.#adding[this.data().weekStart] ?? []);

	/** Whether something could not be saved since the page loaded. */
	get failed() {
		return this.#answers.failed;
	}

	/** Saves a change, after those made before it. `unless` leaves it out if it is true by then. */
	#post(action: string, fields: Fields, unless = () => false): Promise<ActionResult | null> {
		const { weekStart } = this.data();
		const save = Promise.race([this.#latest, putAway()]).then(async () => {
			if (unless()) return null;
			const result = await this.#answers.post(action, { weekStart, ...fields });
			if (result?.type !== 'success') this.#failures++;
			return result;
		});
		this.#saving++;
		// Only that they are done is kept, not the lists they were answered with.
		this.#latest = Promise.all([this.#latest, save]).then(() => {
			this.#saving--;
		});
		return hold(save);
	}

	/** Whether a change of this list waits to be saved. A list being made is not one. */
	get saving() {
		return this.#saving > 0;
	}

	/** Waits until every change is saved, and answers whether all of them were. */
	async settled(): Promise<boolean> {
		const before = this.#failures;
		let latest;
		do await (latest = this.#latest);
		while (latest !== this.#latest);
		return this.#failures === before;
	}

	/**
	 * Has Claude make the list, which takes a while, so no change waits for it. It waits for those
	 * made before it, as an item not yet saved as ticked off would be taken for one still to buy,
	 * and is not made when one of them could not be saved.
	 */
	async make() {
		const { weekStart } = this.data();
		// What failed before is tried again, or shows as it is once the page loads.
		this.#answers.failed = false;
		if (!(await this.settled())) return null;
		const result = await postAction('make', { weekStart }, HANDLA);
		if (!result || result.type === 'error') this.#answers.failed = true;
		return result;
	}

	async add(text: string) {
		const { weekStart } = this.data();
		this.#adding[weekStart] = [...(this.#adding[weekStart] ?? []), text];
		await this.#post('add', { text });
		const adding = this.#adding[weekStart];
		this.#adding[weekStart] = adding.toSpliced(adding.indexOf(text), 1);
	}

	/** Removes the items for good. */
	async remove(ids: number[]) {
		for (const id of ids) this.#removing[id] = true;
		await this.#post('remove', { id: ids });
		for (const id of ids) delete this.#removing[id];
	}

	/** Puts the item in the basket, or takes it out. */
	async check(item: ShoppingItem, checked: boolean) {
		await this.#change(item, { checked }, 'check', { checked: String(checked) });
	}

	/** One step more or less. Of many quick taps only the last amount needs to be saved. */
	step(item: ShoppingItem, direction: 1 | -1) {
		const amount = stepAmount(item.amount ?? '', direction);
		if (amount === (item.amount ?? '')) return;
		this.#change(item, amountEdit(item, amount), 'edit', { amount }, true);
	}

	/** Saves what the sheet was changed to; what is as it was is not sent. */
	save(text: string, amount: string) {
		const item = this.#closeSheet();
		if (!item) return;
		const newText = cleanText(text);
		const newAmount = cleanText(amount);
		const textChanged = !!newText && newText !== item.text;
		const amountChanged = newAmount !== (item.amount ?? '');
		if (!textChanged && !amountChanged) return;
		this.#change(
			item,
			{
				...(textChanged && textEdit(item, newText)),
				...(amountChanged && amountEdit(item, newAmount))
			},
			'edit',
			{ ...(textChanged && { text: newText }), ...(amountChanged && { amount: newAmount }) }
		);
	}

	resetText() {
		const item = this.#closeSheet();
		if (!item?.textBefore) return;
		this.#change(item, textEdit(item, item.textBefore), 'resetText');
	}

	resetAmount() {
		const item = this.#closeSheet();
		if (!item) return;
		this.#change(item, amountEdit(item, item.amountBefore ?? ''), 'resetAmount');
	}

	/** Keeps the amount changed by hand after the dishes changed. */
	keepAmount() {
		const item = this.#closeSheet();
		if (item) this.#change(item, ASKS_NO_MORE, 'keepAmount');
	}

	/** Takes what Claude counts now instead. */
	takeSuggested() {
		const item = this.#closeSheet();
		if (!item?.amountSuggested) return;
		const amount = { amount: item.amountSuggested, amountEdited: false, amountBefore: null };
		this.#change(item, { ...amount, ...ASKS_NO_MORE }, 'takeSuggested');
	}

	#closeSheet() {
		const item = this.editing?.item;
		this.editing = null;
		return item;
	}

	// Shown at once as it will be saved, until the server answers with the list. A newer change to
	// the same item stays until its own answer comes. A save that `yields` is left out when a newer
	// one of the same kind already waits behind it.
	#yielding: Record<number, number> = {};
	async #change(
		item: ShoppingItem,
		edit: Edit,
		action: string,
		fields: Fields = {},
		yields = false
	) {
		const { id } = item;
		const change = ++this.#editCount;
		this.#edits[id] = { ...this.#edits[id], ...edit, change };
		if (yields) this.#yielding[id] = change;
		await this.#post(action, { id, ...fields }, () => yields && this.#yielding[id] !== change);
		if (this.#edits[id]?.change === change) delete this.#edits[id];
	}
}
