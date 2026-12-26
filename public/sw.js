// Shows push notifications. Sent by src/server/push.server.ts.

self.addEventListener("push", (event) => {
	const { title, body, path } = event.data.json().data;
	event.waitUntil(
		Promise.all([
			self.registration.showNotification(title, {
				body,
				icon: "/icon-192.png",
				data: { path },
			}),
			// Open pages show the news at once; see useRefreshOnPush.
			self.clients
				.matchAll({ type: "window", includeUncontrolled: true })
				.then((windows) => {
					for (const client of windows) client.postMessage({ push: title });
				}),
		]),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const url = new URL(event.notification.data.path, self.location.origin).href;
	event.waitUntil(
		self.clients
			.matchAll({ type: "window", includeUncontrolled: true })
			.then((windows) => {
				const open = windows.find((client) => client.url.startsWith(url));
				return open ? open.focus() : self.clients.openWindow(url);
			}),
	);
});
