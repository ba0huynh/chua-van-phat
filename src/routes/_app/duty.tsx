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
import {
	DEFAULT_DUTY_TYPE,
	DUTY_TYPE_INFO,
	DUTY_TYPES,
	type DutyType,
	isDutyType,
} from "#/lib/duty";
import { can } from "#/lib/permissions";
import {
	dutyMembersQuery,
	dutyMonthQuery,
	dutyRotationQuery,
	dutySummaryQuery,
	sessionQuery,
} from "#/lib/queries";
import { cn } from "#/lib/utils";

// Only admins use this, so only they download it.
const loadAssignBar = () => import("#/components/assign-bar");
const AssignBar = lazy(async () => ({
	default: (await loadAssignBar()).AssignBar,
}));
const RotationOrder = lazy(async () => ({
	default: (await import("#/components/rotation-order")).RotationOrder,
}));

const dutySearch = (
	search: Record<string, unknown>,
): { month?: string; type?: DutyType } => ({
	...monthSearch(search),
	type:
		isDutyType(search.type) && search.type !== DEFAULT_DUTY_TYPE
			? search.type
			: undefined,
});

export const Route = createFileRoute("/_app/duty")({
	validateSearch: dutySearch,
	loaderDeps: ({ search }) => ({
		month: search.month,
		type: search.type ?? DEFAULT_DUTY_TYPE,
	}),
	loader: async ({ context: { queryClient, user }, deps }) => {
		const month = deps.month ?? today().slice(0, 7);
		const { type } = deps;
		await Promise.all([
			queryClient.query({
				...dutyMonthQuery(month, type),
				staleTime: "static",
			}),
			queryClient.query({ ...dutySummaryQuery(type), staleTime: "static" }),
			// Loaded on the server too: the order panel must render the same there
			// and in the browser. The roster is still usable if these fail.
			...(user && can(user.role, "duty:manage")
				? [
						queryClient
							.query({ ...dutyRotationQuery(type), staleTime: "static" })
							.catch(noop),
						queryClient
							.query({ ...dutyMembersQuery, staleTime: "static" })
							.catch(noop),
					]
				: []),
		]);
		return { month, type };
	},
	component: DutyPage,
});

function DutyPage() {
	const { queryClient } = Route.useRouteContext();
	const { month, type } = Route.useLoaderData();
	const info = DUTY_TYPE_INFO[type];
	const { data: user } = useSuspenseQuery(sessionQuery);
	const myId = user?.id ?? null;
	const canManage = user !== null && can(user.role, "duty:manage");

	const { save, pending, failed } = useDutyChanges();
	const rotation = useRotation(type, canManage);
	const { data: savedShifts } = useSuspenseQuery(dutyMonthQuery(month, type));
	const { data: savedSummary } = useSuspenseQuery(dutySummaryQuery(type));
	const shifts = applyToMonth(savedShifts, month, type, pending);
	const summary = applyToSummary(savedSummary, myId, type, pending);
	const myNextDay = summary.myDays.at(0);

	const [picked, setPicked] = useState<{
		type: DutyType;
		range: DayRange;
	} | null>(null);
	const [dragging, setDragging] = useState(false);
	const [vacuumGap, setVacuumGap] = useState("0");
	const selection = picked?.type === type ? picked.range : null;
	const failedHere = failed?.dutyType === type ? failed : null;

	// Load what is likely needed next, so changing month or type is instant.
	useEffect(() => {
		void queryClient.prefetchQuery(dutyMonthQuery(shiftMonth(month, -1), type));
		void queryClient.prefetchQuery(dutyMonthQuery(shiftMonth(month, 1), type));
		for (const other of DUTY_TYPES) {
			if (other === type) continue;
			void queryClient.prefetchQuery(dutyMonthQuery(month, other));
			void queryClient.prefetchQuery(dutySummaryQuery(other));
			if (canManage) {
				void queryClient.prefetchQuery(dutyRotationQuery(other)).catch(noop);
			}
		}
	}, [queryClient, month, type, canManage]);

	useEffect(() => {
		if (canManage) void loadAssignBar();
	}, [canManage]);

	function select(range: DayRange, stillDragging: boolean) {
		setPicked({ type, range });
		setDragging(stillDragging);
	}

	function saveSelection(change: DutyChange) {
		save(change);
		setPicked(null);
	}

	return (
		<div>
			<nav
				aria-label="Loại công việc"
				className="mb-4 inline-flex rounded-md border bg-card p-1 sm:mb-6"
			>
				{DUTY_TYPES.map((option) => {
					const active = option === type;
					return (
						<Link
							key={option}
							to="/duty"
							search={(prev) => ({
								...prev,
								type: option === DEFAULT_DUTY_TYPE ? undefined : option,
							})}
							aria-current={active ? "page" : undefined}
							className={cn(
								"rounded-sm px-4 py-1.5 text-sm font-medium transition-colors",
								active
									? "bg-primary text-primary-foreground shadow-xs"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{DUTY_TYPE_INFO[option].label}
						</Link>
					);
				})}
			</nav>

			<div className="grid gap-5 lg:grid-cols-[15rem_1fr] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-6">
				<div className="grid gap-3 lg:gap-6">
					<TodayLeaf
						label={`${info.label} hôm nay`}
						today={summary.today}
						name={summary.onDuty?.name ?? null}
						previousName={summary.onDuty?.previousName ?? null}
						isMe={summary.onDuty?.userId === myId}
					/>
					{user && (
						<p className="text-sm leading-relaxed">
							{myNextDay
								? myNextDay === summary.today
									? `Hôm nay đến lượt bạn ${info.action}.`
									: `Lượt ${info.action} tới của bạn: ${WEEKDAYS_LONG[weekdayIndex(myNextDay)].toLowerCase()}, ${formatDay(myNextDay)}.`
								: `Bạn chưa có lượt ${info.action} nào sắp tới.`}
							{myNextDay && info.swappable && (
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
					<CalendarHeader title="Lịch làm" to="/duty" month={month} />

					{canManage && (
						<div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground max-sm:order-last max-sm:mt-3 sm:mb-4">
							<p>
								Bấm một ngày để phân công, cho{" "}
								{type === "house" ? "trực thêm" : "làm thêm"} hoặc bắt đầu thứ
								tự {info.action}. Nhấn giữ rồi kéo để chọn nhiều ngày.
							</p>
							<output>{pending.length > 0 && "Đang lưu…"}</output>
						</div>
					)}

					{failedHere && (
						<div
							role="alert"
							className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-destructive bg-card px-4 py-3 text-sm"
						>
							<p className="mr-auto">
								Không lưu được thay đổi cho{" "}
								{formatRange(
									failedHere.type === "extend"
										? { from: failedHere.date, to: failedHere.date }
										: failedHere,
								).toLowerCase()}
								, lịch đã trả lại như cũ.
							</p>
							{/* If only the reply was lost, trying again would extend twice. */}
							{failedHere.type === "assign" && (
								<Button
									size="sm"
									variant="outline"
									onClick={() => save(failedHere)}
								>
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
								key={type}
								type={type}
								hidden={dragging}
								selection={selection}
								shift={
									selection.from === selection.to
										? shifts.find(({ date }) => date === selection.from)
										: undefined
								}
								rotation={rotation.order ?? []}
								gap={vacuumGap}
								onGapChange={setVacuumGap}
								onCancel={() => setPicked(null)}
								onSave={saveSelection}
							/>
						</Suspense>
					)}
				</div>

				{user && <PushToggle userId={user.id} />}

				{canManage && (
					<Suspense>
						<RotationOrder type={type} {...rotation} />
					</Suspense>
				)}
			</div>
		</div>
	);
}
