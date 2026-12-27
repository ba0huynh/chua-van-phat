import { and, eq, exists } from "drizzle-orm";

import { db } from "#/db";
import { dutyReminder, dutyShift, pushDevice } from "#/db/schema";
import { addDays, describeDay, today } from "#/lib/dates";
import { DEFAULT_DUTY_TYPE, DUTY_TYPE_INFO } from "#/lib/duty";
import { sendPush } from "./push.server";

/**
 * When to remind, in Vietnamese hours. Each window stays open for a while so
 * that a restart, or a change to the roster, does not lose the reminder.
 */
const REMINDERS = [
	{
		kind: "evening-before",
		from: 18,
		until: 22,
		daysAhead: 1,
		prefix: "Ngày mai bạn",
	},
	{
		kind: "morning",
		from: 6,
		until: 12,
		daysAhead: 0,
		prefix: "Hôm nay bạn",
	},
] as const;

const hourFormat = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Asia/Ho_Chi_Minh",
	hour: "2-digit",
	hourCycle: "h23",
});

/** Reminds whoever is on duty for each duty type, once, if it is time to. */
export async function sendDueReminders(now = new Date()) {
	const hour = Number(hourFormat.format(now));
	const due = REMINDERS.find(({ from, until }) => hour >= from && hour < until);
	if (!due) return;

	const date = addDays(today(now), due.daysAhead);
	const shifts = await db
		.select({ type: dutyShift.type, userId: dutyShift.userId })
		.from(dutyShift)
		.where(
			and(
				eq(dutyShift.date, date),
				exists(
					db
						.select({ token: pushDevice.token })
						.from(pushDevice)
						.where(eq(pushDevice.userId, dutyShift.userId)),
				),
			),
		);
	if (shifts.length === 0) return;

	let failure: unknown;
	for (const shift of shifts) {
		// Recorded before sending, so that two servers never both send it.
		const reminder = {
			type: shift.type,
			date,
			kind: due.kind,
			userId: shift.userId,
		};
		const [claimed] = await db
			.insert(dutyReminder)
			.values(reminder)
			.onConflictDoNothing()
			.returning();
		if (!claimed) continue;

		const { action } = DUTY_TYPE_INFO[shift.type];
		const path =
			shift.type === DEFAULT_DUTY_TYPE ? "/duty" : `/duty?type=${shift.type}`;
		try {
			await sendPush([shift.userId], {
				title: `${due.prefix} ${action}`,
				body: describeDay(date),
				path,
			});
		} catch (error) {
			// Forget it, so that the next check tries again.
			await db
				.delete(dutyReminder)
				.where(
					and(
						eq(dutyReminder.type, shift.type),
						eq(dutyReminder.date, date),
						eq(dutyReminder.kind, due.kind),
						eq(dutyReminder.userId, shift.userId),
					),
				);
			failure ??= error;
		}
	}
	if (failure) throw failure;
}
