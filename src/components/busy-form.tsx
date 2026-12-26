import { type ReactNode, useId, useState } from "react";

import type { DayRange } from "#/components/duty-calendar";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import {
	type Busy,
	type BusyChange,
	describeEnd,
	describeWeekly,
	MAX_REPEATS,
	type RemoveScope,
	recursWithin,
} from "#/lib/busy";
import { addDays, daysBetween, formatDay, isDay } from "#/lib/dates";

interface BusyFormProps {
	range: DayRange;
	onChange: (change: BusyChange) => void;
}

type End = "never" | "count" | "date";

/** Marks the days as busy, once or every week. */
export function AddBusy({ range, onChange }: BusyFormProps) {
	const { from, to } = range;
	const hintId = useId();
	const [weekly, setWeekly] = useState(false);
	const [end, setEnd] = useState<End>("never");
	const [count, setCount] = useState("4");
	const [date, setDate] = useState(() => addDays(to, 21));

	const days = daysBetween(from, to).length;
	// Longer stretches would run into their own next week.
	const canRepeat = days <= 7;
	const repeats = canRepeat && weekly;
	const label = describeWeekly({ startsOn: from, days });

	let endsOn: string | null = null;
	let problem: string | null = null;
	if (end === "count") {
		const times = Number(count);
		if (Number.isInteger(times) && times >= 1 && times <= MAX_REPEATS) {
			endsOn = addDays(to, (times - 1) * 7);
		} else {
			problem = `Hãy điền từ 1 đến ${MAX_REPEATS} lần.`;
		}
	} else if (end === "date") {
		if (!isDay(date)) problem = "Hãy điền ngày kết thúc.";
		else if (date < to)
			problem = `Ngày kết thúc phải từ ${formatDay(to)} trở đi.`;
		else endsOn = date;
	}
	const invalid = repeats && problem !== null;

	return (
		<form
			noValidate
			className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (invalid) return;
				onChange({
					type: "add",
					from,
					to,
					repeat: repeats ? { endsOn } : null,
				});
			}}
		>
			{canRepeat && (
				<Select
					value={weekly ? "weekly" : "once"}
					onValueChange={(value) => setWeekly(value === "weekly")}
				>
					<SelectTrigger aria-label="Lặp lại" className="w-full sm:w-auto">
						<SelectValue />
					</SelectTrigger>
					<SelectContent position="popper">
						<SelectItem value="once">Không lặp lại</SelectItem>
						<SelectItem value="weekly">
							{label[0].toUpperCase() + label.slice(1)}
						</SelectItem>
					</SelectContent>
				</Select>
			)}
			{repeats && (
				<div className="flex w-full flex-wrap items-center gap-2 text-sm sm:w-auto">
					<Select value={end} onValueChange={(value) => setEnd(value as End)}>
						<SelectTrigger
							aria-label="Kết thúc"
							className="min-w-40 flex-1 sm:w-56 sm:flex-none"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent position="popper">
							<SelectItem value="never">Không bao giờ kết thúc</SelectItem>
							<SelectItem value="count">Kết thúc sau số lần</SelectItem>
							<SelectItem value="date">Đến hết ngày</SelectItem>
						</SelectContent>
					</Select>
					{end === "count" && (
						<>
							<Input
								aria-label="Số lần"
								aria-describedby={hintId}
								type="number"
								inputMode="numeric"
								min={1}
								max={MAX_REPEATS}
								value={count}
								onChange={(event) => setCount(event.target.value)}
								className="w-16"
							/>
							lần
						</>
					)}
					{end === "date" && (
						<Input
							aria-label="Ngày kết thúc"
							aria-describedby={hintId}
							type="date"
							min={to}
							value={date}
							onChange={(event) => setDate(event.target.value)}
							className="min-w-40 flex-1 sm:w-40 sm:flex-none"
						/>
					)}
				</div>
			)}
			<p
				id={hintId}
				className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground"
			>
				{!repeats
					? "Khi báo bận, bạn sẽ không nhận yêu cầu trực thay."
					: (problem ?? `Bận ${label}, ${describeEnd(endsOn, from)}.`)}
			</p>
			<Button type="submit" disabled={invalid} className="ml-auto">
				Báo bận
			</Button>
		</form>
	);
}

/** Frees busy days. If they repeat, asks how many of them. */
export function RemoveBusy({
	range,
	onChange,
	busy,
}: BusyFormProps & { busy: Busy }) {
	const weekly = busy.weekly.filter((one) => recursWithin(one, range));
	const several = range.from !== range.to;
	const remove = (scope: RemoveScope, label: ReactNode) => (
		<Button
			variant={weekly.length > 0 ? "outline" : "default"}
			onClick={() => onChange({ type: "remove", ...range, scope })}
		>
			{label}
		</Button>
	);

	if (weekly.length === 0) {
		return (
			<div className="flex flex-wrap items-center gap-3 px-4 py-3">
				<p className="mr-auto min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
					Bạn đang báo bận, nên không nhận yêu cầu trực thay.
				</p>
				{remove("these", "Tôi rảnh lại")}
			</div>
		);
	}

	const [first] = weekly;
	return (
		<div className="grid gap-3 px-4 py-3">
			<p className="text-sm text-muted-foreground">
				{weekly.length === 1
					? `Bạn đang báo bận ${describeWeekly(first)}, ${describeEnd(first.endsOn, range.from)}.`
					: "Những ngày này lặp lại hằng tuần."}{" "}
				Bạn muốn bỏ báo bận ngày nào?
			</p>
			<div className="grid gap-2 sm:flex sm:flex-wrap">
				{remove("these", several ? "Chỉ những ngày này" : "Chỉ ngày này")}
				{remove(
					"later",
					several ? `Từ ${formatDay(range.from)} trở đi` : "Từ ngày này trở đi",
				)}
				{remove("all", "Tất cả các tuần")}
			</div>
		</div>
	);
}
