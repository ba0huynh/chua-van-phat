import { useId, useState } from "react";

import { AddBusy, RemoveBusy } from "#/components/busy-form";
import type { DayRange } from "#/components/duty-calendar";
import { FormError } from "#/components/field";
import { SelectionPanel } from "#/components/selection-panel";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { useSwapAction } from "#/hooks/use-swap-action";
import { type Busy, type BusyChange, isBusy } from "#/lib/busy";
import { daysBetween } from "#/lib/dates";
import { MAX_NOTE } from "#/lib/swap";
import { requestSwap } from "#/server/swap.functions";

/** What a member can do with the days selected on the swap page. */
export function SwapBar({
	hidden,
	selection,
	today,
	isMyDuty,
	isRequested,
	busy,
	onChangeBusy,
	onRequested,
	onClose,
}: {
	hidden: boolean;
	selection: DayRange;
	today: string;
	/** A single day is selected, and I am on duty that day. */
	isMyDuty: boolean;
	isRequested: boolean;
	busy: Busy;
	onChangeBusy: (change: BusyChange) => void;
	onRequested: (told: number) => void;
	onClose: () => void;
}) {
	const from = selection.from < today ? today : selection.from;
	const { to } = selection;
	const past = to < today;
	const upcoming = { from, to };
	const allBusy =
		!past && daysBetween(from, to).every((day) => isBusy(busy, day));

	return (
		<SelectionPanel
			label="Ngày đã chọn"
			selection={selection}
			hidden={hidden}
			actions={
				<Button variant="ghost" onClick={onClose}>
					Đóng
				</Button>
			}
		>
			{past ? (
				<p className="px-4 py-3 text-sm">Ngày này đã qua.</p>
			) : isMyDuty ? (
				isRequested ? (
					<p className="px-4 py-3 text-sm">Bạn đang xin đổi ngày này.</p>
				) : (
					<RequestForm date={from} onRequested={onRequested} />
				)
			) : allBusy ? (
				<RemoveBusy range={upcoming} busy={busy} onChange={onChangeBusy} />
			) : (
				// Starts over for other days, so its end date fits them.
				// Keeps the full selection so a weekly rule keeps all chosen weekdays;
				// past days are dropped when saving a one-off busy range.
				<AddBusy
					key={to}
					range={selection}
					onChange={(change) =>
						onChangeBusy(
							change.type === "add" && !change.repeat
								? { ...change, from }
								: change,
						)
					}
				/>
			)}
		</SelectionPanel>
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
