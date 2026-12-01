import { env } from 'cloudflare:workers';
import { setRecipeVote } from '#lib/server/db/recipes.ts';
import { formVoteOf } from '#lib/server/forms.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	vote: async ({ request, params }) => {
		const vote = formVoteOf(await request.formData());
		await setRecipeVote(env.DB, Number(params.id), vote);
		return { vote };
	}
};
