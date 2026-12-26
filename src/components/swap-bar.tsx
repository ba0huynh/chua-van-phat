import { useId, useState } from "react";

import type { DayRange } from "#/components/duty-calendar";
import { FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { useSwapAction } from "#/hooks/use-swap-action";
import { daysBetween, formatRange } from "#/lib/dates";
import { MAX_NOTE } from "#/lib/swap";
import { cn } from "#/lib/utils";
import { requestSwap } from "#/server/swap.functions";

/** What a member can do with the days selected on the swap page. */
export function SwapBar({
	hidden,
	selection,
	today,
	isMyDuty,
	isRequested,
	busyDays,
	onSetBusy,
	onRequested,
	onClose,
}: {
	/** Out of the way while dragging, but keeping its space so nothing jumps. */
	hidden: boolean;
	selection: DayRange;
	today: string;
	/** A single day is selected, and I am on duty that day. */
	isMyDuty: boolean;
	isRequested: boolean;
	busyDays: ReadonlySet<string>;
	onSetBusy: (change: DayRange & { busy: boolean }) => void;
	onRequested: (told: number) => void;
	onClose: () => void;
}) {
	const from = selection.from < today ? today : selection.from;
	const { to } = selection;
	const past = to < today;
	const count = daysBetween(selection.from, to).length;
	const allBusy =
		!past && daysBetween(from, to).every((day) => busyDays.has(day));

	return (
		<section
			aria-label="Ngày đã chọn"
			className={cn(
				"sticky bottom-4 z-10 mt-4 divide-y rounded-md border border-primary bg-card shadow-lg",
				hidden && "invisible",
			)}
		>
			<div className="flex flex-wrap items-center gap-2 px-4 py-3">
				<p className="mr-auto font-semibold tabular-nums">
					{formatRange(selection)}
					{count > 1 && ` (${count} ngày)`}
				</p>
				<Button variant="ghost" onClick={onClose}>
					Đóng
				</Button>
			</div>
			{past ? (
				<p className="px-4 py-3 text-sm">Ngày này đã qua.</p>
			) : isMyDuty ? (
				isRequested ? (
					<p className="px-4 py-3 text-sm">Bạn đang xin đổi ngày này.</p>
				) : (
					<RequestForm date={from} onRequested={onRequested} />
				)
			) : (
				<div className="flex flex-wrap items-center gap-3 px-4 py-3">
					<p className="mr-auto min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
						{allBusy
							? "Bạn đang báo bận, nên không nhận yêu cầu trực thay."
							: "Khi báo bận, bạn sẽ không nhận yêu cầu trực thay."}
					</p>
					<Button onClick={() => onSetBusy({ from, to, busy: !allBusy })}>
						{allBusy ? "Tôi rảnh lại" : "Báo bận"}
					</Button>
				</div>
			)}
		</section>
	);
}

function RequestForm({
	date,
	onRequested,
}: {
	date: string;
	onRequested: (told: number) => void;
}) {
	const noteId = useId();
	const [note, setNote] = useState("");
	const { pending, error, act } = useSwapAction();

	return (
		<form
			className="grid gap-2 px-4 py-3"
			onSubmit={(event) => {
				event.preventDefault();
				void act(async () => {
					const result = await requestSwap({ data: { date, note } });
					if (!result.error) onRequested(result.told);
					return result;
				});
			}}
		>
			<label htmlFor={noteId} className="text-sm font-medium">
				Lời nhắn (không bắt buộc)
			</label>
			<div className="flex flex-wrap gap-2">
				<Input
					id={noteId}
					value={note}
					maxLength={MAX_NOTE}
					onChange={(event) => setNote(event.target.value)}
					className="min-w-0 flex-1 basis-56"
				/>
				<Button type="submit" disabled={pending} className="ml-auto">
					Xin đổi ca
				</Button>
			</div>
			<p className="text-sm text-muted-foreground">
				Những người rảnh ngày này sẽ được báo. Bạn vẫn trực cho đến khi đổi
				xong.
			</p>
			<FormError>{error}</FormError>
		</form>
	);
}
