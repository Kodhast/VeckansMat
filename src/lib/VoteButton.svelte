<script lang="ts" module>
	import iconsUrl from '@kodhast/web-ui/icons.svg?url';
	import { FACES, VOTES, type Vote } from './recipes.ts';

	const voteOfFace = (face: unknown): Vote | null =>
		VOTES.find((v) => FACES[v.key] === face)?.key ?? null;
</script>

<script lang="ts">
	// What the household thinks of a dish (#99, #215), with the shared vote button (web-ui kh-vote,
	// android-ui VoteButton, ADR 0029): one tap opens a small menu of three faces,
	// a tap on one votes and a tap on the chosen one takes the vote away. kh.js opens and closes
	// the menu, shows the face and tells which one was tapped.
	let {
		name,
		vote,
		onvote
	}: {
		/** The dish, for screen readers. */
		name: string;
		vote: Vote | null;
		onvote: (vote: Vote | null) => void;
	} = $props();

	const menuId = $props.id();
	let face = $derived(vote ? FACES[vote] : '');
	let label = $derived(VOTES.find((v) => v.key === vote)?.label);

	function listen(button: HTMLButtonElement) {
		const voted = (e: Event) =>
			onvote(voteOfFace((e as CustomEvent<{ vote: unknown }>).detail.vote));
		button.addEventListener('kh-vote', voted);
		return () => button.removeEventListener('kh-vote', voted);
	}
</script>

<button
	type="button"
	class="kh-icon-btn kh-vote"
	popovertarget={menuId}
	data-vote={face}
	aria-label={label ? `Röst på ${name}: ${label}. Tryck för att ändra.` : `Hur var ${name}?`}
	{@attach listen}
>
	<svg aria-hidden="true"><use href="{iconsUrl}#vote-{face || 'none'}" /></svg>
</button>
<div class="kh-menu kh-menu--icons" id={menuId} popover="" role="menu" aria-label="Röst på {name}">
	{#each VOTES as v (v.key)}
		<button
			type="button"
			class="kh-icon-btn kh-vote__choice"
			role="menuitemradio"
			aria-checked={v.key === vote}
			data-vote={FACES[v.key]}
			aria-label={v.label}
		>
			<svg aria-hidden="true"><use href="{iconsUrl}#vote-{FACES[v.key]}" /></svg>
		</button>
	{/each}
</div>
