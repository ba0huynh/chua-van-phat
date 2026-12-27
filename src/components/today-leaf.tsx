import { useLunar } from "#/hooks/use-lunar";
import {
	dayOfMonth,
	formatMonth,
	WEEKDAYS_LONG,
	weekdayIndex,
} from "#/lib/dates";
import { formatLunarLong, toLunar, yearName } from "#/lib/lunar";
import { cn } from "#/lib/utils";

/** Today, as a leaf of a lịch bloc (the tear-off calendar found in every home). */
export function TodayLeaf({
	label,
	today,
	name,
	previousName,
	isMe,
}: {
	label: string;
	today: string;
	name: string | null;
	previousName: string | null;
	isMe: boolean;
}) {
	const weekday = weekdayIndex(today);
	const sunday = weekday === 6;
	const lunar = useLunar() ? toLunar(today) : null;

	return (
		<section
			aria-label="Hôm nay"
			className="flex overflow-hidden rounded-sm bg-card shadow-[0_3px_0_-1px_var(--card),0_4px_0_-1px_var(--border),0_7px_0_-2px_var(--card),0_8px_0_-2px_var(--border)] lg:block"
		>
			<div
				className={cn(
					"flex flex-col items-center justify-center px-5 py-3 text-center lg:py-6",
					sunday ? "text-son" : "text-primary",
				)}
			>
				<p className="text-sm font-medium">{formatMonth(today.slice(0, 7))}</p>
				<p className="text-5xl leading-none font-extrabold tabular-nums sm:text-7xl lg:my-2 lg:text-9xl">
					{dayOfMonth(today)}
				</p>
				<p className="mt-1 font-semibold">{WEEKDAYS_LONG[weekday]}</p>
				{lunar && (
					<p className="mt-2 text-sm text-foreground">
						<span className="sr-only">Âm lịch: </span>
						<span className="block font-medium">{formatLunarLong(lunar)}</span>
						năm {yearName(lunar.year)}
					</p>
				)}
			</div>
			<div
				className={cn(
					"flex min-w-0 flex-1 flex-col justify-center border-l border-dashed px-5 py-3 lg:py-5 lg:border-t lg:border-l-0 lg:text-center",
					isMe && "bg-saffron-soft",
				)}
			>
				<p className="text-sm text-muted-foreground">{label}</p>
				{previousName && (
					<p className="mt-1 text-sm break-words">{previousName} →</p>
				)}
				<p className="mt-1 text-xl font-semibold sm:text-2xl text-balance break-words">
					{name ?? "Chưa phân công"}
				</p>
			</div>
		</section>
	);
}
