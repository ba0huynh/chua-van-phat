import {
	useMutation,
	useMutationState,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";

import { applyBusyChange, type BusyChange } from "#/lib/busy";
import { busyDaysQuery } from "#/lib/queries";
import { setBusyDays } from "#/server/swap.functions";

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

	const busy = useMutationState({
		filters: { mutationKey, status: "pending" },
		select: (mutation) => mutation.state.variables as BusyChange,
	}).reduce(applyBusyChange, saved);

	return { busy, change: mutate, failed: isError };
}
