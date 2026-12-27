import { queryOptions } from "@tanstack/react-query";

import { DEFAULT_DUTY_TYPE, type DutyType } from "#/lib/duty";
import { getSessionUser, listUnlinkedPeople } from "#/server/auth.functions";
import {
	getDutyMonth,
	getDutyRotation,
	getDutySummary,
	listDutyMembers,
} from "#/server/duty.functions";
import { getPushConfig } from "#/server/push.functions";
import {
	getBusyDays,
	getHelperQr,
	getMyQr,
	listSwaps,
} from "#/server/swap.functions";
import { listUsers } from "#/server/users.functions";

export const sessionQuery = queryOptions({
	queryKey: ["session"],
	queryFn: () => getSessionUser(),
	staleTime: 60_000,
});

/** For the login page, which must not trust a session that may have ended. */
export const freshSessionQuery = { ...sessionQuery, staleTime: 0 };

/** For the sign-up page: names that nobody has linked an account to yet. */
export const unlinkedPeopleQuery = queryOptions({
	queryKey: ["unlinked-people"],
	queryFn: () => listUnlinkedPeople(),
});

/** Prefix shared by everything that changes when duty days are reassigned. */
export const dutyKey = ["duty"] as const;
export const dutyRotationKey = ["duty-rotation"] as const;

export const dutyMonthQuery = (
	month: string,
	type: DutyType = DEFAULT_DUTY_TYPE,
) =>
	queryOptions({
		queryKey: [...dutyKey, type, "month", month],
		queryFn: () => getDutyMonth({ data: { month, type } }),
	});

export const dutySummaryQuery = (type: DutyType = DEFAULT_DUTY_TYPE) =>
	queryOptions({
		queryKey: [...dutyKey, type, "summary"],
		queryFn: () => getDutySummary({ data: { type } }),
	});

export const dutyMembersQuery = queryOptions({
	queryKey: ["duty-members"],
	queryFn: () => listDutyMembers(),
});

export const dutyRotationQuery = (type: DutyType = DEFAULT_DUTY_TYPE) =>
	queryOptions({
		queryKey: [...dutyRotationKey, type],
		queryFn: () => getDutyRotation({ data: { type } }),
	});

export const usersQuery = queryOptions({
	queryKey: ["users"],
	queryFn: () => listUsers(),
});

export const pushConfigQuery = queryOptions({
	queryKey: ["push-config"],
	queryFn: () => getPushConfig(),
	staleTime: Number.POSITIVE_INFINITY,
});

/** Polled, since other people move swaps forward. */
export const swapsQuery = queryOptions({
	queryKey: ["swaps"],
	queryFn: () => listSwaps(),
	refetchInterval: 30_000,
});

export const busyDaysQuery = queryOptions({
	queryKey: ["busy-days"],
	queryFn: () => getBusyDays(),
});

export const myQrQuery = queryOptions({
	queryKey: ["my-qr"],
	queryFn: () => getMyQr(),
});

export const helperQrQuery = (requestId: string, helperId: string | null) =>
	queryOptions({
		queryKey: ["helper-qr", requestId, helperId],
		queryFn: () => getHelperQr({ data: { requestId } }),
	});
