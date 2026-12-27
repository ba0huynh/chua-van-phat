export const DUTY_TYPES = ["house", "vacuum"] as const;
export type DutyType = (typeof DUTY_TYPES)[number];

export const DEFAULT_DUTY_TYPE: DutyType = "house";

export const isDutyType = (value: unknown): value is DutyType =>
	typeof value === "string" &&
	(DUTY_TYPES as readonly string[]).includes(value);

export const DUTY_TYPE_INFO: Record<
	DutyType,
	{
		/** Capitalized name shown on tabs and headings. */
		label: string;
		/** Lowercase verb phrase used in sentences and reminders. */
		action: string;
		/** Whether rotation scheduling allows leaving empty days between turns. */
		hasGap: boolean;
		/** Whether shifts of this type can be swapped on `/swaps`. */
		swappable: boolean;
	}
> = {
	house: {
		label: "Trực nhà",
		action: "trực nhà",
		hasGap: false,
		swappable: true,
	},
	vacuum: {
		label: "Hút thảm",
		action: "hút thảm",
		hasGap: true,
		swappable: false,
	},
};
