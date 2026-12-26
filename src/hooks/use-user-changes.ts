import {
	useMutation,
	useMutationState,
	useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

import type { Role } from "#/lib/permissions";
import {
	dutyKey,
	dutyMembersQuery,
	dutyRotationQuery,
	sessionQuery,
	usersQuery,
} from "#/lib/queries";
import {
	createUser,
	deleteUser,
	type listUsers,
	setUserRole,
	unlinkUser,
	updateUser,
} from "#/server/users.functions";

type User = Awaited<ReturnType<typeof listUsers>>[number];

export type UserChange =
	| {
			type: "create";
			name: string;
			/** Null to add only the person, who can sign up later. */
			account: { email: string; password: string; role: Role } | null;
	  }
	| { type: "update"; userId: string; name: string; email: string | null }
	| { type: "unlink"; userId: string }
	| { type: "set-role"; userId: string; role: Role }
	| { type: "delete"; userId: string };

/** A failure whose message was written for the person using the page. */
class ExpectedError extends Error {}

const errorMessage = (error: Error) =>
	error instanceof ExpectedError
		? error.message
		: "Không lưu được thay đổi, đã trả lại như cũ. Hãy thử lại.";

const mutationKey = ["user-change"];

async function saveChange(change: UserChange) {
	switch (change.type) {
		case "create": {
			const { type: _, ...data } = change;
			const { error } = await createUser({ data });
			if (error) throw new ExpectedError(error);
			return;
		}
		case "update": {
			const { type: _, ...data } = change;
			const { error } = await updateUser({ data });
			if (error) throw new ExpectedError(error);
			return;
		}
		case "set-role":
			return setUserRole({
				data: { userId: change.userId, role: change.role },
			});
		case "unlink":
			return unlinkUser({ data: { userId: change.userId } });
		case "delete":
			return deleteUser({ data: { userId: change.userId } });
	}
}

export function useUserChange() {
	const queryClient = useQueryClient();
	const [error, setError] = useState<string | null>(null);

	const { mutate, isPending } = useMutation({
		mutationKey,
		scope: { id: "user-change" },
		// Do not keep a new member's password in memory once it is saved.
		gcTime: 0,
		mutationFn: saveChange,
		onMutate: () => setError(null),
		onError: (cause) => setError(errorMessage(cause)),
		onSettled: (_data, _error, change) =>
			Promise.all([
				queryClient.invalidateQueries({ queryKey: usersQuery.queryKey }),
				queryClient.invalidateQueries({ queryKey: dutyMembersQuery.queryKey }),
				queryClient.invalidateQueries({
					queryKey: dutyRotationQuery.queryKey,
				}),
				// The header shows the signed-in person's own name.
				change.type === "update" &&
					queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey }),
				// The roster shows names, and loses the days of a deleted person.
				(change.type === "update" || change.type === "delete") &&
					queryClient.invalidateQueries({
						queryKey: dutyKey,
						refetchType: "all",
					}),
			]),
	});

	return { save: mutate, isPending, error, clearError: () => setError(null) };
}

export type OptimisticUser = User & { isNew?: boolean };

function applyChange(
	users: OptimisticUser[],
	change: UserChange,
): OptimisticUser[] {
	switch (change.type) {
		case "create": {
			const { name, account } = change;
			return users.concat({
				id: `new-${users.length}`,
				name,
				email: account?.email ?? null,
				role: account?.role ?? "user",
				isNew: true,
			});
		}
		case "update": {
			const { userId, name, email } = change;
			return users.map((user) =>
				user.id === userId ? { ...user, name, email } : user,
			);
		}
		case "unlink":
			return users.map((user) =>
				user.id === change.userId
					? { ...user, email: null, role: "user" }
					: user,
			);
		case "set-role":
			return users.map((user) =>
				user.id === change.userId ? { ...user, role: change.role } : user,
			);
		case "delete":
			return users.filter((user) => user.id !== change.userId);
	}
}

/** The list with unsaved changes applied; see useDutyChanges for the approach. */
export function useOptimisticUsers(users: User[]) {
	return useMutationState({
		filters: { mutationKey, status: "pending" },
		select: (mutation) => mutation.state.variables as UserChange,
	}).reduce<OptimisticUser[]>(applyChange, users);
}
