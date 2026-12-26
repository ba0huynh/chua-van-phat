import {
	useMutation,
	useMutationState,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";

import type { DayRange } from "#/components/duty-calendar";
import { daysBetween } from "#/lib/dates";
import { busyDaysQuery } from "#/lib/queries";
import { setBusyDays } from "#/server/swap.functions";

type BusyChange = DayRange & { busy: boolean };

const mutationKey = ["busy-change"];

/** My busy days, with unsaved changes applied; see useDutyChanges. */
export function useBusyDays() {
	const queryClient = useQueryClient();
	const { data: saved } = useSuspenseQuery(busyDaysQuery);

	const { mutate, isError } = useMutation({
		mutationKey,
		scope: { id: "busy-change" },
		mutationFn: (change: BusyChange) => setBusyDays({ data: change }),
		onSettled: () =>
			Promise.all([
				queryClient.invalidateQueries({ queryKey: busyDaysQuery.queryKey }),
				// Being busy also hides other people's requests for that day.
				queryClient.invalidateQueries({ queryKey: ["swaps"] }),
			]),
	});

	const pending = useMutationState({
		filters: { mutationKey, status: "pending" },
		select: (mutation) => mutation.state.variables as BusyChange,
	});

	const days = new Set(saved);
	for (const { from, to, busy } of pending) {
		for (const day of daysBetween(from, to)) {
			if (busy) days.add(day);
			else days.delete(day);
		}
	}
	return { days, setBusy: mutate, failed: isError };
}
