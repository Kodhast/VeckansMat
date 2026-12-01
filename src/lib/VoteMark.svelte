<script lang="ts">
	import iconsUrl from '@kodhast/web-ui/icons.svg?url';
	import { FACES, VOTES, type Vote } from './recipes.ts';

	// The face of a vote without the button, for lists (web-ui kh-vote-mark, #215).
	let { vote }: { vote: Vote } = $props();
</script>

<span
	class="kh-vote-mark"
	role="img"
	data-vote={FACES[vote]}
	aria-label={VOTES.find((v) => v.key === vote)?.label}
>
	<svg aria-hidden="true"><use href="{iconsUrl}#vote-{FACES[vote]}" /></svg>
</span>
