import { hold, type Fields } from './actions';
import { Answers } from './answers.svelte';
import { cleanText } from './names';
import type { ShoppingItem } from './server/db/shopping';
import { stepAmount } from './shopping';

type Edit = Partial<
	Pick<
		ShoppingItem,
		| 'text'
		| 'textBefore'
		| 'amount'
		| 'amountEdited'
		| 'amountBefore'
		| 'amountChange'
		| 'amountSuggested'
	>
>;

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
	#answers = new Answers<ShoppingItem[]>((answer, fields) =>
		answer.items ? [String(fields.weekStart), answer.items as ShoppingItem[]] : null
	);
	// Changes saved but not yet answered.
	#edits = $state<Record<number, Edit & { change: number }>>({});
	#editCount = 0;
	// Each item's latest save, which the next one waits for, so they are saved in the order made.
	#saves: Record<number, Promise<unknown>> = {};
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

	post(action: string, fields: Fields) {
		return this.#answers.post(action, { weekStart: this.data().weekStart, ...fields });
	}

	async add(text: string) {
		const { weekStart } = this.data();
		this.#adding[weekStart] = [...(this.#adding[weekStart] ?? []), text];
		await this.post('add', { text });
		const adding = this.#adding[weekStart];
		this.#adding[weekStart] = adding.toSpliced(adding.indexOf(text), 1);
	}

	/** Removes the items for good, and answers whether they were. */
	async remove(ids: number[]): Promise<boolean> {
		for (const id of ids) this.#removing[id] = true;
		const result = await this.post('remove', { id: ids });
		for (const id of ids) delete this.#removing[id];
		return result?.type === 'success';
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
		this.#change(item, { text: item.textBefore, textBefore: null }, 'resetText');
	}

	resetAmount() {
		const item = this.#closeSheet();
		if (!item) return;
		this.#change(
			item,
			{ amount: item.amountBefore, amountEdited: false, amountBefore: null, ...ASKS_NO_MORE },
			'resetAmount'
		);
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
		const { weekStart } = this.data();
		const save = (this.#saves[id] ?? Promise.resolve()).then(async () => {
			if (yields && this.#yielding[id] !== change) return;
			await this.post(action, { weekStart, id, ...fields });
		});
		this.#saves[id] = save;
		await hold(save);
		if (this.#saves[id] === save) delete this.#saves[id];
		if (this.#edits[id]?.change === change) delete this.#edits[id];
	}
}
