import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Field, FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { useAction } from "#/hooks/use-action";
import { PASSWORD_MAX, PASSWORD_MIN } from "#/lib/password-rules";
import { resetPassword } from "#/server/auth.functions";

export const Route = createFileRoute("/_auth/reset-password")({
	validateSearch: (search) => ({ token: String(search.token ?? "") }),
	component: ResetPasswordPage,
});

function ResetPasswordPage() {
	const { token } = Route.useSearch();
	const { pending, error, run } = useAction();
	const [done, setDone] = useState(false);

	if (done) {
		return (
			<>
				<h1 className="text-2xl font-semibold">Đã đặt mật khẩu mới</h1>
				<output className="mt-4 block">
					Các thiết bị đang đăng nhập đều đã được đăng xuất.
				</output>
				<Button asChild size="lg" className="mt-6">
					<Link to="/login">Đăng nhập</Link>
				</Button>
			</>
		);
	}

	return (
		<>
			<h1 className="text-2xl font-semibold">Đặt mật khẩu mới</h1>
			<form
				method="post"
				className="mt-6 grid gap-5"
				onSubmit={async (event) => {
					event.preventDefault();
					const password = String(
						new FormData(event.currentTarget).get("password"),
					);
					if (await run(() => resetPassword({ data: { token, password } }))) {
						setDone(true);
					}
				}}
			>
				<Field
					label="Mật khẩu mới"
					name="password"
					type="password"
					autoComplete="new-password"
					minLength={PASSWORD_MIN}
					maxLength={PASSWORD_MAX}
					hint={`Ít nhất ${PASSWORD_MIN} ký tự.`}
				/>
				<FormError>{error}</FormError>
				<Button type="submit" size="lg" disabled={pending}>
					Đặt mật khẩu mới
				</Button>
			</form>
			<p className="mt-6 text-sm">
				<Link to="/forgot-password" className="underline underline-offset-4">
					Gửi lại liên kết khác
				</Link>
			</p>
		</>
	);
}
