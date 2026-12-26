import { createServerFn } from "@tanstack/react-start";
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";

import { db } from "#/db";
import {
	bankQr,
	busyDay,
	busyWeekly,
	passwordReset,
	pushDevice,
	session,
	swapOffer,
	swapRequest,
	user,
} from "#/db/schema";
import { ROLES } from "#/lib/permissions";
import { emailSchema, nameSchema, newPasswordSchema } from "#/lib/validation";
import { EMAIL_TAKEN, isUniqueViolation } from "./db-errors.server";
import { hashPassword } from "./password.server";
import { requirePermission } from "./session.server";

const roleSchema = z.enum(ROLES);

export const listUsers = createServerFn({ method: "GET" }).handler(async () => {
	await requirePermission("users:manage");
	return db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
		})
		.from(user)
		.orderBy(asc(user.name));
});

/** Without an account, the person can link one themselves when signing up. */
export const createUser = createServerFn({ method: "POST" })
	.validator(
		z.object({
			name: nameSchema,
			account: z
				.object({
					email: emailSchema,
					password: newPasswordSchema,
					role: roleSchema,
				})
				.nullable(),
		}),
	)
	.handler(async ({ data: { name, account } }) => {
		await requirePermission("users:manage");
		if (!account) {
			await db.insert(user).values({ name });
			return { error: null };
		}
		const { email, password, role } = account;
		const [created] = await db
			.insert(user)
			.values({ name, email, role, passwordHash: await hashPassword(password) })
			.onConflictDoNothing({ target: user.email })
			.returning({ id: user.id });
		return { error: created ? null : EMAIL_TAKEN };
	});

export const updateUser = createServerFn({ method: "POST" })
	.validator(
		z.object({
			userId: z.uuid(),
			name: nameSchema,
			/** Null for someone without an account. */
			email: emailSchema.nullable(),
		}),
	)
	.handler(async ({ data: { userId, name, email } }) => {
		await requirePermission("users:manage");
		try {
			return await db.transaction(async (tx) => {
				const [before] = await tx
					.select({ email: user.email })
					.from(user)
					.where(eq(user.id, userId))
					.for("update");
				if (!before) return { error: "Thành viên này đã bị xóa." };
				if ((before.email === null) !== (email === null)) {
					return {
						error: "Tài khoản của người này vừa thay đổi. Hãy thử lại.",
					};
				}

				await tx.update(user).set({ name, email }).where(eq(user.id, userId));
				if (before.email !== email) {
					// A reset link already sent to the old address must stop working.
					await tx
						.delete(passwordReset)
						.where(eq(passwordReset.userId, userId));
				}
				return { error: null };
			});
		} catch (error) {
			if (isUniqueViolation(error)) return { error: EMAIL_TAKEN };
			throw error;
		}
	});

// Nobody can demote or delete themselves, so there is always an admin left.

export const setUserRole = createServerFn({ method: "POST" })
	.validator(z.object({ userId: z.uuid(), role: roleSchema }))
	.handler(async ({ data }) => {
		const me = await requirePermission("users:manage");
		if (data.userId === me.id) {
			throw new Error("Bạn không thể đổi vai trò của chính mình.");
		}
		await db
			.update(user)
			.set({ role: data.role })
			.where(and(eq(user.id, data.userId), isNotNull(user.email)));
	});

/** Whoever had chosen this person to take their day must choose someone else. */
const reopenSwapsHelpedBy = (on: Pick<typeof db, "update">, userId: string) =>
	on
		.update(swapRequest)
		.set({ status: "open", helperId: null })
		.where(
			and(
				eq(swapRequest.helperId, userId),
				inArray(swapRequest.status, ["accepted", "paid"]),
			),
		);

/**
 * For when the wrong person signed up under a name. The name and duty days
 * stay; everything that belongs to the account goes, the bank QR included.
 */
export const unlinkUser = createServerFn({ method: "POST" })
	.validator(z.object({ userId: z.uuid() }))
	.handler(async ({ data: { userId } }) => {
		const me = await requirePermission("users:manage");
		if (userId === me.id) {
			throw new Error("Bạn không thể gỡ tài khoản của chính mình.");
		}
		await db.transaction(async (tx) => {
			await tx
				.update(user)
				.set({ email: null, passwordHash: null, role: "user" })
				.where(eq(user.id, userId));
			await reopenSwapsHelpedBy(tx, userId);
			await tx
				.update(swapRequest)
				.set({ status: "cancelled" })
				.where(
					and(
						eq(swapRequest.requesterId, userId),
						inArray(swapRequest.status, ["open", "accepted", "paid"]),
					),
				);
			await tx.delete(swapOffer).where(eq(swapOffer.userId, userId));
			await tx.delete(session).where(eq(session.userId, userId));
			await tx.delete(passwordReset).where(eq(passwordReset.userId, userId));
			await tx.delete(pushDevice).where(eq(pushDevice.userId, userId));
			await tx.delete(bankQr).where(eq(bankQr.userId, userId));
			await tx.delete(busyDay).where(eq(busyDay.userId, userId));
			await tx.delete(busyWeekly).where(eq(busyWeekly.userId, userId));
		});
	});

/** Also removes the person's sessions and duty days. */
export const deleteUser = createServerFn({ method: "POST" })
	.validator(z.object({ userId: z.uuid() }))
	.handler(async ({ data }) => {
		const me = await requirePermission("users:manage");
		if (data.userId === me.id) {
			throw new Error("Bạn không thể xóa chính mình.");
		}
		await db.transaction(async (tx) => {
			await reopenSwapsHelpedBy(tx, data.userId);
			await tx.delete(user).where(eq(user.id, data.userId));
		});
	});
