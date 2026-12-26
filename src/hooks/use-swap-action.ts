import { useQueryClient } from "@tanstack/react-query";

import { dutyKey, swapsQuery } from "#/lib/queries";
import { useAction } from "./use-action";

/**
 * Runs one step of a swap. These are not optimistic: money changes hands, so
 * the page only shows what is really saved.
 */
export function useSwapAction() {
	const queryClient = useQueryClient();
	const { pending, error, run } = useAction();

	const act = (step: () => Promise<{ error: string | null }>) =>
		run(async () => {
			const result = await step();
			// Also after a refusal: it means something else has changed.
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: swapsQuery.queryKey }),
				queryClient.invalidateQueries({ queryKey: dutyKey }),
			]);
			return result;
		});

	return { pending, error, act };
}
