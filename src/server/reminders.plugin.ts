import { definePlugin } from "nitro";

import { pushWebConfig } from "./push.server";
import { sendDueReminders } from "./reminders.server";

const CHECK_EVERY_MS = 60_000;

export default definePlugin((nitroApp) => {
	// A developer's machine must never remind real people.
	if (import.meta.dev || !pushWebConfig) return;

	const check = () =>
		sendDueReminders().catch((error) => {
			console.error("Could not send the duty reminder:", error);
		});
	void check();
	const timer = setInterval(check, CHECK_EVERY_MS);
	nitroApp.hooks.hook("close", () => clearInterval(timer));
});
