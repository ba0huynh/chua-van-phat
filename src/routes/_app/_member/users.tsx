import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";

import { Field, FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Switch } from "#/components/ui/switch";
import {
	type OptimisticUser,
	useOptimisticUsers,
	useUserChange,
} from "#/hooks/use-user-changes";
import { PASSWORD_MAX, PASSWORD_MIN } from "#/lib/password-rules";
import { can, ROLE_LABELS, ROLES, type Role } from "#/lib/permissions";
import { usersQuery } from "#/lib/queries";

export const Route = createFileRoute("/_app/_member/users")({
	beforeLoad: ({ context }) => {
		if (!can(context.user.role, "users:manage")) {
			throw redirect({ to: "/duty" });
		}
	},
	loader: async ({ context }) => {
		await context.queryClient.query({ ...usersQuery, staleTime: "static" });
	},
	component: UsersPage,
});

function RoleSelect({
	label,
	value,
	disabled,
	onChange,
}: {
	label: string;
	value: Role;
	disabled?: boolean;
	onChange: (role: Role) => void;
}) {
	return (
		<Select
			value={value}
			disabled={disabled}
			onValueChange={(role) => onChange(role as Role)}
		>
			<SelectTrigger aria-label={label} className="w-36 bg-card">
				<SelectValue />
			</SelectTrigger>
			<SelectContent position="popper">
				{ROLES.map((role) => (
					<SelectItem key={role} value={role}>
						{ROLE_LABELS[role]}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function UsersPage() {
	const { data: savedUsers } = useSuspenseQuery(usersQuery);
	const users = useOptimisticUsers(savedUsers);
	const { user: me } = Route.useRouteContext();
	const { save, error } = useUserChange();

	return (
		<div className="grid gap-10 lg:grid-cols-[1fr_20rem] lg:items-start">
			<section>
				<h1 className="text-2xl font-semibold">Thành viên</h1>
				<div className="mt-4 mb-3">
					<FormError>{error}</FormError>
				</div>
				<ul className="divide-y rounded-md border bg-card">
					{users.map((user) => (
						<UserRow
							key={user.id}
							user={user}
							isMe={user.id === me.id}
							save={save}
						/>
					))}
				</ul>
			</section>
			<AddUserForm />
		</div>
	);
}

type Details = { name: string; email: string | null };

function UserRow({
	user,
	isMe,
	save,
}: {
	user: OptimisticUser;
	isMe: boolean;
	/** Reports errors above the list, since deleting removes this row. */
	save: ReturnType<typeof useUserChange>["save"];
}) {
	const details = useUserChange();
	/** What the form starts with; null while it is closed. */
	const [draft, setDraft] = useState<Details | null>(null);
	const editButton = useRef<HTMLButtonElement>(null);

	const close = () => {
		setDraft(null);
		// The button is back on the page only after this render.
		requestAnimationFrame(() => editButton.current?.focus());
	};

	if (draft) {
		return (
			<li className="px-4 py-4">
				<EditUserForm
					draft={draft}
					error={details.error}
					onUnlink={
						user.email === null || isMe
							? undefined
							: () => {
									const question = `Gỡ tài khoản của ${user.name}? Người này sẽ không đăng nhập được nữa. Tên và các ngày trực vẫn giữ nguyên.`;
									if (!window.confirm(question)) return;
									details.clearError();
									close();
									save({ type: "unlink", userId: user.id });
								}
					}
					onCancel={() => {
						details.clearError();
						close();
					}}
					onSubmit={(next) => {
						details.clearError();
						close();
						if (next.name === user.name && next.email === user.email) return;
						details.save(
							{ type: "update", userId: user.id, ...next },
							// Reopen with what was typed, so it can be corrected.
							{ onError: () => setDraft((current) => current ?? next) },
						);
					}}
				/>
			</li>
		);
	}

	return (
		<li className="flex flex-wrap items-center gap-3 px-4 py-3">
			<div className="min-w-0 flex-1 basis-48">
				<p className="truncate font-medium">
					{user.name}
					{isMe && " (bạn)"}
				</p>
				<p className="truncate text-sm text-muted-foreground">
					{user.email ?? "Chưa có tài khoản"}
				</p>
			</div>
			{user.email !== null && (
				<RoleSelect
					label={`Vai trò của ${user.name}`}
					value={user.role}
					disabled={user.isNew || isMe}
					onChange={(role) => save({ type: "set-role", userId: user.id, role })}
				/>
			)}
			<div className="flex gap-2">
				<Button
					ref={editButton}
					variant="outline"
					aria-label={`Sửa ${user.name}`}
					disabled={user.isNew}
					onClick={() => setDraft({ name: user.name, email: user.email })}
				>
					Sửa
				</Button>
				<Button
					variant="outline"
					aria-label={`Xóa ${user.name}`}
					disabled={user.isNew || isMe}
					onClick={() => {
						const question = `Xóa ${user.name}? Các ngày trực của người này cũng bị xóa.`;
						if (window.confirm(question)) {
							save({ type: "delete", userId: user.id });
						}
					}}
				>
					Xóa
				</Button>
			</div>
		</li>
	);
}

// Defined once, so a later render does not move the focus back.
const focusOnOpen = (input: HTMLInputElement | null) => input?.focus();

function EditUserForm({
	draft,
	error,
	onUnlink,
	onCancel,
	onSubmit,
}: {
	draft: Details;
	error: string | null;
	/** Missing when there is no account that may be removed. */
	onUnlink: (() => void) | undefined;
	onCancel: () => void;
	onSubmit: (details: Details) => void;
}) {
	return (
		<form
			method="post"
			aria-label={`Sửa ${draft.name}`}
			className="grid gap-4"
			onSubmit={(event) => {
				event.preventDefault();
				const form = new FormData(event.currentTarget);
				onSubmit({
					name: String(form.get("name")).trim(),
					email:
						draft.email === null
							? null
							: String(form.get("email")).trim().toLowerCase(),
				});
			}}
		>
			<div className="grid gap-4 sm:grid-cols-2 sm:items-start">
				<Field
					label="Tên"
					name="name"
					autoComplete="off"
					maxLength={80}
					defaultValue={draft.name}
					ref={focusOnOpen}
				/>
				{draft.email !== null && (
					<Field
						label="Email"
						name="email"
						type="email"
						autoComplete="off"
						defaultValue={draft.email}
						hint="Dùng để đăng nhập và nhận liên kết đặt lại mật khẩu."
					/>
				)}
			</div>
			<FormError>{error}</FormError>
			<div className="flex flex-wrap gap-2">
				<Button type="submit">Lưu</Button>
				<Button type="button" variant="outline" onClick={onCancel}>
					Hủy
				</Button>
				{onUnlink && (
					<Button
						type="button"
						variant="ghost"
						className="ml-auto"
						onClick={onUnlink}
					>
						Gỡ tài khoản
					</Button>
				)}
			</div>
		</form>
	);
}

function AddUserForm() {
	const switchId = useId();
	const [withAccount, setWithAccount] = useState(false);
	const [role, setRole] = useState<Role>("user");
	const { save, isPending, error } = useUserChange();

	return (
		<section>
			<h2 className="text-lg font-semibold">Thêm thành viên</h2>
			<form
				method="post"
				className="mt-4 grid gap-4"
				onSubmit={(event) => {
					event.preventDefault();
					const element = event.currentTarget;
					const form = new FormData(element);
					save(
						{
							type: "create",
							name: String(form.get("name")).trim(),
							account: withAccount
								? {
										email: String(form.get("email")).trim().toLowerCase(),
										password: String(form.get("password")),
										role,
									}
								: null,
						},
						{
							// The fields keep their values until then, in case it fails.
							onSuccess: () => {
								element.reset();
								setRole("user");
							},
						},
					);
				}}
			>
				<Field label="Tên" name="name" autoComplete="off" maxLength={80} />
				<div className="grid gap-2">
					<div className="flex items-center gap-2 pointer-coarse:min-h-11">
						<Switch
							id={switchId}
							aria-describedby={`${switchId}-hint`}
							checked={withAccount}
							onCheckedChange={setWithAccount}
						/>
						<Label htmlFor={switchId} className="flex-1 py-2">
							Tạo luôn tài khoản
						</Label>
					</div>
					<p
						id={`${switchId}-hint`}
						className="text-sm text-muted-foreground empty:hidden"
					>
						{!withAccount &&
							"Chưa cần email. Sau này, khi tạo tài khoản, người này chọn tên mình trong danh sách."}
					</p>
				</div>
				{withAccount && (
					<>
						<Field label="Email" name="email" type="email" autoComplete="off" />
						<Field
							label="Mật khẩu tạm"
							name="password"
							type="password"
							autoComplete="new-password"
							minLength={PASSWORD_MIN}
							maxLength={PASSWORD_MAX}
							hint="Người này có thể đổi bằng mục Quên mật khẩu."
						/>
						<RoleSelect label="Vai trò" value={role} onChange={setRole} />
					</>
				)}
				<FormError>{error}</FormError>
				<Button type="submit" disabled={isPending}>
					Thêm thành viên
				</Button>
			</form>
		</section>
	);
}
