/**
 * Calendar days are plain `YYYY-MM-DD` strings and months are `YYYY-MM`.
 * Arithmetic is done in UTC so the machine's time zone never shifts a day.
 */

const DAY_MS = 86_400_000;

const todayFormat = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Ho_Chi_Minh",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Today in Vietnam, whatever time zone the server or browser is in. */
export const today = (now = new Date()) => todayFormat.format(now);

export function isDay(value: string): boolean {
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		!Number.isNaN(toMs(value)) &&
		fromMs(toMs(value)) === value
	);
}

export const isMonth = (value: string) => isDay(`${value}-01`);

/** For `validateSearch` on pages that show one month. */
export const monthSearch = (
	search: Record<string, unknown>,
): { month?: string } => ({
	month:
		typeof search.month === "string" && isMonth(search.month)
			? search.month
			: undefined,
});

export const addDays = (day: string, by: number) =>
	fromMs(toMs(day) + by * DAY_MS);

/** 0 for the same day, negative when `to` is earlier. */
export const daysApart = (from: string, to: string) =>
	(toMs(to) - toMs(from)) / DAY_MS;

/** Every day from `from` to `to`, both included. */
export function daysBetween(from: string, to: string): string[] {
	const days: string[] = [];
	for (let ms = toMs(from); ms <= toMs(to); ms += DAY_MS) days.push(fromMs(ms));
	return days;
}

export function monthBounds(month: string) {
	const [year, m] = month.split("-").map(Number);
	return {
		first: `${month}-01`,
		last: fromMs(Date.UTC(year, m, 0)),
	};
}

export function shiftMonth(month: string, by: number): string {
	const [year, m] = month.split("-").map(Number);
	return fromMs(Date.UTC(year, m - 1 + by, 1)).slice(0, 7);
}

/** 0 = Monday … 6 = Sunday, the order used on Vietnamese calendars. */
export const weekdayIndex = (day: string) =>
	(new Date(toMs(day)).getUTCDay() + 6) % 7;

export const WEEKDAYS_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
export const WEEKDAYS_LONG = [
	"Thứ hai",
	"Thứ ba",
	"Thứ tư",
	"Thứ năm",
	"Thứ sáu",
	"Thứ bảy",
	"Chủ nhật",
];

export const dayOfMonth = (day: string) => Number(day.slice(8));

/** `2026-12-05` → `5/12` */
export const formatDay = (day: string) =>
	`${dayOfMonth(day)}/${Number(day.slice(5, 7))}`;

/** `Thứ bảy 26/12` */
export const describeDay = (day: string) =>
	`${WEEKDAYS_LONG[weekdayIndex(day)]} ${formatDay(day)}`;

/** Like `formatDay`, with the year when `start` is in another one: `7/1/2027` */
export const formatDayAfter = (day: string, start: string) =>
	day.slice(0, 4) === start.slice(0, 4)
		? formatDay(day)
		: `${formatDay(day)}/${day.slice(0, 4)}`;

/** `2026-12` → `Tháng 12, 2026` */
export const formatMonth = (month: string) =>
	`Tháng ${Number(month.slice(5, 7))}, ${month.slice(0, 4)}`;

/** `Ngày 5/12`, or `5/12 đến 7/12` for several days */
export const formatRange = ({ from, to }: { from: string; to: string }) =>
	from === to
		? `Ngày ${formatDay(from)}`
		: `${formatDay(from)} đến ${formatDayAfter(to, from)}`;
