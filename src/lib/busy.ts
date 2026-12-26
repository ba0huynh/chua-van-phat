import {
	addDays,
	daysBetween,
	formatDayAfter,
	WEEKDAYS_LONG,
	weekdayIndex,
} from "./dates";

/** Days busy every week. Whatever is shorter than a week can repeat. */
export interface BusyWeekly {
	startsOn: string;
	/** How many days in a row each week, 1 to 7. */
	days: number;
	/** The last day it can fall on; null goes on forever. */
	endsOn: string | null;
	/** Days taken out again, one at a time. */
	skipped: string[];
}

export interface Busy {
	/** Days that do not repeat. */
	days: string[];
	weekly: BusyWeekly[];
}

type Range = { from: string; to: string };

/** Which days of a repeating one to remove: only these, from here on, or all. */
export const REMOVE_SCOPES = ["these", "later", "all"] as const;
export type RemoveScope = (typeof REMOVE_SCOPES)[number];

export type BusyChange = Range &
	(
		| { type: "add"; repeat: { endsOn: string | null } | null }
		| { type: "remove"; scope: RemoveScope }
	);

export const MAX_REPEATS = 500;

// The database applies this same rule in isBusyOn, in swap.server.ts.
export const recursOn = (weekly: BusyWeekly, day: string) =>
	day >= weekly.startsOn &&
	(weekly.endsOn === null || day <= weekly.endsOn) &&
	(weekdayIndex(day) - weekdayIndex(weekly.startsOn) + 7) % 7 < weekly.days &&
	!weekly.skipped.includes(day);

export const isBusy = (busy: Busy, day: string) =>
	busy.days.includes(day) ||
	busy.weekly.some((weekly) => recursOn(weekly, day));

export const recursWithin = (weekly: BusyWeekly, { from, to }: Range) =>
	daysBetween(from, to).some((day) => recursOn(weekly, day));

export const newWeekly = (
	{ from, to }: Range,
	endsOn: string | null,
): BusyWeekly => ({
	startsOn: from,
	days: daysBetween(from, to).length,
	endsOn,
	skipped: [],
});

/** What is left of a repeating one after removing days; null if nothing is. */
export function removeFromWeekly<Weekly extends BusyWeekly>(
	weekly: Weekly,
	range: Range,
	scope: RemoveScope,
): Weekly | null {
	if (scope === "these") {
		const days = daysBetween(range.from, range.to);
		return {
			...weekly,
			skipped: [
				...weekly.skipped,
				...days.filter((day) => recursOn(weekly, day)),
			],
		};
	}
	if (scope === "all" || range.from <= weekly.startsOn) return null;
	return { ...weekly, endsOn: addDays(range.from, -1) };
}

/** Shows a change before it is saved; setBusyDays does the same for real. */
export function applyBusyChange(busy: Busy, change: BusyChange): Busy {
	const range = daysBetween(change.from, change.to);
	if (change.type === "remove") {
		return {
			days: busy.days.filter((day) => !range.includes(day)),
			weekly: busy.weekly.flatMap((weekly) =>
				recursWithin(weekly, change)
					? (removeFromWeekly(weekly, change, change.scope) ?? [])
					: weekly,
			),
		};
	}
	if (!change.repeat) {
		const added = range.filter((day) => !isBusy(busy, day));
		return { ...busy, days: [...busy.days, ...added] };
	}
	const weekly = newWeekly(change, change.repeat.endsOn);
	return {
		// Days it covers now belong to it, so removing it frees them too.
		days: busy.days.filter((day) => !recursOn(weekly, day)),
		weekly: [...busy.weekly, weekly],
	};
}

/** `thứ bảy hằng tuần`, `thứ hai đến thứ tư hằng tuần` or `mỗi ngày` */
export function describeWeekly({
	startsOn,
	days,
}: Pick<BusyWeekly, "startsOn" | "days">) {
	const weekday = (day: string) =>
		WEEKDAYS_LONG[weekdayIndex(day)].toLowerCase();
	if (days === 7) return "mỗi ngày";
	const last = days > 1 ? ` đến ${weekday(addDays(startsOn, days - 1))}` : "";
	return `${weekday(startsOn)}${last} hằng tuần`;
}

/** `đến hết 27/2/2027` or `không có ngày kết thúc` */
export const describeEnd = (endsOn: string | null, start: string) =>
	endsOn === null
		? "không có ngày kết thúc"
		: `đến hết ${formatDayAfter(endsOn, start)}`;
