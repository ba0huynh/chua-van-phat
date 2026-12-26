import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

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
import type { DutyChange, Person } from "#/hooks/use-duty-changes";
import { daysBetween, formatDay, formatRange, monthBounds } from "#/lib/dates";
import { dutyMembersQuery } from "#/lib/queries";

const MAX_DAYS_EACH = 31;

export function AssignBar({
	selection,
	rotation,
	onSave,
	onCancel,
}: {
	selection: DayRange;
	rotation: Person[];
	onSave: (change: DutyChange) => void;
	onCancel: () => void;
}) {
	const count = daysBetween(selection.from, selection.to).length;

	return (
		<section
			aria-label="Phân công trực nhà"
			className="sticky bottom-4 z-10 mt-4 divide-y rounded-md border border-primary bg-card shadow-lg"
		>
			<div className="flex flex-wrap items-center gap-2 px-4 py-3">
				<p className="mr-auto font-semibold tabular-nums">
					{formatRange(selection)}
					{count > 1 && ` (${count} ngày)`}
				</p>
				<Button
					variant="outline"
					onClick={() => onSave({ ...selection, people: [], daysEach: 1 })}
				>
					Xóa phân công
				</Button>
				<Button variant="ghost" onClick={onCancel}>
					Hủy
				</Button>
			</div>
			<OnePerson selection={selection} onSave={onSave} />
			<Rotation selection={selection} rotation={rotation} onSave={onSave} />
		</section>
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
			<p className="w-full text-sm font-medium sm:w-24">Một người</p>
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
							<span className="text-muted-foreground">{member.email}</span>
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
						...selection,
						people: [{ id: person.id, name: person.name }],
						daysEach: 1,
					})
				}
			>
				Phân công
			</Button>
		</div>
	);
}

/** Fills the selected range, or from the selected day to the end of its month. */
function Rotation({
	selection,
	rotation,
	onSave,
}: {
	selection: DayRange;
	rotation: Person[];
	onSave: (change: DutyChange) => void;
}) {
	const daysEachId = useId();
	const [firstId, setFirstId] = useState<string | null>(null);
	const [daysEach, setDaysEach] = useState("1");

	if (rotation.length === 0) {
		return (
			<p className="px-4 py-3 text-sm text-muted-foreground">
				Muốn mọi người thay phiên nhau, hãy thêm họ vào mục Thứ tự trực.
			</p>
		);
	}

	const { from } = selection;
	const to =
		from === selection.to ? monthBounds(from.slice(0, 7)).last : selection.to;
	// Falls back to the top of the list, also when the chosen person was removed.
	const firstIndex = Math.max(
		rotation.findIndex(({ id }) => id === firstId),
		0,
	);
	const days = Number(daysEach);
	const valid = Number.isInteger(days) && days >= 1 && days <= MAX_DAYS_EACH;

	return (
		<form
			className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
			onSubmit={(event) => {
				event.preventDefault();
				onSave({
					from,
					to,
					people: [
						...rotation.slice(firstIndex),
						...rotation.slice(0, firstIndex),
					],
					daysEach: days,
				});
			}}
		>
			<p className="w-full text-sm font-medium sm:w-24">Theo thứ tự</p>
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
			<div className="flex items-center gap-2 text-sm">
				<label htmlFor={daysEachId}>Mỗi người</label>
				<Input
					id={daysEachId}
					type="number"
					min={1}
					max={MAX_DAYS_EACH}
					required
					value={daysEach}
					onChange={(event) => setDaysEach(event.target.value)}
					className="w-16"
				/>
				ngày
			</div>
			<Button type="submit" className="ml-auto" disabled={!valid}>
				Bắt đầu từ {formatDay(from)}
			</Button>
			<p className="w-full text-sm text-muted-foreground">
				Xếp đến {formatDay(to)}, thay cả những ngày đã có người.
			</p>
		</form>
	);
}
