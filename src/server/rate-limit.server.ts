import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";

/**
 * Fixed-window counters in memory. This assumes one running container; with
 * several replicas, move the counters to a shared store.
 */
const windows = new Map<string, { count: number; resetAt: number }>();

/** Counts one attempt and returns false once `max` is exceeded. */
export function allowAttempt(key: string, max: number, windowMinutes: number) {
	const now = Date.now();
	if (windows.size > 10_000) {
		for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
	}
	const current = windows.get(key);
	if (!current || current.resetAt <= now) {
		windows.set(key, { count: 1, resetAt: now + windowMinutes * 60_000 });
		return true;
	}
	current.count += 1;
	return current.count <= max;
}

/**
 * The last X-Forwarded-For entry is the one added by our own proxy (Traefik on
 * Dokploy). Earlier entries come from the client and can be forged.
 */
export const clientIp = () =>
	getRequestHeader("x-forwarded-for")?.split(",").at(-1)?.trim() ||
	getRequestIP() ||
	"unknown";
