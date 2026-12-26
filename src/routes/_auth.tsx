import { createFileRoute, Link, Outlet } from "@tanstack/react-router";

import { APP_NAME } from "#/lib/app";

export const Route = createFileRoute("/_auth")({ component: AuthLayout });

function AuthLayout() {
	return (
		<div className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-[2fr_3fr] md:grid-rows-1">
			<div className="flex items-end bg-primary px-6 py-5 text-primary-foreground md:p-12">
				<p className="text-2xl leading-tight font-extrabold text-balance md:text-5xl md:leading-tight">
					{APP_NAME}
				</p>
			</div>
			<main className="px-6 py-8 md:flex md:items-end md:p-12">
				<div className="w-full max-w-sm">
					<Outlet />
					<p className="mt-6 text-sm">
						<Link to="/duty" className="underline underline-offset-4">
							Xem lịch trực nhà
						</Link>
					</p>
				</div>
			</main>
		</div>
	);
}
