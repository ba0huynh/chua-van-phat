import { noop, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";

import { CalendarHeader } from "#/components/calendar-header";
import { type DayRange, DutyCalendar } from "#/components/duty-calendar";
import { PushToggle } from "#/components/push-toggle";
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
	formatRange,
	monthSearch,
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
	sessionQuery,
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
	validateSearch: monthSearch,
	loaderDeps: ({ search }) => ({ month: search.month }),
	loader: async ({ context: { queryClient, user }, deps }) => {
		const month = deps.month ?? today().slice(0, 7);
		await Promise.all([
			queryClient.query({ ...dutyMonthQuery(month), staleTime: "static" }),
			queryClient.query({ ...dutySummaryQuery, staleTime: "static" }),
			// Loaded on the server too: the order panel must render the same there
			// and in the browser. The roster is still usable if these fail.
			...(user && can(user.role, "duty:manage")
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
	const { queryClient } = Route.useRouteContext();
	const { month } = Route.useLoaderData();
	const { data: user } = useSuspenseQuery(sessionQuery);
	const myId = user?.id ?? null;
	const canManage = user !== null && can(user.role, "duty:manage");

	const { save, pending, failed } = useDutyChanges();
	const rotation = useRotation(canManage);
	const { data: savedShifts } = useSuspenseQuery(dutyMonthQuery(month));
	const { data: savedSummary } = useSuspenseQuery(dutySummaryQuery);
	const shifts = applyToMonth(savedShifts, month, pending);
	const summary = applyToSummary(savedSummary, myId, pending);
	const myNextDay = summary.myDays.at(0);

	const [selection, setSelection] = useState<DayRange | null>(null);
	const [dragging, setDragging] = useState(false);

	// Load what is likely needed next, so changing month is instant.
	useEffect(() => {
		void queryClient.prefetchQuery(dutyMonthQuery(shiftMonth(month, -1)));
		void queryClient.prefetchQuery(dutyMonthQuery(shiftMonth(month, 1)));
	}, [queryClient, month]);

	useEffect(() => {
		if (canManage) void loadAssignBar();
	}, [canManage]);

	function select(range: DayRange, stillDragging: boolean) {
		setSelection(range);
		setDragging(stillDragging);
	}

	function saveSelection(change: DutyChange) {
		save(change);
		setSelection(null);
	}

	return (
		<div className="grid gap-5 lg:grid-cols-[15rem_1fr] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-6">
			<div className="grid gap-3 lg:gap-6">
				<TodayLeaf
					today={summary.today}
					name={summary.onDuty?.name ?? null}
					previousName={summary.onDuty?.previousName ?? null}
					isMe={summary.onDuty?.userId === myId}
				/>
				{user && (
					<p className="text-sm leading-relaxed">
						{myNextDay
							? myNextDay === summary.today
								? "Hôm nay đến lượt bạn trực."
								: `Lượt trực tới của bạn: ${WEEKDAYS_LONG[weekdayIndex(myNextDay)].toLowerCase()}, ${formatDay(myNextDay)}.`
							: "Bạn chưa có lượt trực nào sắp tới."}
						{myNextDay && (
							<>
								{" "}
								<Link
									to="/swaps"
									search={{ month: myNextDay.slice(0, 7) }}
									className="font-medium underline underline-offset-4"
								>
									Xin đổi ca
								</Link>
							</>
						)}
					</p>
				)}
			</div>

			<div className="flex min-w-0 flex-col lg:col-start-2 lg:row-span-3 lg:row-start-1">
				<CalendarHeader title="Trực nhà" to="/duty" month={month} />

				{canManage && (
					<div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground max-sm:order-last max-sm:mt-3 sm:mb-4">
						<p>
							Bấm một ngày để phân công, cho trực thêm hoặc bắt đầu thứ tự trực.
							Nhấn giữ rồi kéo để chọn nhiều ngày.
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
							Không lưu được thay đổi cho{" "}
							{formatRange(
								failed.type === "extend"
									? { from: failed.date, to: failed.date }
									: failed,
							).toLowerCase()}
							, lịch đã trả lại như cũ.
						</p>
						{/* If only the reply was lost, trying again would extend twice. */}
						{failed.type === "assign" && (
							<Button size="sm" variant="outline" onClick={() => save(failed)}>
								Thử lại
							</Button>
						)}
					</div>
				)}

				<DutyCalendar
					month={month}
					shifts={shifts}
					today={summary.today}
					myId={myId}
					selection={selection}
					onSelect={canManage ? select : undefined}
				/>

				{canManage && selection && (
					<Suspense>
						<AssignBar
							hidden={dragging}
							selection={selection}
							shift={
								selection.from === selection.to
									? shifts.find(({ date }) => date === selection.from)
									: undefined
							}
							rotation={rotation.order ?? []}
							onCancel={() => setSelection(null)}
							onSave={saveSelection}
						/>
					</Suspense>
				)}
			</div>

			{user && <PushToggle userId={user.id} />}

			{canManage && (
				<Suspense>
					<RotationOrder {...rotation} />
				</Suspense>
			)}
		</div>
	);
}
