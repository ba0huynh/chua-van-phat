import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { Person } from "#/hooks/use-duty-changes";
import { dutyRotationQuery } from "#/lib/queries";
import { saveDutyRotation } from "#/server/duty.functions";

const mutationKey = ["rotation-change"];

/** The rotation order, with changes shown at once and undone if saving fails. */
export function useRotation(enabled: boolean) {
	const queryClient = useQueryClient();
	const { data: saved, isError: loadFailed } = useQuery({
		...dutyRotationQuery,
		enabled,
	});
	// Local state rather than the query cache, which updates a moment too late:
	// a dropped row would jump back for one frame.
	const [draft, setDraft] = useState<Person[] | null>(null);
	const [saveFailed, setSaveFailed] = useState(false);

	const { mutate } = useMutation({
		mutationKey,
		scope: { id: "rotation-change" },
		mutationFn: (order: Person[]) =>
			saveDutyRotation({ data: { userIds: order.map(({ id }) => id) } }),
		onError: () => setSaveFailed(true),
		onSettled: async () => {
			await queryClient.invalidateQueries({
				queryKey: dutyRotationQuery.queryKey,
			});
			// Keep showing the draft while a newer order is still being saved.
			if (queryClient.isMutating({ mutationKey }) === 1) setDraft(null);
		},
	});

	function changeOrder(order: Person[]) {
		setSaveFailed(false);
		setDraft(order);
		mutate(order);
	}

	return { order: draft ?? saved, changeOrder, loadFailed, saveFailed };
}
