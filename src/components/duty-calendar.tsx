import type { CSSProperties } from "react";

import { useDragSelect } from "#/hooks/use-drag-select";
import { useLunar } from "#/hooks/use-lunar";
import {
	dayOfMonth,
	daysBetween,
	describeDay,
	monthBounds,
	WEEKDAYS_SHORT,
	weekdayIndex,
} from "#/lib/dates";
import { formatLunar, isTempleDay, isTet, toLunar } from "#/lib/lunar";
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
 * Two words are enough to tell people apart and fit a phone's narrow days:
 * `Huỳnh Tấn Bảo` → `Tấn Bảo`
 */
const shortName = (name: string) => name.split(/\s+/).slice(-2).join(" ");

const Name = ({ full }: { full: string }) => (
	<>
		<span className="md:hidden">{shortName(full)}</span>
		<span className="max-md:hidden">{full}</span>
	</>
);

/**
 * One month of duty days, as a Monday-first grid. The small date is the lunar
 * one, if turned on, with Tết in red and mùng một and rằm in bold. With
 * `onSelect`, days are buttons: click one, or press and drag for several
 * (Shift+Enter on the keyboard).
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
	/** Null when nobody is signed in. */
	myId: string | null;
	selection: DayRange | null;
	/** A word or two to show on some days. */
	marks?: ReadonlyMap<string, string>;
	onSelect?: (range: DayRange, dragging: boolean) => void;
}) {
	const showLunar = useLunar();
	const { first, last } = monthBounds(month);
	const { listRef, onPointerDown } = useDragSelect<HTMLOListElement>(onSelect);
	const shiftByDay = new Map(shifts.map((shift) => [shift.date, shift]));

	return (
		<div className="-mx-4 overflow-hidden border-y bg-card sm:mx-0 sm:rounded-md sm:border">
			<div
				aria-hidden
				className="grid grid-cols-7 border-b text-center text-xs font-medium text-muted-foreground md:text-left md:text-sm"
			>
				{WEEKDAYS_SHORT.map((label, i) => (
					<span
						key={label}
						className={cn("py-1.5 md:px-3 md:py-2", i === 6 && "text-son")}
					>
						{label}
					</span>
				))}
			</div>
			<ol
				ref={listRef}
				onPointerDown={onPointerDown}
				className={cn(
					"grid grid-cols-7 gap-px bg-border",
					onSelect && "select-none [-webkit-touch-callout:none]",
				)}
			>
				{daysBetween(first, last).map((day) => {
					const shift = shiftByDay.get(day);
					const weekday = weekdayIndex(day);
					const lunar = showLunar ? toLunar(day) : null;
					const mark = marks?.get(day);
					const mine = shift?.userId === myId;
					const selected =
						selection !== null && day >= selection.from && day <= selection.to;

					const isToday = day === today;

					const className = cn(
						"flex min-h-17 w-full flex-col items-center gap-0.5 bg-card px-0.5 py-1.5 text-center md:min-h-24 md:items-start md:justify-between md:p-3 md:text-left",
						mine && "bg-saffron-soft",
						selected && "bg-primary text-primary-foreground",
					);
					const content = (
						<>
							<span className="w-full tabular-nums">
								<span
									className={cn(
										"flex items-baseline justify-center gap-2 md:justify-start",
										weekday === 6 && !selected && "text-son",
									)}
								>
									<span className="sr-only">{WEEKDAYS_SHORT[weekday]}</span>
									<span
										className={cn(
											"font-semibold max-md:size-6 max-md:rounded-full max-md:leading-6 md:text-lg md:leading-6",
											isToday &&
												(selected
													? "max-md:bg-primary-foreground max-md:text-primary"
													: "max-md:bg-primary max-md:text-primary-foreground"),
										)}
									>
										{dayOfMonth(day)}
									</span>
									{isToday && (
										<span className="text-xs font-medium max-md:sr-only">
											Hôm nay
										</span>
									)}
								</span>
								{(lunar || mark) && (
									<span
										className={cn(
											"flex flex-col text-xs leading-4 md:flex-row md:justify-between md:gap-2",
											!selected && "text-muted-foreground",
										)}
									>
										{lunar && (
											<span
												className={cn(
													isTempleDay(lunar) && "font-semibold",
													isTempleDay(lunar) && !selected && "text-foreground",
													isTet(lunar) && "font-semibold",
													isTet(lunar) && !selected && "text-son",
												)}
											>
												<span className="sr-only">Âm lịch </span>
												{formatLunar(lunar)}
											</span>
										)}
										{mark && (
											<span
												className={cn(
													"font-medium",
													!selected && "text-foreground",
												)}
											>
												{mark}
											</span>
										)}
									</span>
								)}
							</span>
							{shift && (
								<span className="w-full min-w-0 text-xs leading-4 break-words md:text-base md:leading-6">
									{shift.previousName && (
										<span
											className={cn(
												"block text-xs leading-4 md:truncate",
												!selected && "text-muted-foreground",
											)}
										>
											<Name full={shift.previousName} /> →
										</span>
									)}
									<span className="block md:truncate">
										<Name full={shift.name} />
									</span>
								</span>
							)}
						</>
					);

					return (
						<li
							key={day}
							data-day={day}
							aria-current={isToday ? "date" : undefined}
							style={
								day === first
									? ({ "--start": weekday + 1 } as CSSProperties)
									: undefined
							}
							className={cn(
								"flex bg-card",
								day === first && "col-start-(--start)",
							)}
						>
							{onSelect ? (
								<button
									type="button"
									aria-pressed={selected}
									aria-label={[
										describeDay(day),
										lunar && `âm lịch ${formatLunar(lunar)}`,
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
