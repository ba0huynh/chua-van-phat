import { createServerFn } from "@tanstack/react-start";
import { and, asc, DrizzleQueryError, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { db } from "#/db";
import { passwordReset, swapRequest, user } from "#/db/schema";
import { ROLES } from "#/lib/permissions";
import { emailSchema, nameSchema, newPasswordSchema } from "#/lib/validation";
import { hashPassword } from "./password.server";
import { requirePermission } from "./session.server";

const roleSchema = z.enum(ROLES);

const EMAIL_TAKEN = "Email này đã có tài khoản.";

const isUniqueViolation = (error: unknown) =>
	error instanceof DrizzleQueryError &&
	(error.cause as { code?: string } | undefined)?.code === "23505";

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

export const createUser = createServerFn({ method: "POST" })
	.validator(
		z.object({
			name: nameSchema,
			email: emailSchema,
			password: newPasswordSchema,
			role: roleSchema,
		}),
	)
	.handler(async ({ data }) => {
		await requirePermission("users:manage");
		const { password, ...details } = data;
		const [created] = await db
			.insert(user)
			.values({ ...details, passwordHash: await hashPassword(password) })
			.onConflictDoNothing({ target: user.email })
			.returning({ id: user.id });
		return { error: created ? null : EMAIL_TAKEN };
	});

export const updateUser = createServerFn({ method: "POST" })
	.validator(
		z.object({ userId: z.uuid(), name: nameSchema, email: emailSchema }),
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
			.where(eq(user.id, data.userId));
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
			// Whoever had chosen them needs to choose someone else.
			await tx
				.update(swapRequest)
				.set({ status: "open", helperId: null })
				.where(
					and(
						eq(swapRequest.helperId, data.userId),
						inArray(swapRequest.status, ["accepted", "paid"]),
					),
				);
			await tx.delete(user).where(eq(user.id, data.userId));
		});
	});
