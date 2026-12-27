import { type AnyColumn, and, eq, exists, or, sql } from "drizzle-orm";

import { db } from "#/db";
import {
	busyDay,
	busyWeekly,
	dutyShift,
	swapOffer,
	swapRequest,
} from "#/db/schema";
import { notify, type PushMessage } from "./push.server";

// Kept apart from swap.functions.ts: even a type that mentions `db` there would
// pull the database code into the browser bundle.

/** Expected failures are returned as `error`; anything thrown is a real fault. */
export type Result = { error: string | null };
export const ok: Result = { error: null };
export const fail = (error: string): Result => ({ error });

export const CHANGED = "Yêu cầu này vừa thay đổi. Hãy xem lại.";
export const MOVED = "Lịch trực ngày này đã thay đổi, không đổi ca được nữa.";

/** Where swap notifications lead. */
export const PATH = "/swaps";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type SwapRequest = typeof swapRequest.$inferSelect;
type Step = Result & {
	/** Sent once the step is saved. */
	tell?: { userId: string } & Omit<PushMessage, "path">;
};

/**
 * Runs one step on a request, one at a time: the row stays locked until the
 * step is saved, so two people can never move it forward at once.
 */
export async function changeRequest(
	requestId: string,
	step: (tx: Tx, request: SwapRequest) => Promise<Step>,
): Promise<Result> {
	const { error, tell } = await db.transaction<Step>(async (tx) => {
		const [request] = await tx
			.select()
			.from(swapRequest)
			.where(eq(swapRequest.id, requestId))
			.for("update");
		return request ? step(tx, request) : fail(CHANGED);
	});
	if (tell) {
		const { userId, ...message } = tell;
		notify([userId], { ...message, path: PATH });
	}
	return { error };
}

/** Whether someone is busy on a day; the same rule as isBusy in lib/busy.ts. */
export function isBusyOn(userId: AnyColumn | string, day: AnyColumn | string) {
	const { startsOn, endsOn, days, skipped } = busyWeekly;
	return sql`${or(
		exists(
			db
				.select({ date: busyDay.date })
				.from(busyDay)
				.where(and(eq(busyDay.userId, userId), eq(busyDay.date, day))),
		),
		exists(
			db
				.select({ id: busyWeekly.id })
				.from(busyWeekly)
				.where(
					and(
						eq(busyWeekly.userId, userId),
						sql`${day}::date >= ${startsOn}`,
						sql`(${endsOn} is null or ${day}::date <= ${endsOn})`,
						sql`(${day}::date - ${startsOn}) % 7 < ${days}`,
						sql`${day}::date <> all(${skipped})`,
					),
				),
		),
	)}`;
}

/** Whether the requester still has the day. Also keeps it from moving. */
export async function stillOnDuty(tx: Tx, date: string, userId: string) {
	const [shift] = await tx
		.select({ userId: dutyShift.userId })
		.from(dutyShift)
		.where(and(eq(dutyShift.type, "house"), eq(dutyShift.date, date)))
		.for("update");
	return shift?.userId === userId;
}

/** What the chosen helper asked for. */
export async function chosenAmount(tx: Tx, { id, helperId }: SwapRequest) {
	if (!helperId) return 0;
	const [offer] = await tx
		.select({ amount: swapOffer.amount })
		.from(swapOffer)
		.where(and(eq(swapOffer.requestId, id), eq(swapOffer.userId, helperId)));
	return offer?.amount ?? 0;
}
