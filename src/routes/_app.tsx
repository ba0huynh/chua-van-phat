import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	Link,
	Outlet,
	useRouter,
} from "@tanstack/react-router";
import { ArrowLeftRightIcon, CalendarDaysIcon, UsersIcon } from "lucide-react";
import { Button } from "#/components/ui/button";
import { useRefreshOnPush } from "#/hooks/use-refresh-on-push";
import { APP_NAME } from "#/lib/app";
import { can } from "#/lib/permissions";
import { forgetDevice } from "#/lib/push";
import { sessionQuery, swapsQuery } from "#/lib/queries";
import { needsMe } from "#/lib/swap";
import { signOut } from "#/server/auth.functions";

export const Route = createFileRoute("/_app")({
	// Null when nobody is signed in; pages that need someone are in _member.
	beforeLoad: async ({ context }) => ({
		user: await context.queryClient.query({
			...sessionQuery,
			staleTime: "static",
		}),
	}),
	component: AppLayout,
});

// A tab bar at the bottom of the screen on phones, links in the header above.
const nav =
	"fixed inset-x-0 bottom-0 z-20 flex h-(--tab-bar) border-t bg-card pb-[env(safe-area-inset-bottom)] text-foreground sm:static sm:h-auto sm:gap-6 sm:border-0 sm:bg-transparent sm:pb-0 sm:text-primary-foreground";
const navLink =
	"flex flex-1 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-muted-foreground data-[status=active]:border-primary data-[status=active]:text-primary sm:flex-none sm:flex-row sm:border-t-0 sm:border-b-2 sm:py-1 sm:text-sm sm:text-primary-foreground/80 sm:hover:text-primary-foreground sm:data-[status=active]:border-saffron sm:data-[status=active]:text-primary-foreground";
const navIcon = "size-5 sm:hidden";

function AppLayout() {
	const { queryClient } = Route.useRouteContext();
	const router = useRouter();
	useRefreshOnPush();
	// Refreshed when the window regains focus, so a changed role or an ended
	// session shows up without reloading.
	const { data: user } = useSuspenseQuery(sessionQuery);
	const { data: swaps } = useQuery({ ...swapsQuery, enabled: user !== null });
	const waiting =
		(user && swaps?.filter((swap) => needsMe(swap, user.id)).length) || 0;

	return (
		<>
			<header className="bg-primary text-primary-foreground">
				<div className="mx-auto flex min-h-14 max-w-6xl items-center gap-4 px-4 py-1.5 sm:gap-8">
					<span className="shrink-0 font-extrabold">{APP_NAME}</span>
					{user && (
						<nav data-tab-bar className={nav}>
							<Link to="/duty" className={navLink}>
								<CalendarDaysIcon className={navIcon} />
								Trực nhà
							</Link>
							<Link to="/swaps" className={navLink}>
								<ArrowLeftRightIcon className={navIcon} />
								<span>
									Đổi ca
									{waiting > 0 && (
										<span className="ml-1.5 rounded-full bg-saffron px-1.5 text-xs font-semibold text-foreground tabular-nums">
											{waiting}
											<span className="sr-only"> việc cần bạn</span>
										</span>
									)}
								</span>
							</Link>
							{can(user.role, "users:manage") && (
								<Link to="/users" className={navLink}>
									<UsersIcon className={navIcon} />
									Thành viên
								</Link>
							)}
						</nav>
					)}
					<div className="ml-auto flex min-w-0 items-center gap-3">
						{user ? (
							<>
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
							</>
						) : (
							<Button asChild size="sm" variant="secondary">
								<Link to="/login">Đăng nhập</Link>
							</Button>
						)}
					</div>
				</div>
			</header>
			<main className="mx-auto max-w-6xl px-4 pt-4 pb-[calc(var(--tab-bar)+1.5rem)] sm:pt-6 md:py-10">
				<Outlet />
			</main>
		</>
	);
}
