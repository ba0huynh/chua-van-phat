import { createServerFn } from "@tanstack/react-start";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";

import { db } from "#/db";
import { passwordReset, session, user } from "#/db/schema";
import { env } from "#/env";
import { emailSchema, nameSchema, newPasswordSchema } from "#/lib/validation";
import { sendResetPasswordMail } from "./mail.server";
import { hashPassword, verifyNothing, verifyPassword } from "./password.server";
import { allowAttempt, clientIp } from "./rate-limit.server";
import { endSession, getCurrentUser, startSession } from "./session.server";
import { createToken, hashToken } from "./token.server";

const RESET_LINK_MINUTES = 60;
const TOO_MANY = "Bạn thử quá nhiều lần. Hãy đợi 15 phút rồi thử lại.";

/** Expected failures are returned as `error`; anything thrown is a real fault. */
type Result = { error: string | null };
const ok: Result = { error: null };
const fail = (error: string): Result => ({ error });

export const getSessionUser = createServerFn({ method: "GET" }).handler(() =>
	getCurrentUser(),
);

export const signUp = createServerFn({ method: "POST" })
	.validator(
		z.object({
			name: nameSchema,
			email: emailSchema,
			password: newPasswordSchema,
		}),
	)
	.handler(async ({ data }): Promise<Result> => {
		if (!allowAttempt(`signup:${clientIp()}`, 10, 15)) return fail(TOO_MANY);

		const [created] = await db
			.insert(user)
			.values({
				name: data.name,
				email: data.email,
				passwordHash: await hashPassword(data.password),
			})
			.onConflictDoNothing({ target: user.email })
			.returning({ id: user.id });
		if (!created) return fail("Email này đã có tài khoản.");

		await startSession(created.id);
		return ok;
	});

export const signIn = createServerFn({ method: "POST" })
	.validator(z.object({ email: emailSchema, password: z.string().max(128) }))
	.handler(async ({ data }): Promise<Result> => {
		const ip = clientIp();
		if (
			!allowAttempt(`login:${ip}`, 50, 15) ||
			!allowAttempt(`login:${ip}:${data.email}`, 10, 15)
		) {
			return fail(TOO_MANY);
		}

		const [found] = await db
			.select({ id: user.id, passwordHash: user.passwordHash })
			.from(user)
			.where(eq(user.email, data.email));
		const matches = found
			? await verifyPassword(data.password, found.passwordHash)
			: await verifyNothing(data.password);
		if (!found || !matches) return fail("Email hoặc mật khẩu không đúng.");

		await startSession(found.id);
		return ok;
	});

export const signOut = createServerFn({ method: "POST" }).handler(() =>
	endSession(),
);

async function sendResetLink(email: string) {
	const [found] = await db
		.select({ id: user.id, name: user.name, email: user.email })
		.from(user)
		.where(eq(user.email, email));
	if (!found) return;

	const token = createToken();
	const link = {
		tokenHash: hashToken(token),
		expiresAt: new Date(Date.now() + RESET_LINK_MINUTES * 60_000),
	};
	await db
		.insert(passwordReset)
		.values({ userId: found.id, ...link })
		.onConflictDoUpdate({ target: passwordReset.userId, set: link });

	const url = new URL("/reset-password", env.APP_URL);
	url.searchParams.set("token", token);
	await sendResetPasswordMail(found, url.href);
}

export const requestPasswordReset = createServerFn({ method: "POST" })
	.validator(z.object({ email: emailSchema }))
	.handler(async ({ data }): Promise<Result> => {
		if (
			!allowAttempt(`forgot:${clientIp()}`, 20, 15) ||
			!allowAttempt(`forgot:${data.email}`, 3, 15)
		) {
			return fail(TOO_MANY);
		}
		// Not awaited: the answer and its timing must be the same whether or not
		// the email has an account.
		sendResetLink(data.email).catch((error) => {
			console.error("Could not send the reset-password email:", error);
		});
		return ok;
	});

export const resetPassword = createServerFn({ method: "POST" })
	.validator(
		z.object({ token: z.string().max(100), password: newPasswordSchema }),
	)
	.handler(async ({ data }): Promise<Result> => {
		if (!allowAttempt(`reset:${clientIp()}`, 20, 15)) return fail(TOO_MANY);

		const passwordHash = await hashPassword(data.password);
		return db.transaction(async (tx) => {
			// Deleting the link while reading it means it can only be used once.
			const [link] = await tx
				.delete(passwordReset)
				.where(
					and(
						eq(passwordReset.tokenHash, hashToken(data.token)),
						gt(passwordReset.expiresAt, new Date()),
					),
				)
				.returning({ userId: passwordReset.userId });
			if (!link) return fail("Liên kết đã hết hạn hoặc đã được dùng.");

			await tx
				.update(user)
				.set({ passwordHash })
				.where(eq(user.id, link.userId));
			await tx.delete(session).where(eq(session.userId, link.userId));
			return ok;
		});
	});
