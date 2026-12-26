import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { dutyKey, swapsQuery } from "#/lib/queries";

/** A notification means someone changed something, so show it right away. */
export function useRefreshOnPush() {
	const queryClient = useQueryClient();
	useEffect(() => {
		const worker = navigator.serviceWorker;
		if (!worker) return;
		const refresh = () => {
			void queryClient.invalidateQueries({ queryKey: swapsQuery.queryKey });
			void queryClient.invalidateQueries({ queryKey: dutyKey });
		};
		worker.addEventListener("message", refresh);
		return () => worker.removeEventListener("message", refresh);
	}, [queryClient]);
}
