import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { useSyncExternalStore } from "react";

const COOKIE = "lunar";
const YEAR_SECONDS = 365 * 86_400;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

// A cookie, so the server already renders the page the way it was left.
const isOn = createIsomorphicFn()
	.server(() => getCookie(COOKIE) === "1")
	.client(() => document.cookie.split("; ").includes(`${COOKIE}=1`));

/** Remembers in this browser whether to show lunar dates. */
export function setLunar(on: boolean) {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is async and missing from older phones.
	document.cookie = `${COOKIE}=${on ? 1 : 0}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
	for (const listener of listeners) listener();
}

/** Whether to show lunar dates. Off until someone turns it on. */
export const useLunar = () => useSyncExternalStore(subscribe, isOn, isOn);
