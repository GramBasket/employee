/* GramBasket Employee Hub Firebase Cloud Messaging Service Worker */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: "GramBasket Employee Hub", body: event.data.text() } };
  }
  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || "GramBasket Employee Alert";
  const options = {
    body: notif.body || data.body || "",
    icon: notif.icon || "/logononame.png",
    badge: "/logononame.png",
    tag: data.notif_type || "gbt-employee-alert",
    data: {
      url: data.link_url || data.click_action || "/dashboard",
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/dashboard";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
