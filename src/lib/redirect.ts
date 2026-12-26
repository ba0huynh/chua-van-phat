/** Only allows paths on this site, so a crafted login link cannot send people elsewhere. */
export function safeRedirect(value: unknown): string | undefined {
	return typeof value === "string" && /^\/(?![/\\])/.test(value)
		? value
		: undefined;
}
