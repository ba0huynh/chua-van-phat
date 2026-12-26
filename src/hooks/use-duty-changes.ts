import {
	useMutation,
	useMutationState,
	useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

import type { Shift } from "#/components/duty-calendar";
import { type DutyPlan, planDays } from "#/lib/duty-plan";
import { dutyKey } from "#/lib/queries";
import { assignDuty, type getDutySummary } from "#/server/duty.functions";

export interface Person {
	id: string;
	name: string;
}

export type DutyChange = DutyPlan<Person>;

type DutySummary = Awaited<ReturnType<typeof getDutySummary>>;

const mutationKey = ["duty-change"];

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
		mutationFn: (change: DutyChange) =>
			assignDuty({
				data: { ...change, people: change.people.map(({ id }) => id) },
			}),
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

const covers = (change: DutyChange, day: string) =>
	day >= change.from && day <= change.to;

export function applyToMonth(
	shifts: Shift[],
	month: string,
	changes: DutyChange[],
): Shift[] {
	return changes.reduce((current, change) => {
		const kept = current.filter((shift) => !covers(change, shift.date));
		const added = planDays(change)
			.filter(({ date }) => date.startsWith(month))
			.map(({ date, person }) => ({
				date,
				userId: person.id,
				name: person.name,
			}));
		return [...kept, ...added];
	}, shifts);
}

export function applyToSummary(
	summary: DutySummary,
	myId: string,
	changes: DutyChange[],
): DutySummary {
	return changes.reduce((current, change) => {
		const { today } = current;
		const days = planDays(change);
		const onDuty = days.find(({ date }) => date === today);
		return {
			today,
			onDuty: covers(change, today)
				? onDuty
					? { date: today, userId: onDuty.person.id, name: onDuty.person.name }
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
