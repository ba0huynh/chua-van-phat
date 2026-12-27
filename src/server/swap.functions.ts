import { createServerFn } from "@tanstack/react-start";
import {
	and,
	asc,
	between,
	eq,
	exists,
	gte,
	inArray,
	isNotNull,
	isNull,
	ne,
	not,
	or,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import { db } from "#/db";
import {
	bankQr,
	busyDay,
	busyWeekly,
	dutyShift,
	swapOffer,
	swapRequest,
	user,
} from "#/db/schema";
import {
	newWeekly,
	REMOVE_SCOPES,
	recursOn,
	recursWithin,
	removeFromWeekly,
} from "#/lib/busy";
import { daysApart, daysBetween, describeDay, isDay, today } from "#/lib/dates";
import { formatAmount, MAX_AMOUNT, MAX_NOTE } from "#/lib/swap";
import { notify } from "./push.server";
import { allowAttempt } from "./rate-limit.server";
import { requirePermission } from "./session.server";
import {
	CHANGED,
	changeRequest,
	chosenAmount,
	fail,
	isBusyOn,
	MOVED,
	ok,
	PATH,
	stillOnDuty,
} from "./swap.server";

const MAX_BUSY_DAYS = 366;
/** Base64 characters, about 500 KB of image. The browser shrinks it first. */
const MAX_QR_LENGTH = 700_000;

const daySchema = z.string().refine(isDay, "Ngày không hợp lệ.");
const requestSchema = z.object({ requestId: z.uuid() });
const amountSchema = z.number().int().min(0).max(MAX_AMOUNT);

// Days I cannot stand in

export const getBusyDays = createServerFn({ method: "GET" }).handler(
	async () => {
		const me = await requirePermission("duty:swap");
		const now = today();
		const [days, weekly] = await Promise.all([
			db
				.select({ date: busyDay.date })
				.from(busyDay)
				.where(and(eq(busyDay.userId, me.id), gte(busyDay.date, now)))
				.orderBy(asc(busyDay.date)),
			db
				.select({
					startsOn: busyWeekly.startsOn,
					days: busyWeekly.days,
					endsOn: busyWeekly.endsOn,
					skipped: busyWeekly.skipped,
				})
				.from(busyWeekly)
				.where(
					and(
						eq(busyWeekly.userId, me.id),
						or(isNull(busyWeekly.endsOn), gte(busyWeekly.endsOn, now)),
					),
				)
				.orderBy(asc(busyWeekly.createdAt)),
		]);
		return { days: days.map((row) => row.date), weekly };
	},
);

const busyChangeSchema = z
	.object({ from: daySchema, to: daySchema })
	.and(
		z.discriminatedUnion("type", [
			z.object({
				type: z.literal("add"),
				repeat: z.object({ endsOn: daySchema.nullable() }).nullable(),
			}),
			z.object({ type: z.literal("remove"), scope: z.enum(REMOVE_SCOPES) }),
		]),
	)
	.refine((change) => {
		const days = daysApart(change.from, change.to) + 1;
		if (change.type === "remove" || !change.repeat) {
			return days >= 1 && days <= MAX_BUSY_DAYS;
		}
		const { endsOn } = change.repeat;
		return days >= 1 && days <= 7 && (!endsOn || endsOn >= change.to);
	}, "Khoảng ngày không hợp lệ.");

/** Saves what applyBusyChange in lib/busy.ts shows. */
export const setBusyDays = createServerFn({ method: "POST" })
	.validator(busyChangeSchema)
	.handler(async ({ data: change }) => {
		const me = await requirePermission("duty:swap");
		const { from, to } = change;
		await db.transaction(async (tx) => {
			// Each change builds on the ones before, so they take turns.
			await tx
				.select({ id: user.id })
				.from(user)
				.where(eq(user.id, me.id))
				.for("no key update");

			if (change.type === "add" && change.repeat) {
				const added = newWeekly(change, change.repeat.endsOn);
				await tx.insert(busyWeekly).values({ userId: me.id, ...added });
				// Days it covers now belong to it, so removing it frees them too.
				const single = await tx
					.select({ date: busyDay.date })
					.from(busyDay)
					.where(and(eq(busyDay.userId, me.id), gte(busyDay.date, from)));
				const covered = single
					.map(({ date }) => date)
					.filter((day) => recursOn(added, day));
				await tx
					.delete(busyDay)
					.where(
						and(eq(busyDay.userId, me.id), inArray(busyDay.date, covered)),
					);
				return;
			}

			const weekly = await tx
				.select()
				.from(busyWeekly)
				.where(eq(busyWeekly.userId, me.id));

			if (change.type === "add") {
				const days = daysBetween(from, to).filter(
					(day) => !weekly.some((one) => recursOn(one, day)),
				);
				if (days.length === 0) return;
				await tx
					.insert(busyDay)
					.values(days.map((date) => ({ userId: me.id, date })))
					.onConflictDoNothing();
				return;
			}

			await tx
				.delete(busyDay)
				.where(and(eq(busyDay.userId, me.id), between(busyDay.date, from, to)));
			for (const one of weekly) {
				if (!recursWithin(one, change)) continue;
				const left = removeFromWeekly(one, change, change.scope);
				if (left) {
					const { endsOn, skipped } = left;
					await tx
						.update(busyWeekly)
						.set({ endsOn, skipped })
						.where(eq(busyWeekly.id, one.id));
				} else {
					await tx.delete(busyWeekly).where(eq(busyWeekly.id, one.id));
				}
			}
		});
	});

// Bank QR codes

const asImage = (image: string | undefined) =>
	image ? `data:image/jpeg;base64,${image}` : null;

export const getMyQr = createServerFn({ method: "GET" }).handler(async () => {
	const me = await requirePermission("duty:swap");
	const [found] = await db
		.select({ image: bankQr.image })
		.from(bankQr)
		.where(eq(bankQr.userId, me.id));
	return asImage(found?.image);
});

export const saveMyQr = createServerFn({ method: "POST" })
	.validator(
		z.object({
			// Every JPEG starts with these bytes.
			image: z
				.string()
				.max(MAX_QR_LENGTH)
				.regex(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/),
		}),
	)
	.handler(async ({ data: { image } }) => {
		const me = await requirePermission("duty:swap");
		await db
			.insert(bankQr)
			.values({ userId: me.id, image })
			.onConflictDoUpdate({
				target: bankQr.userId,
				set: { image, updatedAt: new Date() },
			});
	});

export const deleteMyQr = createServerFn({ method: "POST" }).handler(
	async () => {
		const me = await requirePermission("duty:swap");
		await db.delete(bankQr).where(eq(bankQr.userId, me.id));
	},
);

/** The chosen helper's QR code, only for the person who is to pay them. */
export const getHelperQr = createServerFn({ method: "GET" })
	.validator(requestSchema)
	.handler(async ({ data }) => {
		const me = await requirePermission("duty:swap");
		const [found] = await db
			.select({ image: bankQr.image })
			.from(swapRequest)
			.innerJoin(bankQr, eq(bankQr.userId, swapRequest.helperId))
			.where(
				and(
					eq(swapRequest.id, data.requestId),
					eq(swapRequest.requesterId, me.id),
					inArray(swapRequest.status, ["accepted", "paid"]),
				),
			);
		return asImage(found?.image);
	});

// Requests

/** Swaps under way that concern me: mine, and those I can or did offer on. */
export const listSwaps = createServerFn({ method: "GET" }).handler(async () => {
	const me = await requirePermission("duty:swap");
	const now = today();
	// In here, because top-level calls would end up in the browser bundle.
	const requester = alias(user, "requester");
	const helper = alias(user, "helper");

	const iAmBusy = isBusyOn(me.id, swapRequest.date);
	const iOffered = exists(
		db
			.select({ userId: swapOffer.userId })
			.from(swapOffer)
			.where(
				and(
					eq(swapOffer.requestId, swapRequest.id),
					eq(swapOffer.userId, me.id),
				),
			),
	);
	const rows = await db
		.select({
			id: swapRequest.id,
			date: swapRequest.date,
			note: swapRequest.note,
			status: swapRequest.status,
			requesterId: swapRequest.requesterId,
			requesterName: requester.name,
			helperId: swapRequest.helperId,
			helperName: helper.name,
			onDutyId: dutyShift.userId,
		})
		.from(swapRequest)
		.innerJoin(requester, eq(requester.id, swapRequest.requesterId))
		.leftJoin(helper, eq(helper.id, swapRequest.helperId))
		.leftJoin(
			dutyShift,
			and(eq(dutyShift.type, "house"), eq(dutyShift.date, swapRequest.date)),
		)
		.where(
			and(
				inArray(swapRequest.status, ["open", "accepted", "paid"]),
				or(
					eq(swapRequest.requesterId, me.id),
					eq(swapRequest.helperId, me.id),
					and(
						eq(swapRequest.status, "open"),
						gte(swapRequest.date, now),
						eq(dutyShift.userId, swapRequest.requesterId),
						or(not(iAmBusy), iOffered),
					),
				),
			),
		)
		.orderBy(asc(swapRequest.date), asc(swapRequest.createdAt));
	if (rows.length === 0) return [];

	const offers = await db
		.select({
			requestId: swapOffer.requestId,
			userId: swapOffer.userId,
			name: user.name,
			amount: swapOffer.amount,
		})
		.from(swapOffer)
		.innerJoin(user, eq(user.id, swapOffer.userId))
		.where(
			inArray(
				swapOffer.requestId,
				rows.map(({ id }) => id),
			),
		)
		.orderBy(asc(swapOffer.amount), asc(swapOffer.createdAt));

	return rows.map(({ onDutyId, ...row }) => {
		const isMine = row.requesterId === me.id;
		const all = offers.filter(({ requestId }) => requestId === row.id);
		return {
			...row,
			isMine,
			/** Only the requester sees what others ask for. */
			offers: isMine ? all : [],
			myAmount: all.find(({ userId }) => userId === me.id)?.amount ?? null,
			/** What the chosen helper is paid. */
			amount: all.find(({ userId }) => userId === row.helperId)?.amount ?? null,
			/** An administrator has since given the day to someone else. */
			moved: onDutyId !== row.requesterId,
			past: row.date < now,
		};
	});
});

export const requestSwap = createServerFn({ method: "POST" })
	.validator(
		z.object({ date: daySchema, note: z.string().trim().max(MAX_NOTE) }),
	)
	.handler(async ({ data: { date, note } }) => {
		const me = await requirePermission("duty:swap");
		const refused = (error: string) => ({ error, told: 0 });
		if (date < today()) return refused("Ngày này đã qua.");
		// Each request notifies everyone.
		if (!allowAttempt(`swap:${me.id}`, 10, 15)) {
			return refused("Bạn xin đổi quá nhiều lần. Hãy đợi 15 phút.");
		}

		const error = await db.transaction(async (tx) => {
			if (!(await stillOnDuty(tx, date, me.id))) {
				return "Bạn không trực ngày này.";
			}
			const [created] = await tx
				.insert(swapRequest)
				.values({ date, note, requesterId: me.id })
				.onConflictDoNothing()
				.returning({ id: swapRequest.id });
			return created ? null : "Bạn đang xin đổi ngày này rồi.";
		});
		if (error) return refused(error);

		const free = await db
			.select({ id: user.id })
			.from(user)
			.where(
				and(
					ne(user.id, me.id),
					// People without an account cannot answer.
					isNotNull(user.email),
					not(isBusyOn(user.id, date)),
				),
			);
		if (free.length > 0) {
			notify(
				free.map(({ id }) => id),
				{
					title: `${me.name} cần người trực thay`,
					body: note ? `${describeDay(date)}. ${note}` : describeDay(date),
					path: PATH,
				},
			);
		}
		return { error: null, told: free.length };
	});

export const cancelSwap = createServerFn({ method: "POST" })
	.validator(requestSchema)
	.handler(async ({ data }) => {
		const me = await requirePermission("duty:swap");
		return changeRequest(data.requestId, async (tx, request) => {
			const active = ["open", "accepted", "paid"].includes(request.status);
			if (request.requesterId !== me.id || !active) return fail(CHANGED);
			await tx
				.update(swapRequest)
				.set({ status: "cancelled" })
				.where(eq(swapRequest.id, request.id));
			if (request.status !== "paid" || !request.helperId) return ok;
			return {
				error: null,
				tell: {
					userId: request.helperId,
					title: `${me.name} không đổi ca nữa`,
					body: `${describeDay(request.date)}. Nếu đã nhận tiền, hãy chuyển trả lại.`,
				},
			};
		});
	});

// Offers

export const offerSwap = createServerFn({ method: "POST" })
	.validator(requestSchema.extend({ amount: amountSchema }))
	.handler(async ({ data: { requestId, amount } }) => {
		const me = await requirePermission("duty:swap");
		return changeRequest(requestId, async (tx, request) => {
			if (request.requesterId === me.id || request.status !== "open") {
				return fail(CHANGED);
			}
			if (
				request.date < today() ||
				!(await stillOnDuty(tx, request.date, request.requesterId))
			) {
				return fail(MOVED);
			}
			if (amount > 0) {
				const [qr] = await tx
					.select({ userId: bankQr.userId })
					.from(bankQr)
					.where(eq(bankQr.userId, me.id));
				if (!qr) return fail("Hãy thêm ảnh QR ngân hàng để nhận tiền.");
			}
			await tx
				.insert(swapOffer)
				.values({ requestId, userId: me.id, amount })
				.onConflictDoUpdate({
					target: [swapOffer.requestId, swapOffer.userId],
					set: { amount },
				});
			return {
				error: null,
				tell: {
					userId: request.requesterId,
					title: `${me.name} nhận trực thay bạn`,
					body: `${describeDay(request.date)}, ${formatAmount(amount)}`,
				},
			};
		});
	});

export const withdrawOffer = createServerFn({ method: "POST" })
	.validator(requestSchema)
	.handler(async ({ data: { requestId } }) => {
		const me = await requirePermission("duty:swap");
		return changeRequest(requestId, async (tx, request) => {
			// Once chosen, the requester may already be paying.
			if (request.status !== "open") return fail(CHANGED);
			await tx
				.delete(swapOffer)
				.where(
					and(eq(swapOffer.requestId, requestId), eq(swapOffer.userId, me.id)),
				);
			return ok;
		});
	});

// Choosing, paying and receiving

export const acceptOffer = createServerFn({ method: "POST" })
	.validator(
		requestSchema.extend({
			helperId: z.uuid(),
			/** The price the requester saw. */
			amount: amountSchema,
		}),
	)
	.handler(async ({ data: { requestId, helperId, amount } }) => {
		const me = await requirePermission("duty:swap");
		return changeRequest(requestId, async (tx, request) => {
			if (request.requesterId !== me.id || request.status !== "open") {
				return fail(CHANGED);
			}
			if (!(await stillOnDuty(tx, request.date, me.id))) return fail(MOVED);
			const [offer] = await tx
				.select({ amount: swapOffer.amount })
				.from(swapOffer)
				.where(
					and(
						eq(swapOffer.requestId, requestId),
						eq(swapOffer.userId, helperId),
					),
				);
			if (offer?.amount !== amount) return fail(CHANGED);
			await tx
				.update(swapRequest)
				.set({ status: "accepted", helperId })
				.where(eq(swapRequest.id, requestId));
			return ok;
		});
	});

/** Back to choosing, as long as no payment was reported. */
export const reopenSwap = createServerFn({ method: "POST" })
	.validator(requestSchema)
	.handler(async ({ data: { requestId } }) => {
		const me = await requirePermission("duty:swap");
		return changeRequest(requestId, async (tx, request) => {
			if (request.requesterId !== me.id || request.status !== "accepted") {
				return fail(CHANGED);
			}
			await tx
				.update(swapRequest)
				.set({ status: "open", helperId: null })
				.where(eq(swapRequest.id, requestId));
			return ok;
		});
	});

export const markPaid = createServerFn({ method: "POST" })
	.validator(requestSchema)
	.handler(async ({ data: { requestId } }) => {
		const me = await requirePermission("duty:swap");
		return changeRequest(requestId, async (tx, request) => {
			if (
				request.requesterId !== me.id ||
				request.status !== "accepted" ||
				!request.helperId
			) {
				return fail(CHANGED);
			}
			if (!(await stillOnDuty(tx, request.date, me.id))) return fail(MOVED);
			await tx
				.update(swapRequest)
				.set({ status: "paid" })
				.where(eq(swapRequest.id, requestId));
			const amount = await chosenAmount(tx, request);
			return {
				error: null,
				tell: {
					userId: request.helperId,
					title: amount
						? `${me.name} đã chuyển ${formatAmount(amount)}`
						: `${me.name} nhờ bạn trực thay`,
					body: `${describeDay(request.date)}. Hãy xác nhận để nhận ca.`,
				},
			};
		});
	});

/** The helper's answer. If the money arrived, the day becomes theirs. */
export const confirmPayment = createServerFn({ method: "POST" })
	.validator(requestSchema.extend({ received: z.boolean() }))
	.handler(async ({ data: { requestId, received } }) => {
		const me = await requirePermission("duty:swap");
		return changeRequest(requestId, async (tx, request) => {
			const { date, requesterId } = request;
			if (request.helperId !== me.id || request.status !== "paid") {
				return fail(CHANGED);
			}
			if (!received) {
				await tx
					.update(swapRequest)
					.set({ status: "accepted" })
					.where(eq(swapRequest.id, requestId));
				const amount = await chosenAmount(tx, request);
				return {
					error: null,
					tell: {
						userId: requesterId,
						title: amount
							? `${me.name} chưa nhận được tiền`
							: `${me.name} không trực thay được`,
						body: amount
							? `${describeDay(date)}. Hãy kiểm tra lại việc chuyển khoản.`
							: `${describeDay(date)}. Hãy chọn người khác.`,
					},
				};
			}

			if (!(await stillOnDuty(tx, date, requesterId))) return fail(MOVED);
			await tx
				.update(dutyShift)
				.set({ userId: me.id, swappedFromId: requesterId })
				.where(and(eq(dutyShift.type, "house"), eq(dutyShift.date, date)));
			await tx
				.update(swapRequest)
				.set({ status: "done" })
				.where(eq(swapRequest.id, requestId));
			return {
				error: null,
				tell: {
					userId: requesterId,
					title: `Đã đổi ca với ${me.name}`,
					body: `${me.name} trực thay bạn ${describeDay(date)}.`,
				},
			};
		});
	});
