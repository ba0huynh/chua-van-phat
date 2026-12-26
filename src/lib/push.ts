import { removePushDevice, savePushDevice } from "#/server/push.functions";

/** Remembers, in this browser, that notifications are on and for whom. */
const STORAGE_KEY = "push-device";
/** Firebase drops addresses that are not refreshed now and then. */
const REFRESH_MS = 7 * 86_400_000;

interface Device {
	token: string;
	userId: string;
	savedAt: number;
}

export interface PushWebConfig {
	projectId: string;
	messagingSenderId: string;
	apiKey: string;
	appId: string;
}

export type PushStatus = "unsupported" | "blocked" | "off" | "on";

const listeners = new Set<() => void>();

export function onDeviceChange(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

function readDevice(): Device | null {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
	} catch {
		return null;
	}
}

function writeDevice(device: Device | null) {
	if (device) localStorage.setItem(STORAGE_KEY, JSON.stringify(device));
	else localStorage.removeItem(STORAGE_KEY);
	for (const listener of listeners) listener();
}

export function getPushStatus(userId: string): PushStatus {
	const supported =
		"serviceWorker" in navigator &&
		"PushManager" in window &&
		"Notification" in window;
	if (!supported) return "unsupported";
	if (Notification.permission === "denied") return "blocked";
	return Notification.permission === "granted" &&
		readDevice()?.userId === userId
		? "on"
		: "off";
}

async function register(config: PushWebConfig, userId: string, isNew: boolean) {
	const [{ getApps, initializeApp }, { getMessaging, getToken }] =
		await Promise.all([import("@firebase/app"), import("@firebase/messaging")]);
	await navigator.serviceWorker.register("/sw.js");
	const token = await getToken(
		getMessaging(getApps().at(0) ?? initializeApp(config)),
		{ serviceWorkerRegistration: await navigator.serviceWorker.ready },
	);
	await savePushDevice({ data: { token, isNew } });
	writeDevice({ token, userId, savedAt: Date.now() });
}

/** Call straight from a click: browsers only show the question then. */
export async function turnOnPush(config: PushWebConfig, userId: string) {
	const permission = await Notification.requestPermission();
	if (permission === "granted") await register(config, userId, true);
	// Also shows a refusal.
	for (const listener of listeners) listener();
}

/** Stops notifications on this browser. Does nothing if they are off. */
export async function forgetDevice() {
	const device = readDevice();
	if (!device) return;
	await removePushDevice({ data: { token: device.token } });
	writeDevice(null);
}

/** Run once per visit, to keep this browser's registration correct. */
export async function refreshDevice(config: PushWebConfig, userId: string) {
	const device = readDevice();
	if (!device) return;
	if (device.userId !== userId) {
		// Someone else's session ended here without signing out.
		await forgetDevice();
	} else if (
		getPushStatus(userId) === "on" &&
		Date.now() - device.savedAt > REFRESH_MS
	) {
		await register(config, userId, false);
	}
}
