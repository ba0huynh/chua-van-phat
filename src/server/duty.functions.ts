import { createServerFn } from "@tanstack/react-start";
import { and, asc, between, eq, gte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import { db } from "#/db";
import { dutyRotation, dutyShift, user } from "#/db/schema";
import { isDay, isMonth, monthBounds, today } from "#/lib/dates";
import {
	DEFAULT_DUTY_TYPE,
	DUTY_TYPE_INFO,
	DUTY_TYPES,
	type DutyType,
} from "#/lib/duty";
import {
	extendTurn,
	MAX_EXTEND_DAYS,
	MAX_GAP_DAYS,
	MAX_PLAN_DAYS,
	planDays,
} from "#/lib/duty-plan";
import { getCurrentUser, requirePermission } from "./session.server";

const MAX_PEOPLE = 200;

const daySchema = z.string().refine(isDay, "Ngày không hợp lệ.");
const dutyTypeSchema = z.enum(DUTY_TYPES);

function selectShifts() {
	// In here, because top-level calls would end up in the browser bundle.
	const previous = alias(user, "previous");
	return db
		.select({
			date: dutyShift.date,
			userId: dutyShift.userId,
			name: user.name,
			/** Who swapped this day away, if anyone. */
			previousName: previous.name,
		})
		.from(dutyShift)
		.innerJoin(user, eq(user.id, dutyShift.userId))
		.leftJoin(previous, eq(previous.id, dutyShift.swappedFromId));
}

// These two are public: the calendar can be seen without signing in.

export const getDutyMonth = createServerFn({ method: "GET" })
	.validator(
		z.object({
			month: z.string().refine(isMonth, "Tháng không hợp lệ."),
			type: dutyTypeSchema.default(DEFAULT_DUTY_TYPE),
		}),
	)
	.handler(async ({ data }) => {
		const { first, last } = monthBounds(data.month);
		return selectShifts()
			.where(
				and(
					eq(dutyShift.type, data.type),
					between(dutyShift.date, first, last),
				),
			)
			.orderBy(asc(dutyShift.date));
	});

/** Who is on duty today, and the signed-in person's days from today on. */
export const getDutySummary = createServerFn({ method: "GET" })
	.validator(z.object({ type: dutyTypeSchema.default(DEFAULT_DUTY_TYPE) }))
	.handler(async ({ data }) => {
		const me = await getCurrentUser();
		const now = today();
		const [onDuty, myDays] = await Promise.all([
			selectShifts().where(
				and(eq(dutyShift.type, data.type), eq(dutyShift.date, now)),
			),
			me
				? db
						.select({ date: dutyShift.date })
						.from(dutyShift)
						.where(
							and(
								eq(dutyShift.type, data.type),
								eq(dutyShift.userId, me.id),
								gte(dutyShift.date, now),
							),
						)
						.orderBy(asc(dutyShift.date))
				: [],
		]);
		return {
			today: now,
			onDuty: onDuty.at(0) ?? null,
			myDays: myDays.map((row) => row.date),
		};
	});

export const listDutyMembers = createServerFn({ method: "GET" }).handler(
	async () => {
		await requirePermission("duty:manage");
		return db
			.select({ id: user.id, name: user.name, email: user.email })
			.from(user)
			.orderBy(asc(user.name));
	},
);

export const getDutyRotation = createServerFn({ method: "GET" })
	.validator(z.object({ type: dutyTypeSchema.default(DEFAULT_DUTY_TYPE) }))
	.handler(async ({ data }) => {
		await requirePermission("duty:manage");
		return db
			.select({ id: user.id, name: user.name })
			.from(dutyRotation)
			.innerJoin(user, eq(user.id, dutyRotation.userId))
			.where(eq(dutyRotation.type, data.type))
			.orderBy(asc(dutyRotation.position));
	});

/** Replaces the whole rotation order for one duty type. */
export const saveDutyRotation = createServerFn({ method: "POST" })
	.validator(
		z.object({
			type: dutyTypeSchema.default(DEFAULT_DUTY_TYPE),
			userIds: z
				.array(z.uuid())
				.max(MAX_PEOPLE)
				.refine((ids) => new Set(ids).size === ids.length, "Trùng người."),
		}),
	)
	.handler(async ({ data: { type, userIds } }) => {
		await requirePermission("duty:manage");
		await db.transaction(async (tx) => {
			await tx.delete(dutyRotation).where(eq(dutyRotation.type, type));
			if (userIds.length > 0) {
				await tx
					.insert(dutyRotation)
					.values(
						userIds.map((userId, position) => ({ type, userId, position })),
					);
			}
		});
	});

/** Puts people on duty on these days, replacing whoever was there. */
const writeShifts = (
	on: Pick<typeof db, "insert">,
	days: {
		type: DutyType;
		date: string;
		userId: string;
		swappedFromId?: string | null;
	}[],
) =>
	on
		.insert(dutyShift)
		.values(days)
		.onConflictDoUpdate({
			target: [dutyShift.type, dutyShift.date],
			set: {
				userId: sql`excluded.user_id`,
				swappedFromId: sql`excluded.swapped_from_id`,
				updatedAt: new Date(),
			},
		});

/** Fills a range of days with people taking turns; see DutyPlan. */
export const assignDuty = createServerFn({ method: "POST" })
	.validator(
		z
			.object({
				type: dutyTypeSchema.default(DEFAULT_DUTY_TYPE),
				from: daySchema,
				to: daySchema,
				people: z.array(z.uuid()).max(MAX_PEOPLE),
				gap: z.number().int().min(0).max(MAX_GAP_DAYS).default(0),
			})
			.refine((v) => v.from <= v.to, "Ngày bắt đầu phải trước ngày kết thúc.")
			.refine(
				(v) =>
					Date.parse(v.to) - Date.parse(v.from) < MAX_PLAN_DAYS * 86_400_000,
				`Mỗi lần chỉ phân công tối đa ${MAX_PLAN_DAYS} ngày.`,
			)
			.refine(
				(v) => v.gap === 0 || DUTY_TYPE_INFO[v.type].hasGap,
				"Loại công việc này không hỗ trợ khoảng cách ngày.",
			),
	)
	.handler(async ({ data }) => {
		await requirePermission("duty:manage");

		const days = planDays(data);
		await db.transaction(async (tx) => {
			await tx
				.delete(dutyShift)
				.where(
					and(
						eq(dutyShift.type, data.type),
						between(dutyShift.date, data.from, data.to),
					),
				);
			if (days.length > 0) {
				await writeShifts(
					tx,
					days.map(({ date, person }) => ({
						type: data.type,
						date,
						userId: person,
					})),
				);
			}
		});
	});

/** Gives someone more days and moves the turns after them; see extendTurn. */
export const extendDuty = createServerFn({ method: "POST" })
	.validator(
		z.object({
			type: dutyTypeSchema.default(DEFAULT_DUTY_TYPE),
			date: daySchema,
			/** Who the admin saw on that day. */
			userId: z.uuid(),
			days: z.number().int().min(1).max(MAX_EXTEND_DAYS),
		}),
	)
	.handler(async ({ data }) => {
		await requirePermission("duty:manage");
		await db.transaction(async (tx) => {
			// Every later day may move, so no other change may land in between.
			await tx.execute(
				sql`lock table ${dutyShift} in share row exclusive mode`,
			);
			const rows = await tx
				.select({
					date: dutyShift.date,
					userId: dutyShift.userId,
					swappedFromId: dutyShift.swappedFromId,
				})
				.from(dutyShift)
				.where(
					and(eq(dutyShift.type, data.type), gte(dutyShift.date, data.date)),
				);
			const roster = new Map(rows.map((row) => [row.date, row]));
			if (roster.get(data.date)?.userId !== data.userId) {
				throw new Error("Ngày này đã được phân công cho người khác.");
			}
			const { type, date, days, userId } = data;
			const person = { date, userId, swappedFromId: null };
			await writeShifts(
				tx,
				extendTurn(roster, { date, days, person }).map((moved) => ({
					...moved.person,
					type,
					date: moved.date,
				})),
			);
		});
	});
