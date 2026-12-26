import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "#/db";
import { pushDevice } from "#/db/schema";
import { pushWebConfig, sendPush } from "./push.server";
import { allowAttempt } from "./rate-limit.server";
import { requirePermission } from "./session.server";

const tokenSchema = z.string().min(1).max(4096);

/** Null when push notifications are not set up on this server. */
export const getPushConfig = createServerFn({ method: "GET" }).handler(
	async () => {
		await requirePermission("duty:view");
		return pushWebConfig;
	},
);

/** Sends this browser's reminders to the signed-in person from now on. */
export const savePushDevice = createServerFn({ method: "POST" })
	.validator(z.object({ token: tokenSchema, isNew: z.boolean() }))
	.handler(async ({ data: { token, isNew } }) => {
		const me = await requirePermission("duty:view");
		if (!allowAttempt(`push:${me.id}`, 20, 15)) {
			throw new Error("Bạn thử quá nhiều lần. Hãy đợi 15 phút rồi thử lại.");
		}
		await db
			.insert(pushDevice)
			.values({ token, userId: me.id })
			.onConflictDoUpdate({
				target: pushDevice.token,
				set: { userId: me.id },
			});
		if (!isNew) return;
		try {
			await sendPush([me.id], {
				title: "Đã bật thông báo",
				body: "Bạn sẽ được nhắc tối hôm trước và sáng ngày trực nhà.",
				path: "/duty",
			});
		} catch (error) {
			// The page will say it is still off, so make that true.
			await db.delete(pushDevice).where(eq(pushDevice.token, token));
			throw error;
		}
	});

/** Works without a session: only the browser itself knows its token. */
export const removePushDevice = createServerFn({ method: "POST" })
	.validator(z.object({ token: tokenSchema }))
	.handler(async ({ data: { token } }) => {
		await db.delete(pushDevice).where(eq(pushDevice.token, token));
	});
