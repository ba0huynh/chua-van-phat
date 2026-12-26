import { type ReactNode, useEffect, useRef } from "react";

import type { DayRange } from "#/components/duty-calendar";
import { daysBetween, formatRange } from "#/lib/dates";
import { cn } from "#/lib/utils";

/** What can be done with the selected days: a sheet at the bottom on phones. */
export function SelectionPanel({
	label,
	selection,
	hidden,
	actions,
	children,
}: {
	label: string;
	selection: DayRange;
	/** Out of the way while dragging, but keeping its space so nothing jumps. */
	hidden: boolean;
	actions: ReactNode;
	children: ReactNode;
}) {
	const panelRef = useRef<HTMLElement>(null);
	const { from, to } = selection;
	const count = daysBetween(from, to).length;

	// Scrolls the selected day out from behind the panel, also when the panel
	// grows.
	useEffect(() => {
		const panel = panelRef.current;
		const day = document.querySelector(`[data-day="${to}"]`);
		if (hidden || !day || !panel) return;
		const observer = new ResizeObserver(() => {
			const covered =
				day.getBoundingClientRect().bottom +
				8 -
				panel.getBoundingClientRect().top;
			if (covered <= 0) return;
			const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
			window.scrollBy({ top: covered, behavior: still ? "instant" : "smooth" });
		});
		observer.observe(panel);
		return () => observer.disconnect();
	}, [hidden, to]);

	return (
		<section
			ref={panelRef}
			aria-label={label}
			className={cn(
				"sticky bottom-(--tab-bar) z-10 -mx-4 mt-4 max-h-[65dvh] divide-y overflow-y-auto rounded-t-xl border-t border-primary bg-card shadow-[0_-6px_16px_rgb(0_0_0/0.12)] sm:bottom-4 sm:mx-0 sm:rounded-md sm:border sm:shadow-lg",
				hidden && "invisible",
			)}
		>
			<div className="flex flex-wrap items-center gap-2 px-4 py-2 sm:py-3">
				<p className="mr-auto font-semibold tabular-nums">
					{formatRange(selection)}
					{count > 1 && ` (${count} ngày)`}
				</p>
				{actions}
			</div>
			{children}
		</section>
	);
}
