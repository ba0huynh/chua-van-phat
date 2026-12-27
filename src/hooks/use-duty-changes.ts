import {
	useMutation,
	useMutationState,
	useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

import type { Shift } from "#/components/duty-calendar";
import type { DutyType } from "#/lib/duty";
import { type DutyPlan, extendTurn, planDays } from "#/lib/duty-plan";
import { dutyKey } from "#/lib/queries";
import {
	assignDuty,
	extendDuty,
	type getDutySummary,
} from "#/server/duty.functions";

export interface Person {
	id: string;
	name: string;
}

type Assign = { type: "assign"; dutyType: DutyType } & DutyPlan<Person>;
type Extend = {
	type: "extend";
	dutyType: DutyType;
	date: string;
	person: Person;
	days: number;
};
export type DutyChange = Assign | Extend;

type DutySummary = Awaited<ReturnType<typeof getDutySummary>>;

const mutationKey = ["duty-change"];

function saveChange(change: DutyChange) {
	if (change.type === "extend") {
		const { dutyType, date, person, days } = change;
		return extendDuty({
			data: { type: dutyType, date, userId: person.id, days },
		});
	}
	const { dutyType, from, to, people, gap = 0 } = change;
	return assignDuty({
		data: {
			type: dutyType,
			from,
			to,
			people: people.map(({ id }) => id),
			gap,
		},
	});
}

/**
 * Optimistic roster changes. Unsaved changes are never written to the query
 * cache; they are applied on top of it while rendering. A failed save therefore
 * undoes itself, even with several saves in flight.
 */
export function useDutyChanges() {
	const queryClient = useQueryClient();
	const [failed, setFailed] = useState<DutyChange | null>(null);

	const { mutate } = useMutation({
		mutationKey,
		// Saves run one at a time, so overlapping changes land in click order.
		scope: { id: "duty-change" },
		mutationFn: saveChange,
		onMutate: () => setFailed(null),
		onError: (_error, change) => setFailed(change),
		// Awaited, so a change stays applied until the saved data has arrived.
		onSettled: () =>
			queryClient.invalidateQueries({ queryKey: dutyKey, refetchType: "all" }),
	});

	const pending = useMutationState({
		filters: { mutationKey, status: "pending" },
		select: (mutation) => mutation.state.variables as DutyChange,
	});

	return { save: mutate, pending, failed };
}

const covers = (change: Assign, day: string) =>
	day >= change.from && day <= change.to;

const newShift = (date: string, { id, name }: Person): Shift => ({
	date,
	userId: id,
	name,
	previousName: null,
});

function applyExtend(shifts: Shift[], month: string, change: Extend): Shift[] {
	// Later months also depend on days not loaded here, and wait for the save.
	if (!change.date.startsWith(month)) return shifts;
	const roster = new Map(shifts.map((shift) => [shift.date, shift]));
	if (roster.get(change.date)?.userId !== change.person.id) return shifts;
	for (const { date, person } of extendTurn(roster, {
		date: change.date,
		days: change.days,
		person: newShift(change.date, change.person),
	})) {
		if (date.startsWith(month)) roster.set(date, { ...person, date });
	}
	return [...roster.values()];
}

export function applyToMonth(
	shifts: Shift[],
	month: string,
	dutyType: DutyType,
	changes: DutyChange[],
): Shift[] {
	return changes
		.filter((change) => change.dutyType === dutyType)
		.reduce((current, change) => {
			if (change.type === "extend") return applyExtend(current, month, change);
			const kept = current.filter((shift) => !covers(change, shift.date));
			const added = planDays(change)
				.filter(({ date }) => date.startsWith(month))
				.map(({ date, person }) => newShift(date, person));
			return [...kept, ...added];
		}, shifts);
}

export function applyToSummary(
	summary: DutySummary,
	/** Null when nobody is signed in. */
	myId: string | null,
	dutyType: DutyType,
	changes: DutyChange[],
): DutySummary {
	return changes
		.filter((change) => change.dutyType === dutyType)
		.reduce((current, change) => {
			// Needs the whole roster, so this one waits for the save.
			if (change.type === "extend") return current;
			const { today } = current;
			const days = planDays(change);
			const onDuty = days.find(({ date }) => date === today);
			return {
				today,
				onDuty: covers(change, today)
					? onDuty
						? newShift(today, onDuty.person)
						: null
					: current.onDuty,
				myDays: [
					...current.myDays.filter((day) => !covers(change, day)),
					...days
						.filter(({ date, person }) => person.id === myId && date >= today)
						.map(({ date }) => date),
				].sort(),
			};
		}, summary);
}
