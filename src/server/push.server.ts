import { createSign } from "node:crypto";
import { eq, inArray } from "drizzle-orm";

import { db } from "#/db";
import { pushDevice } from "#/db/schema";
import { env } from "#/env";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
/** A reminder that cannot be delivered within this time is dropped. */
const KEEP_TRYING_SECONDS = 6 * 3600;

export interface PushMessage {
	title: string;
	body: string;
	/** Page to open when tapped. */
	path: string;
}

function readConfig() {
	const {
		FCM_PROJECT_ID: projectId,
		FCM_CLIENT_EMAIL: clientEmail,
		FCM_PRIVATE_KEY: privateKey,
		FCM_SENDER_ID: messagingSenderId,
		FCM_WEB_API_KEY: apiKey,
		FCM_WEB_APP_ID: appId,
	} = env;
	if (
		!projectId ||
		!clientEmail ||
		!privateKey ||
		!messagingSenderId ||
		!apiKey ||
		!appId
	) {
		return null;
	}
	return {
		clientEmail,
		// Env files and dashboards often keep the line breaks as a literal \n.
		privateKey: privateKey.replaceAll("\\n", "\n"),
		/** Public settings the browser needs; none of these is a secret. */
		web: { projectId, messagingSenderId, apiKey, appId },
	};
}

const config = readConfig();
export const pushWebConfig = config?.web ?? null;

const encode = (value: object) =>
	Buffer.from(JSON.stringify(value)).toString("base64url");

let cachedAccess: { token: string; expiresAt: number } | undefined;

/** Signs in to Google as the service account. */
async function getAccessToken({
	clientEmail,
	privateKey,
}: NonNullable<typeof config>) {
	if (cachedAccess && cachedAccess.expiresAt > Date.now()) {
		return cachedAccess.token;
	}
	const now = Math.floor(Date.now() / 1000);
	const claim = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
		iss: clientEmail,
		aud: TOKEN_URL,
		scope: "https://www.googleapis.com/auth/firebase.messaging",
		iat: now,
		exp: now + 3600,
	})}`;
	const signature = createSign("RSA-SHA256")
		.update(claim)
		.sign(privateKey, "base64url");

	const response = await fetch(TOKEN_URL, {
		method: "POST",
		body: new URLSearchParams({
			grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
			assertion: `${claim}.${signature}`,
		}),
		signal: AbortSignal.timeout(10_000),
	});
	if (!response.ok) {
		throw new Error(`Google refused the FCM credentials: ${response.status}`);
	}
	const { access_token: token, expires_in: seconds } =
		(await response.json()) as { access_token: string; expires_in: number };
	cachedAccess = { token, expiresAt: Date.now() + (seconds - 60) * 1000 };
	return token;
}

/** Sends to every device of these people. Throws if it reached none of them. */
export async function sendPush(userIds: string[], message: PushMessage) {
	if (!config) return;
	const devices = await db
		.select({ token: pushDevice.token })
		.from(pushDevice)
		.where(inArray(pushDevice.userId, userIds));
	if (devices.length === 0) return;

	const accessToken = await getAccessToken(config);
	const results = await Promise.allSettled(
		devices.map(async ({ token }) => {
			const response = await fetch(
				`https://fcm.googleapis.com/v1/projects/${config.web.projectId}/messages:send`,
				{
					method: "POST",
					headers: {
						authorization: `Bearer ${accessToken}`,
						"content-type": "application/json",
					},
					// Data only: public/sw.js decides how it is shown.
					body: JSON.stringify({
						message: {
							token,
							data: message,
							webpush: {
								headers: { TTL: String(KEEP_TRYING_SECONDS), Urgency: "high" },
							},
						},
					}),
					signal: AbortSignal.timeout(10_000),
				},
			);
			if (response.status === 404) {
				// The person removed the permission or cleared the browser.
				await db.delete(pushDevice).where(eq(pushDevice.token, token));
			} else if (!response.ok) {
				throw new Error(`FCM ${response.status}: ${await response.text()}`);
			}
		}),
	);

	const failures = results.filter((result) => result.status === "rejected");
	for (const { reason } of failures) console.error("Push failed:", reason);
	if (failures.length === devices.length) {
		throw new Error("The notification reached none of the devices.");
	}
}

/** For news that is also on the page: neither waits for sending nor fails. */
export function notify(userIds: string[], message: PushMessage) {
	sendPush(userIds, message).catch((error) => {
		console.error("Could not send a notification:", error);
	});
}
