import { useSuspenseQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	Link,
	redirect,
	useRouter,
} from "@tanstack/react-router";
import { useId, useState } from "react";

import { Field, FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { useAction } from "#/hooks/use-action";
import { PASSWORD_MAX, PASSWORD_MIN } from "#/lib/password-rules";
import { freshSessionQuery, unlinkedPeopleQuery } from "#/lib/queries";
import { signUp } from "#/server/auth.functions";

export const Route = createFileRoute("/_auth/signup")({
	beforeLoad: async ({ context }) => {
		if (await context.queryClient.fetchQuery(freshSessionQuery)) {
			throw redirect({ to: "/duty" });
		}
	},
	loader: async ({ context }) => {
		await context.queryClient.fetchQuery(unlinkedPeopleQuery);
	},
	component: SignupPage,
});

/** The choice for someone the administrators have not added. */
const NEW_PERSON = "new";

function SignupPage() {
	const router = useRouter();
	const { queryClient } = Route.useRouteContext();
	const { pending, error, run } = useAction();
	const { data: people } = useSuspenseQuery(unlinkedPeopleQuery);
	const [picked, setPicked] = useState("");
	// Someone else may have just signed up under the picked name.
	const choice =
		picked === NEW_PERSON || people.some(({ id }) => id === picked)
			? picked
			: "";
	const isNew = people.length === 0 || choice === NEW_PERSON;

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
								person: isNew
									? { name: String(form.get("name")) }
									: { id: choice },
								email: String(form.get("email")),
								password: String(form.get("password")),
							},
						}),
					);
					if (done) {
						queryClient.clear();
						await router.navigate({ to: "/duty" });
					} else {
						await queryClient.invalidateQueries({
							queryKey: unlinkedPeopleQuery.queryKey,
						});
					}
				}}
			>
				{people.length > 0 && (
					<PersonSelect people={people} value={choice} onChange={setPicked} />
				)}
				{isNew && (
					<Field
						label="Tên"
						name="name"
						autoComplete="name"
						maxLength={80}
						hint="Tên này hiện trên lịch trực nhà."
					/>
				)}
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

function PersonSelect({
	people,
	value,
	onChange,
}: {
	people: { id: string; name: string }[];
	value: string;
	onChange: (value: string) => void;
}) {
	const id = useId();
	return (
		<div className="grid gap-2">
			<Label htmlFor={id}>Bạn là ai?</Label>
			<Select required name="person" value={value} onValueChange={onChange}>
				<SelectTrigger
					id={id}
					aria-describedby={`${id}-hint`}
					className="w-full bg-card"
				>
					<SelectValue placeholder="Chọn tên của bạn" />
				</SelectTrigger>
				<SelectContent position="popper">
					{people.map((person) => (
						<SelectItem key={person.id} value={person.id}>
							{person.name}
						</SelectItem>
					))}
					<SelectSeparator />
					<SelectItem value={NEW_PERSON}>Không có tên tôi</SelectItem>
				</SelectContent>
			</Select>
			<p id={`${id}-hint`} className="text-sm text-muted-foreground">
				Chọn đúng tên mình để giữ những ngày trực đã xếp cho bạn.
			</p>
		</div>
	);
}
