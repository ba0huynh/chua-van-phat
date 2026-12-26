import { redirect } from "@tanstack/react-router";
import {
	deleteCookie,
	getCookie,
	getRequest,
	setCookie,
	setResponseStatus,
} from "@tanstack/react-start/server";
import { and, eq, gt, lt } from "drizzle-orm";

import { db } from "#/db";
import { session, user } from "#/db/schema";
import { env } from "#/env";
import { can, type Permission } from "#/lib/permissions";
import { createToken, hashToken } from "./token.server";

const DAY_MS = 86_400_000;
const LIFETIME_DAYS = 30;
/** Sessions in regular use are extended once this little time is left. */
const RENEW_BELOW_DAYS = 15;

const secure = env.APP_URL.startsWith("https://");
const COOKIE = secure ? "__Host-session" : "session";
const cookieOptions = {
	httpOnly: true,
	secure,
	sameSite: "lax",
	path: "/",
} as const;

const newExpiry = () => new Date(Date.now() + LIFETIME_DAYS * DAY_MS);

const writeCookie = (token: string) =>
	setCookie(COOKIE, token, {
		...cookieOptions,
		maxAge: LIFETIME_DAYS * 86_400,
	});

export async function startSession(userId: string) {
	const token = createToken();
	await Promise.all([
		db
			.insert(session)
			.values({ tokenHash: hashToken(token), userId, expiresAt: newExpiry() }),
		db.delete(session).where(lt(session.expiresAt, new Date())),
	]);
	writeCookie(token);
}

export async function endSession() {
	const token = getCookie(COOKIE);
	if (token) {
		await db.delete(session).where(eq(session.tokenHash, hashToken(token)));
	}
	deleteCookie(COOKIE, cookieOptions);
}

async function loadCurrentUser() {
	const token = getCookie(COOKIE);
	if (!token) return null;

	const tokenHash = hashToken(token);
	const [row] = await db
		.select({
			id: user.id,
			name: user.name,
			role: user.role,
			expiresAt: session.expiresAt,
		})
		.from(session)
		.innerJoin(user, eq(user.id, session.userId))
		.where(
			and(eq(session.tokenHash, tokenHash), gt(session.expiresAt, new Date())),
		);
	if (!row) return null;

	const { expiresAt, ...currentUser } = row;
	if (expiresAt.getTime() - Date.now() < RENEW_BELOW_DAYS * DAY_MS) {
		await db
			.update(session)
			.set({ expiresAt: newExpiry() })
			.where(eq(session.tokenHash, tokenHash));
		writeCookie(token);
	}
	return currentUser;
}

type CurrentUser = Awaited<ReturnType<typeof loadCurrentUser>>;
const usersByRequest = new WeakMap<Request, Promise<CurrentUser>>();

/**
 * Looked up once per request, however many server functions a page calls.
 * Never kept between requests, so role changes apply immediately.
 */
export function getCurrentUser() {
	const request = getRequest();
	let currentUser = usersByRequest.get(request);
	if (!currentUser) {
		currentUser = loadCurrentUser();
		usersByRequest.set(request, currentUser);
	}
	return currentUser;
}

export async function requireUser() {
	const currentUser = await getCurrentUser();
	if (!currentUser) throw redirect({ to: "/login" });
	return currentUser;
}

/**
 * Call this or requireUser first in every server function that reads or changes
 * private data. Server functions are public endpoints; route guards do not
 * protect them.
 */
export async function requirePermission(permission: Permission) {
	const currentUser = await requireUser();
	if (!can(currentUser.role, permission)) {
		setResponseStatus(403);
		throw new Error("Bạn không có quyền thực hiện việc này.");
	}
	return currentUser;
}
