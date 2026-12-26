import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Field, FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { useAction } from "#/hooks/use-action";
import { requestPasswordReset } from "#/server/auth.functions";

export const Route = createFileRoute("/_auth/forgot-password")({
	component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
	const { pending, error, run } = useAction();
	const [sentTo, setSentTo] = useState<string | null>(null);

	return (
		<>
			<h1 className="text-2xl font-semibold">Quên mật khẩu</h1>
			{sentTo ? (
				<output className="mt-4 block leading-relaxed">
					Nếu <strong className="font-semibold">{sentTo}</strong> có tài khoản,
					bạn sẽ nhận được email kèm liên kết đặt lại mật khẩu trong vài phút.
					Không thấy thì hãy xem cả thư rác.
				</output>
			) : (
				<form
					method="post"
					className="mt-6 grid gap-5"
					onSubmit={async (event) => {
						event.preventDefault();
						const email = String(
							new FormData(event.currentTarget).get("email"),
						);
						const done = await run(() =>
							requestPasswordReset({ data: { email } }),
						);
						if (done) setSentTo(email);
					}}
				>
					<Field
						label="Email"
						name="email"
						type="email"
						autoComplete="email"
						hint="Chúng tôi sẽ gửi liên kết đặt lại mật khẩu đến email này."
					/>
					<FormError>{error}</FormError>
					<Button type="submit" size="lg" disabled={pending}>
						Gửi liên kết
					</Button>
				</form>
			)}
			<p className="mt-6 text-sm">
				<Link to="/login" className="underline underline-offset-4">
					Về trang đăng nhập
				</Link>
			</p>
		</>
	);
}
