import {
	type Announcements,
	closestCenter,
	DndContext,
	type DragEndEvent,
	KeyboardSensor,
	MouseSensor,
	TouchSensor,
	type UniqueIdentifier,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import {
	arrayMove,
	SortableContext,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQuery } from "@tanstack/react-query";
import { GripVerticalIcon, XIcon } from "lucide-react";

import { FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import type { Person } from "#/hooks/use-duty-changes";
import type { useRotation } from "#/hooks/use-rotation";
import { DUTY_TYPE_INFO, type DutyType } from "#/lib/duty";
import { dutyMembersQuery } from "#/lib/queries";
import { cn } from "#/lib/utils";

/** The list people take turns from. Drag to reorder, or use the keyboard. */
export function RotationOrder({
	type,
	order,
	changeOrder,
	loadFailed,
	saveFailed,
}: { type: DutyType } & ReturnType<typeof useRotation>) {
	const info = DUTY_TYPE_INFO[type];
	const { data: members = [] } = useQuery(dutyMembersQuery);
	const sensors = useSensors(
		// A small distance or delay keeps clicks and touch scrolling working.
		useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
		useSensor(TouchSensor, {
			activationConstraint: { delay: 180, tolerance: 6 },
		}),
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
		}),
	);

	const people = order ?? [];
	const others = members
		.filter((member) => !people.some(({ id }) => id === member.id))
		.map(({ id, name }) => ({ id, name }));

	const indexOf = (id: UniqueIdentifier) =>
		people.findIndex((person) => person.id === id);
	const nameOf = (id: UniqueIdentifier) => people[indexOf(id)]?.name;

	function onDragEnd({ active, over }: DragEndEvent) {
		if (over && active.id !== over.id) {
			changeOrder(arrayMove(people, indexOf(active.id), indexOf(over.id)));
		}
	}

	const announcements: Announcements = {
		onDragStart: ({ active }) => `Đang di chuyển ${nameOf(active.id)}.`,
		onDragOver: ({ active, over }) =>
			over
				? `${nameOf(active.id)} ở vị trí ${indexOf(over.id) + 1}.`
				: undefined,
		onDragEnd: ({ active, over }) =>
			over
				? `Đã đặt ${nameOf(active.id)} vào vị trí ${indexOf(over.id) + 1}.`
				: undefined,
		onDragCancel: ({ active }) => `Đã hủy di chuyển ${nameOf(active.id)}.`,
	};

	return (
		<section aria-labelledby="rotation-title" className="min-w-0">
			<h2 id="rotation-title" className="font-semibold">
				Thứ tự {info.action}
			</h2>
			<p className="mt-1 text-sm text-muted-foreground">
				{order?.length === 0
					? `Chưa có ai. Thêm những người sẽ thay phiên nhau ${info.action}.`
					: "Kéo để đổi thứ tự. Hết danh sách thì quay lại người đầu."}
			</p>
			<FormError>
				{loadFailed && !order && "Không tải được thứ tự."}
				{saveFailed && "Không lưu được, thứ tự đã trả lại như cũ."}
			</FormError>

			<DndContext
				id={`rotation-${type}`}
				sensors={sensors}
				collisionDetection={closestCenter}
				onDragEnd={onDragEnd}
				accessibility={{
					announcements,
					screenReaderInstructions: {
						draggable:
							"Nhấn phím cách để nhấc lên, phím mũi tên để di chuyển, phím cách lần nữa để đặt xuống, Escape để hủy.",
					},
				}}
			>
				<SortableContext items={people} strategy={verticalListSortingStrategy}>
					<ol className="mt-3 grid grid-cols-1 gap-1">
						{people.map((person, index) => (
							<RotationRow
								key={person.id}
								person={person}
								position={index + 1}
								onRemove={() =>
									changeOrder(people.filter(({ id }) => id !== person.id))
								}
							/>
						))}
					</ol>
				</SortableContext>
			</DndContext>

			{order && others.length > 0 && (
				<div className="mt-3 grid gap-2">
					<Select
						value=""
						onValueChange={(id) => {
							const added = others.find((person) => person.id === id);
							if (added) changeOrder([...people, added]);
						}}
					>
						<SelectTrigger
							aria-label="Thêm người vào thứ tự"
							className="w-full bg-card"
						>
							<SelectValue placeholder="Thêm người" />
						</SelectTrigger>
						<SelectContent position="popper">
							{others.map((person) => (
								<SelectItem key={person.id} value={person.id}>
									{person.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Button
						variant="outline"
						onClick={() => changeOrder([...people, ...others])}
					>
						Thêm tất cả
					</Button>
				</div>
			)}
		</section>
	);
}

function RotationRow({
	person,
	position,
	onRemove,
}: {
	person: Person;
	position: number;
	onRemove: () => void;
}) {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id: person.id });

	return (
		<li
			ref={setNodeRef}
			style={{ transform: CSS.Translate.toString(transform), transition }}
			className={cn(
				"flex items-center rounded-md border bg-card",
				isDragging && "relative z-10 border-primary shadow-lg",
			)}
		>
			<button
				type="button"
				{...attributes}
				{...listeners}
				aria-label={`${position}. ${person.name}, di chuyển`}
				className="flex min-w-0 flex-1 cursor-grab touch-manipulation items-center gap-2 rounded-md py-2 pl-2 pointer-coarse:py-3 text-left text-sm outline-none select-none focus-visible:ring-3 focus-visible:ring-ring active:cursor-grabbing"
			>
				<GripVerticalIcon className="size-4 shrink-0 text-lam" />
				<span className="w-5 shrink-0 text-right font-semibold tabular-nums">
					{position}
				</span>
				<span className="truncate">{person.name}</span>
			</button>
			<Button
				variant="ghost"
				size="icon-sm"
				className="mr-1 text-muted-foreground"
				aria-label={`Bỏ ${person.name} khỏi thứ tự`}
				onClick={onRemove}
			>
				<XIcon />
			</Button>
		</li>
	);
}
