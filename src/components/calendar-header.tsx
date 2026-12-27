import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { Switch } from "#/components/ui/switch";
import { setLunar, useLunar } from "#/hooks/use-lunar";
import { formatMonth, shiftMonth } from "#/lib/dates";

/** What is above a month calendar: its title, the lunar option and the month. */
export function CalendarHeader({
	title,
	to,
	month,
}: {
	title: string;
	to: "/duty" | "/swaps";
	month: string;
}) {
	const showLunar = useLunar();

	return (
		<div className="mb-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 sm:mb-4">
			<h1 className="w-full text-xl font-semibold sm:mr-auto sm:w-auto sm:text-2xl">
				{title} {formatMonth(month).toLowerCase()}
			</h1>
			<Label className="cursor-pointer pointer-coarse:min-h-11">
				<Switch checked={showLunar} onCheckedChange={setLunar} />
				Âm lịch
			</Label>
			<nav aria-label="Chọn tháng" className="flex gap-2">
				<Button asChild variant="outline" size="icon">
					<Link
						to={to}
						search={(prev) => ({ ...prev, month: shiftMonth(month, -1) })}
						aria-label="Tháng trước"
					>
						<ChevronLeftIcon />
					</Link>
				</Button>
				<Button asChild variant="outline">
					<Link to={to} search={(prev) => ({ ...prev, month: undefined })}>
						Tháng này
					</Link>
				</Button>
				<Button asChild variant="outline" size="icon">
					<Link
						to={to}
						search={(prev) => ({ ...prev, month: shiftMonth(month, 1) })}
						aria-label="Tháng sau"
					>
						<ChevronRightIcon />
					</Link>
				</Button>
			</nav>
		</div>
	);
}
