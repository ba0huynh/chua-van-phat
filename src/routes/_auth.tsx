import { createFileRoute, Outlet } from "@tanstack/react-router";

import { APP_NAME } from "#/lib/app";

export const Route = createFileRoute("/_auth")({ component: AuthLayout });

function AuthLayout() {
	return (
		<div className="grid min-h-dvh md:grid-cols-[2fr_3fr]">
			<div className="flex items-end bg-primary px-6 py-8 text-primary-foreground md:p-12">
				<p className="text-3xl leading-tight font-extrabold text-balance md:text-5xl md:leading-tight">
					{APP_NAME}
				</p>
			</div>
			<main className="px-6 py-10 md:flex md:items-end md:p-12">
				<div className="w-full max-w-sm">
					<Outlet />
				</div>
			</main>
		</div>
	);
}
