import { noop, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";

import { type DayRange, DutyCalendar } from "#/components/duty-calendar";
import { TodayLeaf } from "#/components/today-leaf";
import { Button } from "#/components/ui/button";
import {
	applyToMonth,
	applyToSummary,
	type DutyChange,
	useDutyChanges,
} from "#/hooks/use-duty-changes";
import { useRotation } from "#/hooks/use-rotation";
import {
	formatDay,
	formatMonth,
	formatRange,
	isMonth,
	shiftMonth,
	today,
	WEEKDAYS_LONG,
	weekdayIndex,
} from "#/lib/dates";
import { can } from "#/lib/permissions";
import {
	dutyMembersQuery,
	dutyMonthQuery,
	dutyRotationQuery,
	dutySummaryQuery,
} from "#/lib/queries";

// Only admins use this, so only they download it.
const loadAssignBar = () => import("#/components/assign-bar");
const AssignBar = lazy(async () => ({
	default: (await loadAssignBar()).AssignBar,
}));
const RotationOrder = lazy(async () => ({
	default: (await import("#/components/rotation-order")).RotationOrder,
}));

export const Route = createFileRoute("/_app/duty")({
	validateSearch: (search): { month?: string } => ({
		month:
			typeof search.month === "string" && isMonth(search.month)
				? search.month
				: undefined,
	}),
	loaderDeps: ({ search }) => ({ month: search.month }),
	loader: async ({ context: { queryClient, user }, deps }) => {
		const month = deps.month ?? today().slice(0, 7);
		await Promise.all([
			queryClient.query({ ...dutyMonthQuery(month), staleTime: "static" }),
			queryClient.query({ ...dutySummaryQuery, staleTime: "static" }),
			// Loaded on the server too: the order panel must render the same there
			// and in the browser. The roster is still usable if these fail.
			...(can(user.role, "duty:manage")
				? [
						queryClient
							.query({ ...dutyRotationQuery, staleTime: "static" })
							.catch(noop),
						queryClient
							.query({ ...dutyMembersQuery, staleTime: "static" })
							.catch(noop),
					]
				: []),
		]);
		return { month };
	},
	component: DutyPage,
});

function DutyPage() {
	const { user, queryClient } = Route.useRouteContext();
	const { month } = Route.useLoaderData();
	const canManage = can(user.role, "duty:manage");

	const { save, pending, failed } = useDutyChanges();
	const rotation = useRotation(canManage);
	const { data: savedShifts } = useSuspenseQuery(dutyMonthQuery(month));
	const { data: savedSummary } = useSuspenseQuery(dutySummaryQuery);
	const shifts = applyToMonth(savedShifts, month, pending);
	const summary = applyToSummary(savedSummary, user.id, pending);
	const myNextDay = summary.myDays.at(0);

	const [selection, setSelection] = useState<DayRange | null>(null);
	const [awaitingEnd, setAwaitingEnd] = useState(false);

	// Load what is likely needed next, so changing month is instant.
	useEffect(() => {
		void queryClient.prefetchQuery(dutyMonthQuery(shiftMonth(month, -1)));
		void queryClient.prefetchQuery(dutyMonthQuery(shiftMonth(month, 1)));
	}, [queryClient, month]);

	useEffect(() => {
		if (canManage) void loadAssignBar();
	}, [canManage]);

	// The first click picks a day; the next one stretches it into a range.
	function pick(day: string) {
		if (selection && awaitingEnd) {
			const start = selection.from;
			setSelection(
				day < start ? { from: day, to: start } : { from: start, to: day },
			);
			setAwaitingEnd(false);
		} else {
			setSelection({ from: day, to: day });
			setAwaitingEnd(true);
		}
	}

	function clearSelection() {
		setSelection(null);
		setAwaitingEnd(false);
	}

	function saveSelection(change: DutyChange) {
		save(change);
		clearSelection();
	}

	return (
		<div className="grid gap-8 lg:grid-cols-[15rem_1fr] lg:grid-rows-[auto_1fr] lg:items-start">
			<div className="grid gap-6">
				<TodayLeaf
					today={summary.today}
					name={summary.onDuty?.name ?? null}
					isMe={summary.onDuty?.userId === user.id}
				/>
				<p className="text-sm leading-relaxed">
					{myNextDay
						? myNextDay === summary.today
							? "Hôm nay đến lượt bạn trực."
							: `Lượt trực tới của bạn: ${WEEKDAYS_LONG[weekdayIndex(myNextDay)].toLowerCase()}, ${formatDay(myNextDay)}.`
						: "Bạn chưa có lượt trực nào sắp tới."}
				</p>
			</div>

			<div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
				<div className="mb-4 flex flex-wrap items-center gap-3">
					<h1 className="mr-auto text-2xl font-semibold">
						Trực nhà {formatMonth(month).toLowerCase()}
					</h1>
					<nav aria-label="Chọn tháng" className="flex gap-2">
						<Button asChild variant="outline" size="icon">
							<Link
								to="/duty"
								search={{ month: shiftMonth(month, -1) }}
								aria-label="Tháng trước"
							>
								<ChevronLeftIcon />
							</Link>
						</Button>
						<Button asChild variant="outline">
							<Link to="/duty">Tháng này</Link>
						</Button>
						<Button asChild variant="outline" size="icon">
							<Link
								to="/duty"
								search={{ month: shiftMonth(month, 1) }}
								aria-label="Tháng sau"
							>
								<ChevronRightIcon />
							</Link>
						</Button>
					</nav>
				</div>

				{canManage && (
					<div className="mb-4 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
						<p>
							Bấm một ngày để phân công hoặc bắt đầu thứ tự trực. Bấm thêm ngày
							cuối để chọn cả khoảng.
						</p>
						<output>{pending.length > 0 && "Đang lưu…"}</output>
					</div>
				)}

				{failed && (
					<div
						role="alert"
						className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-destructive bg-card px-4 py-3 text-sm"
					>
						<p className="mr-auto">
							Không lưu được thay đổi cho {formatRange(failed).toLowerCase()},
							lịch đã trả lại như cũ.
						</p>
						<Button size="sm" variant="outline" onClick={() => save(failed)}>
							Thử lại
						</Button>
					</div>
				)}

				<DutyCalendar
					month={month}
					shifts={shifts}
					today={summary.today}
					myId={user.id}
					selection={selection}
					onPick={canManage ? pick : undefined}
				/>

				{canManage && selection && (
					<Suspense>
						<AssignBar
							selection={selection}
							rotation={rotation.order ?? []}
							onCancel={clearSelection}
							onSave={saveSelection}
						/>
					</Suspense>
				)}
			</div>

			{canManage && (
				<Suspense>
					<RotationOrder {...rotation} />
				</Suspense>
			)}
		</div>
	);
}
