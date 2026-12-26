import { queryOptions } from "@tanstack/react-query";

import { getSessionUser } from "#/server/auth.functions";
import {
	getDutyMonth,
	getDutyRotation,
	getDutySummary,
	listDutyMembers,
} from "#/server/duty.functions";
import { listUsers } from "#/server/users.functions";

export const sessionQuery = queryOptions({
	queryKey: ["session"],
	queryFn: () => getSessionUser(),
	staleTime: 60_000,
});

/** For the login page, which must not trust a session that may have ended. */
export const freshSessionQuery = { ...sessionQuery, staleTime: 0 };

/** Prefix shared by everything that changes when duty days are reassigned. */
export const dutyKey = ["duty"] as const;

export const dutyMonthQuery = (month: string) =>
	queryOptions({
		queryKey: [...dutyKey, "month", month],
		queryFn: () => getDutyMonth({ data: { month } }),
	});

export const dutySummaryQuery = queryOptions({
	queryKey: [...dutyKey, "summary"],
	queryFn: () => getDutySummary(),
});

export const dutyMembersQuery = queryOptions({
	queryKey: ["duty-members"],
	queryFn: () => listDutyMembers(),
});

export const dutyRotationQuery = queryOptions({
	queryKey: ["duty-rotation"],
	queryFn: () => getDutyRotation(),
});

export const usersQuery = queryOptions({
	queryKey: ["users"],
	queryFn: () => listUsers(),
});
