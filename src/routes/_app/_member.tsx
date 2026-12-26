import { useSuspenseQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	Navigate,
	Outlet,
	redirect,
} from "@tanstack/react-router";

import { sessionQuery } from "#/lib/queries";

/** Pages in this folder are only for people who are signed in. */
export const Route = createFileRoute("/_app/_member")({
	beforeLoad: ({ context: { user }, location }) => {
		if (!user) {
			throw redirect({ to: "/login", search: { redirect: location.href } });
		}
		return { user };
	},
	component: MemberLayout,
});

function MemberLayout() {
	const { data: user } = useSuspenseQuery(sessionQuery);
	return user ? <Outlet /> : <Navigate to="/login" />;
}
