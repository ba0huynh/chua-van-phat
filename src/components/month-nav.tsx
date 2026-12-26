import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "#/components/ui/button";
import { shiftMonth } from "#/lib/dates";

export function MonthNav({
	to,
	month,
}: {
	to: "/duty" | "/swaps";
	month: string;
}) {
	return (
		<nav aria-label="Chọn tháng" className="flex gap-2">
			<Button asChild variant="outline" size="icon">
				<Link
					to={to}
					search={{ month: shiftMonth(month, -1) }}
					aria-label="Tháng trước"
				>
					<ChevronLeftIcon />
				</Link>
			</Button>
			<Button asChild variant="outline">
				<Link to={to}>Tháng này</Link>
			</Button>
			<Button asChild variant="outline" size="icon">
				<Link
					to={to}
					search={{ month: shiftMonth(month, 1) }}
					aria-label="Tháng sau"
				>
					<ChevronRightIcon />
				</Link>
			</Button>
		</nav>
	);
}
