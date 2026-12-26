import {
	date,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

import { ROLES } from "../lib/permissions";

const timestamps = {
	createdAt: timestamp("created_at", { withTimezone: true })
		.defaultNow()
		.notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
};

export const user = pgTable("user", {
	id: uuid().defaultRandom().primaryKey(),
	name: text().notNull(),
	/** Always stored trimmed and lowercased. */
	email: text().notNull().unique(),
	passwordHash: text("password_hash").notNull(),
	role: text({ enum: ROLES }).default("user").notNull(),
	...timestamps,
});

// Sessions and reset links store only a hash of their token, so someone who
// reads the database cannot use them to sign in.

export const session = pgTable(
	"session",
	{
		tokenHash: text("token_hash").primaryKey(),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		createdAt: timestamps.createdAt,
	},
	(t) => [index("session_user_id_idx").on(t.userId)],
);

export const passwordReset = pgTable("password_reset", {
	/** One live link per person: asking again replaces the previous one. */
	userId: uuid("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	tokenHash: text("token_hash").notNull().unique(),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** Trực nhà: one person is on duty per day. A day without a row is unassigned. */
export const dutyShift = pgTable(
	"duty_shift",
	{
		date: date({ mode: "string" }).primaryKey(),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		...timestamps,
	},
	(t) => [index("duty_shift_user_id_date_idx").on(t.userId, t.date)],
);

/** The order people take turns in when the roster is filled by rotation. */
export const dutyRotation = pgTable("duty_rotation", {
	userId: uuid("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	position: integer().notNull(),
});
