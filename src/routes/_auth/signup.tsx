import {
	createFileRoute,
	Link,
	redirect,
	useRouter,
} from "@tanstack/react-router";

import { Field, FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { useAction } from "#/hooks/use-action";
import { PASSWORD_MAX, PASSWORD_MIN } from "#/lib/password-rules";
import { freshSessionQuery } from "#/lib/queries";
import { signUp } from "#/server/auth.functions";

export const Route = createFileRoute("/_auth/signup")({
	beforeLoad: async ({ context }) => {
		if (await context.queryClient.fetchQuery(freshSessionQuery)) {
			throw redirect({ to: "/duty" });
		}
	},
	component: SignupPage,
});

function SignupPage() {
	const router = useRouter();
	const { queryClient } = Route.useRouteContext();
	const { pending, error, run } = useAction();

	return (
		<>
			<h1 className="text-2xl font-semibold">Tạo tài khoản</h1>
			<form
				method="post"
				className="mt-6 grid gap-5"
				onSubmit={async (event) => {
					event.preventDefault();
					const form = new FormData(event.currentTarget);
					const done = await run(() =>
						signUp({
							data: {
								name: String(form.get("name")),
								email: String(form.get("email")),
								password: String(form.get("password")),
							},
						}),
					);
					if (done) {
						queryClient.clear();
						await router.navigate({ to: "/duty" });
					}
				}}
			>
				<Field
					label="Tên"
					name="name"
					autoComplete="name"
					maxLength={80}
					hint="Tên này hiện trên lịch trực nhà."
				/>
				<Field label="Email" name="email" type="email" autoComplete="email" />
				<Field
					label="Mật khẩu"
					name="password"
					type="password"
					autoComplete="new-password"
					minLength={PASSWORD_MIN}
					maxLength={PASSWORD_MAX}
					hint={`Ít nhất ${PASSWORD_MIN} ký tự.`}
				/>
				<FormError>{error}</FormError>
				<Button type="submit" size="lg" disabled={pending}>
					Tạo tài khoản
				</Button>
			</form>
			<p className="mt-6 text-sm">
				Đã có tài khoản?{" "}
				<Link to="/login" className="underline underline-offset-4">
					Đăng nhập
				</Link>
			</p>
		</>
	);
}
