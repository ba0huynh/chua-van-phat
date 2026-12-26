import type { CSSProperties } from "react";

import { useDragSelect } from "#/hooks/use-drag-select";
import {
	dayOfMonth,
	daysBetween,
	formatDay,
	monthBounds,
	WEEKDAYS_SHORT,
	weekdayIndex,
} from "#/lib/dates";
import {
	describeDay,
	formatLunar,
	isTempleDay,
	isTet,
	toLunar,
} from "#/lib/lunar";
import { cn } from "#/lib/utils";

export interface Shift {
	date: string;
	userId: string;
	name: string;
	/** Who swapped this day away, if anyone. */
	previousName: string | null;
}

export interface DayRange {
	from: string;
	to: string;
}

/**
 * One month of duty days: a list on phones, a Monday-first grid on wider
 * screens. The small date is the lunar one, with Tết in red and mùng một and
 * rằm in bold. With `onSelect`, days are buttons: click one, or press and
 * drag for several (Shift+Enter on the keyboard).
 */
export function DutyCalendar({
	month,
	shifts,
	today,
	myId,
	selection,
	marks,
	onSelect,
}: {
	month: string;
	shifts: Shift[];
	today: string;
	myId: string;
	selection: DayRange | null;
	/** A word or two to show on some days. */
	marks?: ReadonlyMap<string, string>;
	onSelect?: (range: DayRange, dragging: boolean) => void;
}) {
	const { first, last } = monthBounds(month);
	const { listRef, onPointerDown } = useDragSelect<HTMLOListElement>(onSelect);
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
			<ol
				ref={listRef}
				onPointerDown={onPointerDown}
				className={cn(
					"grid gap-px bg-border md:grid-cols-7",
					onSelect && "select-none [-webkit-touch-callout:none]",
				)}
			>
				{daysBetween(first, last).map((day) => {
					const shift = shiftByDay.get(day);
					const weekday = weekdayIndex(day);
					const lunar = toLunar(day);
					const mark = marks?.get(day);
					const mine = shift?.userId === myId;
					const selected =
						selection !== null && day >= selection.from && day <= selection.to;

					const className = cn(
						"flex w-full items-center gap-3 bg-card px-4 py-3 text-left md:min-h-24 md:flex-col md:items-start md:justify-between md:gap-0 md:p-3",
						mine && "bg-saffron-soft",
						selected && "bg-primary text-primary-foreground",
					);
					const content = (
						<>
							<span className="flex shrink-0 items-baseline gap-2 tabular-nums md:block md:w-full">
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
										"block w-20 text-xs md:flex md:w-auto md:justify-between md:gap-2",
										!selected && "text-muted-foreground",
										isTempleDay(lunar) && "font-semibold",
										isTempleDay(lunar) && !selected && "text-foreground",
										isTet(lunar) && "font-semibold",
										isTet(lunar) && !selected && "text-son",
									)}
								>
									<span>
										<span className="sr-only">Âm lịch </span>
										{formatLunar(lunar)}
									</span>
									{mark && (
										<span
											className={cn(
												"hidden font-medium md:inline",
												!selected && "text-foreground",
											)}
										>
											{mark}
										</span>
									)}
								</span>
							</span>
							{shift && (
								<span className="min-w-0 flex-1 md:w-full md:flex-none">
									{shift.previousName && (
										<span
											className={cn(
												"block truncate text-xs",
												!selected && "text-muted-foreground",
											)}
										>
											{shift.previousName} →
										</span>
									)}
									<span className="block truncate">{shift.name}</span>
								</span>
							)}
							<span className="ml-auto flex shrink-0 gap-2 text-xs font-medium md:hidden">
								{mark && <span>{mark}</span>}
								{day === today && <span>Hôm nay</span>}
							</span>
						</>
					);

					return (
						<li
							key={day}
							data-day={day}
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
							{onSelect ? (
								<button
									type="button"
									aria-pressed={selected}
									aria-label={[
										describeDay(day),
										shift?.name ?? "chưa phân công",
										shift?.previousName && `thay ${shift.previousName}`,
										mark,
									]
										.filter(Boolean)
										.join(", ")}
									// Mouse presses are already handled when dragging starts.
									onClick={({ shiftKey }) => {
										const from = shiftKey && selection ? selection.from : day;
										onSelect(
											day < from ? { from: day, to: from } : { from, to: day },
											false,
										);
									}}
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
