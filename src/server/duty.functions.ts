import { createServerFn } from "@tanstack/react-start";
import { and, asc, between, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "#/db";
import { dutyRotation, dutyShift, user } from "#/db/schema";
import { isDay, isMonth, monthBounds, today } from "#/lib/dates";
import { planDays } from "#/lib/duty-plan";
import { requirePermission } from "./session.server";

const MAX_DAYS = 92;
const MAX_PEOPLE = 200;

const daySchema = z.string().refine(isDay, "Ngày không hợp lệ.");

const shiftColumns = {
	date: dutyShift.date,
	userId: dutyShift.userId,
	name: user.name,
};

export const getDutyMonth = createServerFn({ method: "GET" })
	.validator(
		z.object({ month: z.string().refine(isMonth, "Tháng không hợp lệ.") }),
	)
	.handler(async ({ data }) => {
		await requirePermission("duty:view");
		const { first, last } = monthBounds(data.month);
		return db
			.select(shiftColumns)
			.from(dutyShift)
			.innerJoin(user, eq(user.id, dutyShift.userId))
			.where(between(dutyShift.date, first, last))
			.orderBy(asc(dutyShift.date));
	});

/** Who is on duty today, and the signed-in person's days from today on. */
export const getDutySummary = createServerFn({ method: "GET" }).handler(
	async () => {
		const me = await requirePermission("duty:view");
		const now = today();
		const [onDuty, myDays] = await Promise.all([
			db
				.select(shiftColumns)
				.from(dutyShift)
				.innerJoin(user, eq(user.id, dutyShift.userId))
				.where(eq(dutyShift.date, now)),
			db
				.select({ date: dutyShift.date })
				.from(dutyShift)
				.where(and(eq(dutyShift.userId, me.id), gte(dutyShift.date, now)))
				.orderBy(asc(dutyShift.date)),
		]);
		return {
			today: now,
			onDuty: onDuty.at(0) ?? null,
			myDays: myDays.map((row) => row.date),
		};
	},
);

export const listDutyMembers = createServerFn({ method: "GET" }).handler(
	async () => {
		await requirePermission("duty:manage");
		return db
			.select({ id: user.id, name: user.name, email: user.email })
			.from(user)
			.orderBy(asc(user.name));
	},
);

export const getDutyRotation = createServerFn({ method: "GET" }).handler(
	async () => {
		await requirePermission("duty:manage");
		return db
			.select({ id: user.id, name: user.name })
			.from(dutyRotation)
			.innerJoin(user, eq(user.id, dutyRotation.userId))
			.orderBy(asc(dutyRotation.position));
	},
);

/** Replaces the whole rotation order. */
export const saveDutyRotation = createServerFn({ method: "POST" })
	.validator(
		z.object({
			userIds: z
				.array(z.uuid())
				.max(MAX_PEOPLE)
				.refine((ids) => new Set(ids).size === ids.length, "Trùng người."),
		}),
	)
	.handler(async ({ data: { userIds } }) => {
		await requirePermission("duty:manage");
		await db.transaction(async (tx) => {
			await tx.delete(dutyRotation);
			if (userIds.length > 0) {
				await tx
					.insert(dutyRotation)
					.values(userIds.map((userId, position) => ({ userId, position })));
			}
		});
	});

/** Fills a range of days with people taking turns; see DutyPlan. */
export const assignDuty = createServerFn({ method: "POST" })
	.validator(
		z
			.object({
				from: daySchema,
				to: daySchema,
				people: z.array(z.uuid()).max(MAX_PEOPLE),
				daysEach: z.number().int().min(1).max(MAX_DAYS),
			})
			.refine((v) => v.from <= v.to, "Ngày bắt đầu phải trước ngày kết thúc.")
			.refine(
				(v) => Date.parse(v.to) - Date.parse(v.from) < MAX_DAYS * 86_400_000,
				`Mỗi lần chỉ phân công tối đa ${MAX_DAYS} ngày.`,
			),
	)
	.handler(async ({ data }) => {
		await requirePermission("duty:manage");

		const days = planDays(data);
		if (days.length === 0) {
			await db
				.delete(dutyShift)
				.where(between(dutyShift.date, data.from, data.to));
			return;
		}
		await db
			.insert(dutyShift)
			.values(days.map(({ date, person }) => ({ date, userId: person })))
			.onConflictDoUpdate({
				target: dutyShift.date,
				set: { userId: sql`excluded.user_id`, updatedAt: new Date() },
			});
	});
