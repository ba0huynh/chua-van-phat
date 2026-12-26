import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	Link,
	Navigate,
	Outlet,
	redirect,
	useRouter,
} from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { useRefreshOnPush } from "#/hooks/use-refresh-on-push";
import { APP_NAME } from "#/lib/app";
import { can } from "#/lib/permissions";
import { forgetDevice } from "#/lib/push";
import { sessionQuery, swapsQuery } from "#/lib/queries";
import { needsMe } from "#/lib/swap";
import { signOut } from "#/server/auth.functions";

export const Route = createFileRoute("/_app")({
	beforeLoad: async ({ context, location }) => {
		const user = await context.queryClient.query({
			...sessionQuery,
			staleTime: "static",
		});
		if (!user) {
			throw redirect({ to: "/login", search: { redirect: location.href } });
		}
		return { user };
	},
	component: AppLayout,
});

const navLink =
	"border-b-2 border-transparent py-1 text-sm font-medium text-primary-foreground/80 hover:text-primary-foreground data-[status=active]:border-saffron data-[status=active]:text-primary-foreground";

function AppLayout() {
	const { queryClient } = Route.useRouteContext();
	const router = useRouter();
	useRefreshOnPush();
	// Refreshed when the window regains focus, so a changed role or an ended
	// session shows up without reloading.
	const { data: user } = useSuspenseQuery(sessionQuery);
	const { data: swaps } = useQuery({ ...swapsQuery, enabled: user !== null });
	if (!user) return <Navigate to="/login" />;
	const waiting = swaps?.filter((swap) => needsMe(swap, user.id)).length ?? 0;

	return (
		<>
			<header className="bg-primary text-primary-foreground">
				<div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3">
					<span className="font-extrabold">{APP_NAME}</span>
					<nav className="order-last flex w-full gap-6 sm:order-none sm:w-auto">
						<Link to="/duty" className={navLink}>
							Trực nhà
						</Link>
						<Link to="/swaps" className={navLink}>
							Đổi ca
							{waiting > 0 && (
								<span className="ml-1.5 rounded-full bg-saffron px-1.5 text-xs font-semibold text-foreground tabular-nums">
									{waiting}
									<span className="sr-only"> việc cần bạn</span>
								</span>
							)}
						</Link>
						{can(user.role, "users:manage") && (
							<Link to="/users" className={navLink}>
								Thành viên
							</Link>
						)}
					</nav>
					<div className="ml-auto flex items-center gap-3">
						<span className="max-w-40 truncate text-sm">{user.name}</span>
						<Button
							size="sm"
							variant="secondary"
							onClick={async () => {
								// The next person on this device must not get my reminders.
								await forgetDevice().catch(console.error);
								await signOut();
								await router.navigate({ to: "/login" });
								queryClient.clear();
							}}
						>
							Đăng xuất
						</Button>
					</div>
				</div>
			</header>
			<main className="mx-auto max-w-6xl px-4 py-6 md:py-10">
				<Outlet />
			</main>
		</>
	);
}
