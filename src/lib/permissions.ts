/**
 * Role-based permissions, shared by the server (which enforces them) and the
 * UI (which hides what a role cannot do). The month calendar needs none of
 * them: anyone can see it, also without signing in.
 *
 * To add a feature, add its permissions here and grant them to roles.
 * To add a role, add it to ROLES, ROLE_LABELS and ROLE_PERMISSIONS.
 */
export const ROLES = ["admin", "user"] as const;
export type Role = (typeof ROLES)[number];

export type Permission = "duty:swap" | "duty:manage" | "users:manage";

export const ROLE_LABELS: Record<Role, string> = {
	admin: "Quản trị",
	user: "Thành viên",
};

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
	admin: ["duty:swap", "duty:manage", "users:manage"],
	user: ["duty:swap"],
};

export const can = (role: Role, permission: Permission) =>
	ROLE_PERMISSIONS[role].includes(permission);
