// A newer version of the app than the one this page loaded, found by web-ui's <kh-account-menu>
// (it asks version.json and announces `kh-update`, once per version). Kept here so the snackbar in
// the layout and the row in Om read the same answer, also on a view without the header.
export const appUpdate = $state<{ version: string | null }>({ version: null });

/** Remembers the version a `kh-update` event announces. */
export function listenForUpdate(): () => void {
	const onUpdate = (event: Event) => {
		const { version } = (event as CustomEvent<{ version?: string }>).detail ?? {};
		if (version) appUpdate.version = version;
	};
	document.addEventListener('kh-update', onUpdate);
	return () => document.removeEventListener('kh-update', onUpdate);
}
