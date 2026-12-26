/**
 * Role-based permissions, shared by the server (which enforces them) and the
 * UI (which hides what a role cannot do).
 *
 * To add a feature, add its permissions here and grant them to roles.
 * To add a role, add it to ROLES, ROLE_LABELS and ROLE_PERMISSIONS.
 */
export const ROLES = ["admin", "user"] as const;
export type Role = (typeof ROLES)[number];

export type Permission =
	| "duty:view"
	| "duty:swap"
	| "duty:manage"
	| "users:manage";

export const ROLE_LABELS: Record<Role, string> = {
	admin: "Quản trị",
	user: "Thành viên",
};

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
	admin: ["duty:view", "duty:swap", "duty:manage", "users:manage"],
	user: ["duty:view", "duty:swap"],
};

export const can = (role: Role, permission: Permission) =>
	ROLE_PERMISSIONS[role].includes(permission);
