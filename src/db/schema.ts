import { sql } from "drizzle-orm";
import {
	check,
	date,
	index,
	integer,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

import { DUTY_TYPES } from "../lib/duty";
import { ROLES } from "../lib/permissions";
import { SWAP_STATUSES } from "../lib/swap";

const timestamps = {
	createdAt: timestamp("created_at", { withTimezone: true })
		.defaultNow()
		.notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
};

/**
 * A person on the roster. Without an email and password they have no account
 * yet, and can be linked to one by whoever signs up and picks their name.
 */
export const user = pgTable(
	"user",
	{
		id: uuid().defaultRandom().primaryKey(),
		name: text().notNull(),
		/** Always stored trimmed and lowercased. */
		email: text().unique(),
		passwordHash: text("password_hash"),
		role: text({ enum: ROLES }).default("user").notNull(),
		...timestamps,
	},
	(t) => [
		check(
			"user_account_check",
			sql`(${t.email} is null) = (${t.passwordHash} is null)`,
		),
		// Anyone can sign up as someone without an account, so such a person
		// must never have more rights than a new member.
		check(
			"user_unlinked_role_check",
			sql`${t.email} is not null or ${t.role} = 'user'`,
		),
	],
);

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

/** Lịch làm: one person per duty type per day. A day without a row is unassigned. */
export const dutyShift = pgTable(
	"duty_shift",
	{
		type: text({ enum: DUTY_TYPES }).default("house").notNull(),
		date: date({ mode: "string" }).notNull(),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** Who had this day before giving it to `userId` in a swap. */
		swappedFromId: uuid("swapped_from_id").references(() => user.id, {
			onDelete: "set null",
		}),
		...timestamps,
	},
	(t) => [
		primaryKey({ columns: [t.type, t.date] }),
		index("duty_shift_type_user_id_date_idx").on(t.type, t.userId, t.date),
	],
);

/** A browser that asked for push notifications, and whose it is. */
export const pushDevice = pgTable(
	"push_device",
	{
		/** Firebase's address for this browser. Knowing it allows removing it. */
		token: text().primaryKey(),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		createdAt: timestamps.createdAt,
	},
	(t) => [index("push_device_user_id_idx").on(t.userId)],
);

/** Reminders already sent, so that none goes out twice. */
export const dutyReminder = pgTable(
	"duty_reminder",
	{
		type: text({ enum: DUTY_TYPES }).default("house").notNull(),
		date: date({ mode: "string" }).notNull(),
		kind: text({ enum: ["evening-before", "morning"] }).notNull(),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
	},
	(t) => [primaryKey({ columns: [t.type, t.date, t.kind, t.userId] })],
);

/** The order people take turns in when a duty roster is filled by rotation. */
export const dutyRotation = pgTable(
	"duty_rotation",
	{
		type: text({ enum: DUTY_TYPES }).default("house").notNull(),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		position: integer().notNull(),
	},
	(t) => [primaryKey({ columns: [t.type, t.userId] })],
);

/** Days someone cannot stand in for others. */
export const busyDay = pgTable(
	"busy_day",
	{
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		date: date({ mode: "string" }).notNull(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.date] })],
);

/** The same, every week: a few days in a row from `startsOn` on. */
export const busyWeekly = pgTable(
	"busy_weekly",
	{
		id: uuid().defaultRandom().primaryKey(),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		startsOn: date("starts_on", { mode: "string" }).notNull(),
		/** How many days in a row each week, 1 to 7. */
		days: integer().notNull(),
		/** The last day it can fall on; null goes on forever. */
		endsOn: date("ends_on", { mode: "string" }),
		/** Days taken out again, one at a time. */
		skipped: date({ mode: "string" }).array().default([]).notNull(),
		createdAt: timestamps.createdAt,
	},
	(t) => [index("busy_weekly_user_id_idx").on(t.userId)],
);

/** The bank QR code others pay someone with. */
export const bankQr = pgTable("bank_qr", {
	userId: uuid("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** A small JPEG in base64. */
	image: text().notNull(),
	updatedAt: timestamps.updatedAt,
});

/** Someone asking others to take one of their duty days. */
export const swapRequest = pgTable(
	"swap_request",
	{
		id: uuid().defaultRandom().primaryKey(),
		date: date({ mode: "string" }).notNull(),
		requesterId: uuid("requester_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		note: text().default("").notNull(),
		status: text({ enum: SWAP_STATUSES }).default("open").notNull(),
		/** Whose offer was chosen; set from `accepted` on. */
		helperId: uuid("helper_id").references(() => user.id, {
			onDelete: "set null",
		}),
		...timestamps,
	},
	(t) => [
		uniqueIndex("swap_request_active_idx")
			.on(t.date, t.requesterId)
			.where(sql`${t.status} in ('open', 'accepted', 'paid')`),
		index("swap_request_status_idx").on(t.status),
	],
);

/** Someone willing to take the day, and for how much. */
export const swapOffer = pgTable(
	"swap_offer",
	{
		requestId: uuid("request_id")
			.notNull()
			.references(() => swapRequest.id, { onDelete: "cascade" }),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** In đồng; 0 is free. */
		amount: integer().notNull(),
		createdAt: timestamps.createdAt,
	},
	(t) => [primaryKey({ columns: [t.requestId, t.userId] })],
);
