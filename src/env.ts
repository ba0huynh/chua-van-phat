import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
	server: {
		DATABASE_URL: z.string().min(1),
		/** Public address of the site. Reset-password links are built from it. */
		APP_URL: z.url(),

		/** `log` prints emails to the server console instead of sending them. */
		MAIL_DRIVER: z.enum(["smtp", "log"]).default("smtp"),
		SMTP_HOST: z.string().optional(),
		SMTP_PORT: z.coerce.number().int().default(465),
		SMTP_USERNAME: z.string().optional(),
		SMTP_PASSWORD: z.string().optional(),
		SMTP_TLS: z.stringbool().default(true),
		MAIL_FROM_ADDRESS: z.email().optional(),
		MAIL_FROM_NAME: z.string().optional(),

		/** Push notifications stay off until all of these are set. */
		FCM_PROJECT_ID: z.string().optional(),
		FCM_CLIENT_EMAIL: z.string().optional(),
		FCM_PRIVATE_KEY: z.string().optional(),
		FCM_SENDER_ID: z.string().optional(),
		FCM_WEB_API_KEY: z.string().optional(),
		FCM_WEB_APP_ID: z.string().optional(),
	},

	clientPrefix: "VITE_",
	client: {},

	// Server variables are read when the process starts, not when it is built,
	// so one Docker image works with any configuration.
	runtimeEnv: import.meta.env.SSR ? process.env : import.meta.env,
	emptyStringAsUndefined: true,
});
