import { QueryClient } from "@tanstack/react-query";
import { isRedirect } from "@tanstack/react-router";

export function getContext() {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: {
				// Cached pages open instantly and refresh behind the scenes once
				// their data is older than this.
				staleTime: 30_000,
				retry: (failures, error) =>
					!import.meta.env.SSR && !isRedirect(error) && failures < 1,
			},
		},
	});

	return { queryClient };
}
