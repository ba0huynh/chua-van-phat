import { daysBetween } from "./dates";

export interface DutyPlan<Person> {
	from: string;
	to: string;
	/** Take turns in this order, starting over at the end. Empty clears the days. */
	people: Person[];
	/** How many days in a row each person takes. */
	daysEach: number;
}

/** Shared by the server and the optimistic UI, so both give the same roster. */
export function planDays<Person>(plan: DutyPlan<Person>) {
	const { from, to, people, daysEach } = plan;
	if (people.length === 0) return [];
	return daysBetween(from, to).map((date, i) => ({
		date,
		person: people[Math.floor(i / daysEach) % people.length],
	}));
}
