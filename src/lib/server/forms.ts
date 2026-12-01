import { error } from '@sveltejs/kit';
import { voteOf, type Vote } from '../recipes';
import { isWeekStart } from '../weeks';

/** The week a form is about, given by its Monday. */
export function weekOf(form: FormData): string {
	const weekStart = String(form.get('weekStart') ?? '');
	if (!isWeekStart(weekStart)) error(400, 'Okänd vecka');
	return weekStart;
}

/** The vote a form gives, where an empty one takes the vote away (#215). */
export function formVoteOf(form: FormData): Vote | null {
	const value = form.get('vote');
	const vote = voteOf(value);
	if (!vote && value !== '') error(400, 'Okänd röst');
	return vote;
}

/** The dish and the vote a form gives it. */
export function recipeVoteOf(form: FormData): { recipeId: number; vote: Vote | null } {
	const recipeId = Number(form.get('recipeId'));
	if (!(Number.isInteger(recipeId) && recipeId > 0)) error(400, 'Okänd rätt');
	return { recipeId, vote: formVoteOf(form) };
}
