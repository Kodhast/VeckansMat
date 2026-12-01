import type { HTMLAttributes } from 'svelte/elements';

// web-ui's <kh-account-menu> (kh.js 3.9.0). Svelte sets these as attributes, since the element has
// no properties of these names. `online` ("true" or "false") is not here: Svelte takes an attribute
// that starts with "on" for an event handler, so AppHeader sets it by hand.
declare module 'svelte/elements' {
	interface SvelteHTMLElements {
		'kh-account-menu': HTMLAttributes<HTMLElement> & {
			app: string;
			name?: string;
			email?: string;
			photo?: string;
			'settings-href'?: string;
			'about-href'?: string;
			'sign-out-href'?: string;
			version?: string;
			'version-url'?: string;
			update?: string;
		};
	}
}
