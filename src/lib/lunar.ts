import { formatDay, WEEKDAYS_LONG, weekdayIndex } from "./dates";

/**
 * Âm lịch, the Vietnamese lunar calendar, using Hồ Ngọc Đức's method
 * (https://www.informatik.uni-leipzig.de/~duc/amlich/).
 *
 * The Chinese calendar built into browsers is not a substitute: it is worked
 * out for Beijing's time zone, so some months, Tết 2030 included, start on a
 * different day.
 */

export interface LunarDate {
	day: number;
	month: number;
	/** A repeated month (tháng nhuận). */
	leap: boolean;
	year: number;
}

const TIME_ZONE = 7 / 24;
const LUNAR_MONTH_DAYS = 29.530588853;
/** The new moon of 1 January 1900, from which months are counted. */
const FIRST_NEW_MOON = 2415021.076998695;

const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180);

const julianDay = (day: string) =>
	Date.parse(`${day}T00:00:00Z`) / 86_400_000 + 2440588;

/** The day, in Vietnam, of the k-th new moon. */
function newMoon(k: number) {
	const t = k / 1236.85;
	const t2 = t * t;
	const t3 = t2 * t;
	const mean =
		2415020.75933 +
		29.53058868 * k +
		0.0001178 * t2 -
		0.000000155 * t3 +
		0.00033 * sin(166.56 + 132.87 * t - 0.009173 * t2);
	const sun = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3;
	const moon = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3;
	const node = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3;
	const correction =
		(0.1734 - 0.000393 * t) * sin(sun) +
		0.0021 * sin(2 * sun) -
		0.4068 * sin(moon) +
		0.0161 * sin(2 * moon) -
		0.0004 * sin(3 * moon) +
		0.0104 * sin(2 * node) -
		0.0051 * sin(sun + moon) -
		0.0074 * sin(sun - moon) +
		0.0004 * sin(2 * node + sun) -
		0.0004 * sin(2 * node - sun) -
		0.0006 * sin(2 * node + moon) +
		0.001 * sin(2 * node - moon) +
		0.0005 * sin(2 * moon + sun);
	const clockDrift = -0.000278 + 0.000265 * t + 0.000262 * t2;
	return Math.floor(mean + correction - clockDrift + 0.5 + TIME_ZONE);
}

/** Which twelfth of its yearly path the sun is in as the day starts, 0 to 11. */
function sunSector(julian: number) {
	const t = (julian - 2451545.5 - TIME_ZONE) / 36525;
	const t2 = t * t;
	const anomaly =
		357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t2 * t;
	const longitude =
		280.46645 +
		36000.76983 * t +
		0.0003032 * t2 +
		(1.9146 - 0.004817 * t - 0.000014 * t2) * sin(anomaly) +
		(0.019993 - 0.000101 * t) * sin(2 * anomaly) +
		0.00029 * sin(3 * anomaly);
	return Math.floor((((longitude % 360) + 360) % 360) / 30);
}

/** First day of lunar month 11, the month that holds the winter solstice. */
function month11(year: number) {
	const yearEnd = julianDay(`${String(year).padStart(4, "0")}-12-31`);
	const k = Math.floor((yearEnd - 2415021) / LUNAR_MONTH_DAYS);
	const start = newMoon(k);
	return sunSector(start) >= 9 ? newMoon(k - 1) : start;
}

/** How many months after month 11 the leap month comes, in a leap year. */
function leapOffset(start: number) {
	const k = Math.floor((start - FIRST_NEW_MOON) / LUNAR_MONTH_DAYS + 0.5);
	// The leap month is the first one in which the sun stays in one sector.
	let offset = 1;
	while (
		offset < 13 &&
		sunSector(newMoon(k + offset)) !== sunSector(newMoon(k + offset + 1))
	) {
		offset++;
	}
	return offset;
}

export function toLunar(date: string): LunarDate {
	const julian = julianDay(date);
	const solarYear = Number(date.slice(0, 4));

	// Real months vary around the average, so the estimate can be one too late.
	let k = Math.floor((julian - FIRST_NEW_MOON) / LUNAR_MONTH_DAYS) + 1;
	while (newMoon(k) > julian) k--;
	const monthStart = newMoon(k);

	// The lunar months are numbered from the month 11 at or before this one.
	const thisYears = month11(solarYear);
	const past = thisYears <= monthStart;
	const start = past ? thisYears : month11(solarYear - 1);
	const end = past ? month11(solarYear + 1) : thisYears;

	const monthsIn = Math.floor((monthStart - start) / 29);
	const leapAt = end - start > 365 ? leapOffset(start) : Infinity;
	const index = monthsIn >= leapAt ? monthsIn - 1 : monthsIn;

	return {
		day: julian - monthStart + 1,
		month: ((index + 10) % 12) + 1,
		leap: monthsIn === leapAt,
		// Months 11 and 12 still belong to the year before.
		year: (past ? solarYear : solarYear - 1) + (index >= 2 ? 1 : 0),
	};
}

/** The first three days of the year. */
export const isTet = ({ day, month, leap }: LunarDate) =>
	month === 1 && !leap && day <= 3;

/** Mùng một and rằm, the two days of every month kept at the temple. */
export const isTempleDay = ({ day }: LunarDate) => day === 1 || day === 15;

/** `17/11`, `15/6 nhuận` or `Mùng 1 Tết` */
export const formatLunar = (lunar: LunarDate) =>
	isTet(lunar)
		? `Mùng ${lunar.day} Tết`
		: `${lunar.day}/${lunar.month}${lunar.leap ? " nhuận" : ""}`;

/** `Thứ bảy 26/12, âm lịch 18/11` */
export const describeDay = (date: string) =>
	`${WEEKDAYS_LONG[weekdayIndex(date)]} ${formatDay(date)}, âm lịch ${formatLunar(toLunar(date))}`;

const MONTH_NAMES: Record<number, string> = { 1: "Giêng", 12: "Chạp" };

/** `17 tháng 11`, `Rằm tháng Giêng` or `Mùng 5 tháng Chạp` */
export function formatLunarLong({ day, month, leap }: LunarDate) {
	const dayName = day === 15 ? "Rằm" : day <= 10 ? `Mùng ${day}` : day;
	return `${dayName} tháng ${MONTH_NAMES[month] ?? month}${leap ? " nhuận" : ""}`;
}

const CAN = "Giáp Ất Bính Đinh Mậu Kỷ Canh Tân Nhâm Quý".split(" ");
const CHI = "Tý Sửu Dần Mão Thìn Tỵ Ngọ Mùi Thân Dậu Tuất Hợi".split(" ");

/** `2026` → `Bính Ngọ` */
export const yearName = (year: number) =>
	`${CAN[(year + 6) % 10]} ${CHI[(year + 8) % 12]}`;
