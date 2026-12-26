import type { CSSProperties } from "react";

import {
	dayOfMonth,
	daysBetween,
	formatDay,
	monthBounds,
	WEEKDAYS_LONG,
	WEEKDAYS_SHORT,
	weekdayIndex,
} from "#/lib/dates";
import { formatLunar, isTempleDay, isTet, toLunar } from "#/lib/lunar";
import { cn } from "#/lib/utils";

export interface Shift {
	date: string;
	userId: string;
	name: string;
}

export interface DayRange {
	from: string;
	to: string;
}

/**
 * One month of duty days: a list on phones, a Monday-first grid on wider
 * screens. The small date is the lunar one, with Tết in red and mùng một and
 * rằm in bold. Days are buttons only when `onPick` is given.
 */
export function DutyCalendar({
	month,
	shifts,
	today,
	myId,
	selection,
	onPick,
}: {
	month: string;
	shifts: Shift[];
	today: string;
	myId: string;
	selection: DayRange | null;
	onPick?: (day: string) => void;
}) {
	const { first, last } = monthBounds(month);
	const shiftByDay = new Map(shifts.map((shift) => [shift.date, shift]));

	return (
		<div className="overflow-hidden rounded-md border bg-card">
			<div
				aria-hidden
				className="hidden grid-cols-7 border-b text-sm font-medium text-muted-foreground md:grid"
			>
				{WEEKDAYS_SHORT.map((label, i) => (
					<span key={label} className={cn("px-3 py-2", i === 6 && "text-son")}>
						{label}
					</span>
				))}
			</div>
			<ol className="grid gap-px bg-border md:grid-cols-7">
				{daysBetween(first, last).map((day) => {
					const shift = shiftByDay.get(day);
					const weekday = weekdayIndex(day);
					const lunar = toLunar(day);
					const mine = shift?.userId === myId;
					const selected =
						selection !== null && day >= selection.from && day <= selection.to;

					const className = cn(
						"flex w-full items-center gap-3 bg-card px-4 py-3 text-left md:h-24 md:flex-col md:items-start md:justify-between md:gap-0 md:p-3",
						mine && "bg-saffron-soft",
						selected && "bg-primary text-primary-foreground",
					);
					const content = (
						<>
							<span className="flex shrink-0 items-baseline gap-2 tabular-nums md:block">
								<span
									className={cn(
										"flex w-20 items-baseline gap-2 md:w-auto",
										weekday === 6 && !selected && "text-son",
									)}
								>
									<span className="w-6 text-sm md:sr-only">
										{WEEKDAYS_SHORT[weekday]}
									</span>
									<span className="font-semibold md:hidden">
										{formatDay(day)}
									</span>
									<span className="hidden text-lg leading-6 font-semibold md:inline">
										{dayOfMonth(day)}
									</span>
									{day === today && (
										<span className="hidden text-xs font-medium md:inline">
											Hôm nay
										</span>
									)}
								</span>
								<span
									className={cn(
										"block w-20 text-xs md:w-auto",
										!selected && "text-muted-foreground",
										isTempleDay(lunar) && "font-semibold",
										isTempleDay(lunar) && !selected && "text-foreground",
										isTet(lunar) && "font-semibold",
										isTet(lunar) && !selected && "text-son",
									)}
								>
									<span className="sr-only">Âm lịch </span>
									{formatLunar(lunar)}
								</span>
							</span>
							<span className="min-w-0 flex-1 truncate md:w-full md:flex-none">
								{shift?.name}
							</span>
							{day === today && (
								<span className="text-xs font-medium md:hidden">Hôm nay</span>
							)}
						</>
					);

					return (
						<li
							key={day}
							aria-current={day === today ? "date" : undefined}
							style={
								day === first
									? ({ "--start": weekday + 1 } as CSSProperties)
									: undefined
							}
							className={cn(
								"flex bg-card",
								day === first && "md:col-start-(--start)",
							)}
						>
							{onPick ? (
								<button
									type="button"
									aria-pressed={selected}
									aria-label={`${WEEKDAYS_LONG[weekday]} ${formatDay(day)}, âm lịch ${formatLunar(lunar)}, ${shift?.name ?? "chưa phân công"}`}
									onClick={() => onPick(day)}
									className={cn(
										className,
										"cursor-pointer outline-none focus-visible:inset-ring-3 focus-visible:inset-ring-ring",
										!selected && "hover:bg-accent",
									)}
								>
									{content}
								</button>
							) : (
								<div className={className}>{content}</div>
							)}
						</li>
					);
				})}
			</ol>
		</div>
	);
}
