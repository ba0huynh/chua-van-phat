import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { Person } from "#/hooks/use-duty-changes";
import type { DutyType } from "#/lib/duty";
import { dutyRotationQuery } from "#/lib/queries";
import { saveDutyRotation } from "#/server/duty.functions";

/** The rotation order for one duty type, with optimistic reordering. */
export function useRotation(type: DutyType, enabled: boolean) {
	const queryClient = useQueryClient();
	const query = dutyRotationQuery(type);
	const mutationKey = ["rotation-change", type] as const;
	const { data: saved, isError: loadFailed } = useQuery({
		...query,
		enabled,
	});
	// Local state rather than the query cache, which updates a moment too late:
	// a dropped row would jump back for one frame.
	const [draft, setDraft] = useState<{
		type: DutyType;
		order: Person[];
	} | null>(null);
	const [saveFailed, setSaveFailed] = useState(false);

	const { mutate } = useMutation({
		mutationKey,
		scope: { id: `rotation-change-${type}` },
		mutationFn: (order: Person[]) =>
			saveDutyRotation({ data: { type, userIds: order.map(({ id }) => id) } }),
		onError: () => setSaveFailed(true),
		onSettled: async () => {
			await queryClient.invalidateQueries({ queryKey: query.queryKey });
			// Keep showing the draft while a newer order is still being saved.
			if (queryClient.isMutating({ mutationKey }) === 1) {
				setDraft((current) => (current?.type === type ? null : current));
			}
		},
	});

	function changeOrder(order: Person[]) {
		setSaveFailed(false);
		setDraft({ type, order });
		mutate(order);
	}

	return {
		order: draft?.type === type ? draft.order : saved,
		changeOrder,
		loadFailed,
		saveFailed,
	};
}
