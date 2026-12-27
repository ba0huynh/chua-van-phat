import { addDays, daysBetween } from "./dates";

/** The longest stretch that can be assigned in one go. */
export const MAX_PLAN_DAYS = 366;

/** The most days a turn can be extended by in one go. */
export const MAX_EXTEND_DAYS = 31;

/** The most empty days that can be left between consecutive turns. */
export const MAX_GAP_DAYS = 30;

export interface DutyPlan<Person> {
	from: string;
	to: string;
	/** Take turns in this order, starting over at the end. Empty clears the days. */
	people: Person[];
	/** Empty days left between turns (0 = every day). */
	gap?: number;
}

/** Shared by the server and the optimistic UI, so both give the same roster. */
export function planDays<Person>(plan: DutyPlan<Person>) {
	const { from, to, people, gap = 0 } = plan;
	if (people.length === 0) return [];
	const step = gap + 1;
	const all = daysBetween(from, to);
	const planned: { date: string; person: Person }[] = [];
	for (let i = 0, turn = 0; i < all.length; i += step, turn++) {
		planned.push({ date: all[i], person: people[turn % people.length] });
	}
	return planned;
}

/**
 * Gives `person`, who is on duty on `date`, that many more days after it.
 * Everyone after them moves later in the same order, until unassigned days take up the
 * difference. Returns only the days that need writing.
 */
export function extendTurn<Person>(
	roster: Map<string, Person>,
	{ date, days, person }: { date: string; days: number; person: Person },
) {
	const moved: { date: string; person: Person }[] = [];
	const waiting = Array<Person>(days).fill(person);
	for (let day = addDays(date, 1); ; day = addDays(day, 1)) {
		const displaced = roster.get(day);
		if (displaced !== undefined) waiting.push(displaced);
		const next = waiting.shift();
		if (next === undefined) return moved;
		moved.push({ date: day, person: next });
	}
}
