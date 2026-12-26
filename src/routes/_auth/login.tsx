import {
	createFileRoute,
	Link,
	redirect,
	useRouter,
} from "@tanstack/react-router";

import { Field, FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { useAction } from "#/hooks/use-action";
import { freshSessionQuery } from "#/lib/queries";
import { safeRedirect } from "#/lib/redirect";
import { signIn } from "#/server/auth.functions";

export const Route = createFileRoute("/_auth/login")({
	validateSearch: (search): { redirect?: string } => ({
		redirect: safeRedirect(search.redirect),
	}),
	beforeLoad: async ({ context, search }) => {
		if (await context.queryClient.fetchQuery(freshSessionQuery)) {
			throw redirect({ href: search.redirect ?? "/duty" });
		}
	},
	component: LoginPage,
});

function LoginPage() {
	const router = useRouter();
	const { queryClient } = Route.useRouteContext();
	const search = Route.useSearch();
	const { pending, error, run } = useAction();

	return (
		<>
			<h1 className="text-2xl font-semibold">Đăng nhập</h1>
			<form
				method="post"
				className="mt-6 grid gap-5"
				onSubmit={async (event) => {
					event.preventDefault();
					const form = new FormData(event.currentTarget);
					const done = await run(() =>
						signIn({
							data: {
								email: String(form.get("email")),
								password: String(form.get("password")),
							},
						}),
					);
					if (done) {
						queryClient.clear();
						await router.navigate({ href: search.redirect ?? "/duty" });
					}
				}}
			>
				<Field label="Email" name="email" type="email" autoComplete="email" />
				<Field
					label="Mật khẩu"
					name="password"
					type="password"
					autoComplete="current-password"
				/>
				<FormError>{error}</FormError>
				<Button type="submit" size="lg" disabled={pending}>
					Đăng nhập
				</Button>
			</form>
			<p className="mt-6 flex flex-wrap justify-between gap-3 text-sm">
				<Link to="/forgot-password" className="underline underline-offset-4">
					Quên mật khẩu?
				</Link>
				<Link to="/signup" className="underline underline-offset-4">
					Tạo tài khoản
				</Link>
			</p>
		</>
	);
}
