import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

import type { DayRange, Shift } from "#/components/duty-calendar";
import { SelectionPanel } from "#/components/selection-panel";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import type { DutyChange, Person } from "#/hooks/use-duty-changes";
import {
	addDays,
	daysBetween,
	formatDay,
	formatDayAfter,
	isDay,
} from "#/lib/dates";
import { MAX_EXTEND_DAYS, MAX_PLAN_DAYS } from "#/lib/duty-plan";
import { dutyMembersQuery } from "#/lib/queries";
import { cn } from "#/lib/utils";

const isCount = (value: number, max: number) =>
	Number.isInteger(value) && value >= 1 && value <= max;

/** The ways to fill the selected days. Phones have room for one at a time. */
const WAYS = {
	extend: "Trực thêm",
	one: "Một người",
	rotation: "Theo thứ tự",
};
type Way = keyof typeof WAYS;

export function AssignBar({
	hidden,
	selection,
	shift,
	rotation,
	onSave,
	onCancel,
}: {
	hidden: boolean;
	selection: DayRange;
	/** Who is on duty, when a single assigned day is selected. */
	shift: Shift | undefined;
	rotation: Person[];
	onSave: (change: DutyChange) => void;
	onCancel: () => void;
}) {
	const [chosenWay, setWay] = useState<Way>("one");
	const way = chosenWay === "extend" && !shift ? "one" : chosenWay;
	const onlyFor = (section: Way) => cn(section !== way && "max-sm:hidden");

	return (
		<SelectionPanel
			label="Phân công trực nhà"
			selection={selection}
			hidden={hidden}
			actions={
				<>
					<Button
						variant="outline"
						onClick={() => onSave({ type: "assign", ...selection, people: [] })}
					>
						Xóa phân công
					</Button>
					<Button variant="ghost" onClick={onCancel}>
						Hủy
					</Button>
				</>
			}
		>
			<fieldset className="flex gap-1 px-3 py-1.5 sm:hidden">
				<legend className="sr-only">Cách phân công</legend>
				{(Object.keys(WAYS) as Way[])
					.filter((option) => option !== "extend" || shift)
					.map((option) => (
						<Button
							key={option}
							size="sm"
							variant={option === way ? "secondary" : "ghost"}
							aria-pressed={option === way}
							className="flex-1"
							onClick={() => setWay(option)}
						>
							{WAYS[option]}
						</Button>
					))}
			</fieldset>
			{shift && (
				<div className={onlyFor("extend")}>
					<ExtendTurn shift={shift} onSave={onSave} />
				</div>
			)}
			<div className={onlyFor("one")}>
				<OnePerson selection={selection} onSave={onSave} />
			</div>
			<div className={onlyFor("rotation")}>
				<Rotation selection={selection} rotation={rotation} onSave={onSave} />
			</div>
		</SelectionPanel>
	);
}

function ExtendTurn({
	shift,
	onSave,
}: {
	shift: Shift;
	onSave: (change: DutyChange) => void;
}) {
	const inputId = useId();
	const [value, setValue] = useState("1");
	const days = Number(value);
	const valid = isCount(days, MAX_EXTEND_DAYS);
	const { date, userId, name } = shift;

	return (
		<form
			noValidate
			className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (!valid) return;
				onSave({ type: "extend", date, person: { id: userId, name }, days });
			}}
		>
			<label
				htmlFor={inputId}
				className="w-full text-sm font-medium sm:w-auto sm:min-w-24"
			>
				{name} trực thêm
			</label>
			<div className="flex items-center gap-2 text-sm">
				<Input
					id={inputId}
					type="number"
					inputMode="numeric"
					min={1}
					max={MAX_EXTEND_DAYS}
					value={value}
					onChange={(event) => setValue(event.target.value)}
					className="w-16"
				/>
				ngày
			</div>
			<Button type="submit" className="ml-auto" disabled={!valid}>
				Trực thêm
			</Button>
			<p className="w-full text-sm text-muted-foreground">
				{valid
					? `Những người trực ngay sau đó lùi lại ${days} ngày.`
					: `Hãy điền từ 1 đến ${MAX_EXTEND_DAYS} ngày.`}
			</p>
		</form>
	);
}

function OnePerson({
	selection,
	onSave,
}: {
	selection: DayRange;
	onSave: (change: DutyChange) => void;
}) {
	const { data: members, isError } = useQuery(dutyMembersQuery);
	const [userId, setUserId] = useState("");
	const person = members?.find((member) => member.id === userId);

	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
			<p className="hidden w-24 text-sm font-medium sm:block">Một người</p>
			<Select value={userId} onValueChange={setUserId} disabled={!members}>
				<SelectTrigger
					aria-label="Người trực"
					className="min-w-0 flex-1 sm:max-w-56"
				>
					<SelectValue
						placeholder={
							isError ? "Không tải được danh sách" : "Chọn người trực"
						}
					/>
				</SelectTrigger>
				<SelectContent position="popper">
					{members?.map((member) => (
						<SelectItem key={member.id} value={member.id}>
							{member.name}
							{member.email && (
								<span className="text-muted-foreground">{member.email}</span>
							)}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<Button
				className="ml-auto"
				disabled={!person}
				onClick={() =>
					person &&
					onSave({
						type: "assign",
						...selection,
						people: [{ id: person.id, name: person.name }],
					})
				}
			>
				Phân công
			</Button>
		</div>
	);
}

type EndType = "rounds" | "date";

/**
 * Takes turns from the selected day until everyone has had a number of rounds,
 * or until a date. Selecting several days sets that date.
 */
function Rotation({
	selection,
	rotation,
	onSave,
}: {
	selection: DayRange;
	rotation: Person[];
	onSave: (change: DutyChange) => void;
}) {
	const [firstId, setFirstId] = useState<string | null>(null);
	const [rounds, setRounds] = useState("1");
	/** Holds for one selection only; a new one sets the end again. */
	const [end, setEnd] = useState<{
		selection: DayRange;
		type: EndType;
		date: string;
	} | null>(null);

	if (rotation.length === 0) {
		return (
			<p className="px-4 py-3 text-sm text-muted-foreground">
				Muốn mọi người thay phiên nhau, hãy thêm họ vào mục Thứ tự trực.
			</p>
		);
	}

	const { from } = selection;
	// Falls back to the top of the list, also when the chosen person was removed.
	const firstIndex = Math.max(
		rotation.findIndex(({ id }) => id === firstId),
		0,
	);
	const { type: endType, date: endDate } =
		end?.selection === selection
			? end
			: {
					type: from === selection.to ? ("rounds" as const) : ("date" as const),
					date: selection.to,
				};
	const lastDay = addDays(from, MAX_PLAN_DAYS - 1);

	let to: string | null = null;
	if (endType === "date") {
		if (isDay(endDate)) to = endDate;
	} else if (isCount(Number(rounds), MAX_PLAN_DAYS)) {
		to = addDays(from, Number(rounds) * rotation.length - 1);
	}
	const problem =
		to === null
			? "Hãy điền lúc kết thúc."
			: to < from
				? `Ngày kết thúc phải từ ${formatDay(from)} trở đi.`
				: to > lastDay
					? `Mỗi lần chỉ xếp được tối đa ${MAX_PLAN_DAYS} ngày.`
					: null;

	return (
		<form
			noValidate
			className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (to === null || problem) return;
				onSave({
					type: "assign",
					from,
					to,
					people: [
						...rotation.slice(firstIndex),
						...rotation.slice(0, firstIndex),
					],
				});
			}}
		>
			<p className="hidden w-24 text-sm font-medium sm:block">Theo thứ tự</p>
			<Select value={rotation[firstIndex].id} onValueChange={setFirstId}>
				<SelectTrigger aria-label="Bắt đầu với" className="w-full sm:w-56">
					<span className="truncate">
						Bắt đầu với <SelectValue />
					</span>
				</SelectTrigger>
				<SelectContent position="popper">
					{rotation.map((person) => (
						<SelectItem key={person.id} value={person.id}>
							{person.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 text-sm sm:pl-27 xl:w-auto xl:pl-0">
				<Select
					value={endType}
					onValueChange={(type) =>
						setEnd({ selection, type: type as EndType, date: endDate })
					}
				>
					<SelectTrigger
						aria-label="Kết thúc"
						className="min-w-0 flex-1 sm:w-56 sm:flex-none"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent position="popper">
						<SelectItem value="rounds">Kết thúc sau số vòng</SelectItem>
						<SelectItem value="date">Kết thúc vào ngày</SelectItem>
					</SelectContent>
				</Select>
				{endType === "rounds" ? (
					<div className="flex items-center gap-2">
						<Input
							aria-label="Số vòng"
							type="number"
							inputMode="numeric"
							min={1}
							max={MAX_PLAN_DAYS}
							value={rounds}
							onChange={(event) => setRounds(event.target.value)}
							className="w-16"
						/>
						vòng
					</div>
				) : (
					<Input
						aria-label="Ngày kết thúc"
						type="date"
						min={from}
						max={lastDay}
						value={endDate}
						onChange={(event) =>
							setEnd({ selection, type: "date", date: event.target.value })
						}
						className="w-40"
					/>
				)}
			</div>
			<p className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
				{to === null || problem
					? problem
					: `Xếp ${daysBetween(from, to).length} ngày, đến hết ${formatDayAfter(to, from)}, thay cả những ngày đã có người.`}
			</p>
			<Button type="submit" className="ml-auto" disabled={problem !== null}>
				Bắt đầu từ {formatDay(from)}
			</Button>
		</form>
	);
}
