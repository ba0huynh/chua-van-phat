import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { BankQr } from "#/components/bank-qr";
import { CalendarHeader } from "#/components/calendar-header";
import { type DayRange, DutyCalendar } from "#/components/duty-calendar";
import { FormError } from "#/components/field";
import { SwapBar } from "#/components/swap-bar";
import { SwapCard } from "#/components/swap-card";
import { useBusyDays } from "#/hooks/use-busy-days";
import { isBusy } from "#/lib/busy";
import { daysBetween, monthBounds, monthSearch, today } from "#/lib/dates";
import { busyDaysQuery, dutyMonthQuery, swapsQuery } from "#/lib/queries";

export const Route = createFileRoute("/_app/_member/swaps")({
	validateSearch: monthSearch,
	loaderDeps: ({ search }) => ({ month: search.month }),
	loader: async ({ context: { queryClient }, deps }) => {
		const now = today();
		const month = deps.month ?? now.slice(0, 7);
		await Promise.all([
			queryClient.query({ ...dutyMonthQuery(month), staleTime: "static" }),
			queryClient.query({ ...swapsQuery, staleTime: "static" }),
			queryClient.query({ ...busyDaysQuery, staleTime: "static" }),
		]);
		return { month, today: now };
	},
	component: SwapsPage,
});

function SwapsPage() {
	const { user } = Route.useRouteContext();
	const { month, today } = Route.useLoaderData();
	const { data: shifts } = useSuspenseQuery(dutyMonthQuery(month));
	const { data: swaps } = useSuspenseQuery(swapsQuery);
	const { busy, change: changeBusy, failed: busyFailed } = useBusyDays();
	const { first, last } = monthBounds(month);

	const [selection, setSelection] = useState<DayRange | null>(null);
	const [dragging, setDragging] = useState(false);
	const [told, setTold] = useState<number | null>(null);

	const requested = new Set(
		swaps.filter(({ isMine }) => isMine).map(({ date }) => date),
	);
	const marks = new Map([
		...daysBetween(first, last)
			.filter((day) => day >= today && isBusy(busy, day))
			.map((day) => [day, "Bận"] as const),
		...[...requested].map((day) => [day, "Xin đổi"] as const),
	]);
	const selectedShift =
		selection && selection.from === selection.to
			? shifts.find(({ date }) => date === selection.from)
			: undefined;

	return (
		<div className="grid gap-6 lg:gap-8 lg:grid-cols-[1fr_20rem] lg:grid-rows-[auto_1fr] lg:items-start">
			<section className="min-w-0 lg:col-start-2 lg:row-start-1">
				<h2 className="text-lg font-semibold">Đang đổi ca</h2>
				<output className="block text-sm">
					{told !== null &&
						(told > 0
							? `Đã báo cho ${told} người đang rảnh.`
							: "Hôm đó chưa có ai rảnh để báo.")}
				</output>
				{swaps.length > 0 ? (
					<ul className="mt-3 grid gap-3">
						{swaps.map((swap) => (
							<SwapCard key={swap.id} swap={swap} />
						))}
					</ul>
				) : (
					<p className="mt-2 text-sm text-muted-foreground">
						Chưa có yêu cầu nào. Muốn đổi ca, hãy bấm ngày trực của bạn trên
						lịch.
					</p>
				)}
			</section>

			<div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
				<CalendarHeader title="Đổi ca" to="/swaps" month={month} />
				<p className="mb-3 sm:mb-4 text-sm text-muted-foreground">
					Bấm ngày trực của bạn để xin đổi. Bấm hoặc nhấn giữ rồi kéo qua những
					ngày khác để báo bận.
				</p>
				<FormError>
					{busyFailed && "Không lưu được ngày bận, đã trả lại như cũ."}
				</FormError>
				<DutyCalendar
					month={month}
					shifts={shifts}
					today={today}
					myId={user.id}
					selection={selection}
					marks={marks}
					onSelect={(range, stillDragging) => {
						setSelection(range);
						setDragging(stillDragging);
					}}
				/>
				{selection && (
					<SwapBar
						key={selection.from}
						hidden={dragging}
						selection={selection}
						today={today}
						isMyDuty={selectedShift?.userId === user.id}
						isRequested={requested.has(selection.from)}
						busy={busy}
						onChangeBusy={(change) => {
							changeBusy(change);
							setSelection(null);
						}}
						onRequested={(count) => {
							setTold(count);
							setSelection(null);
						}}
						onClose={() => setSelection(null)}
					/>
				)}
			</div>

			<section className="min-w-0 lg:col-start-2 lg:row-start-2">
				<h2 className="text-lg font-semibold">Mã QR ngân hàng của tôi</h2>
				<p className="mt-1 mb-3 text-sm text-muted-foreground">
					Chỉ người bạn trực thay mới thấy, khi họ đã chọn bạn.
				</p>
				<BankQr />
			</section>
		</div>
	);
}
