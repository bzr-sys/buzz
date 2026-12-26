/* global self, caches, fetch, Request, URL */
// Buzz keeps its data in Bazaar, so nothing is cached for offline use.
// Opening it without a connection shows a page that says so.
// Paths are relative to this file, so it works under any Vite base.
const CACHE = "buzz-offline-1";
const OFFLINE_PAGE = new URL("offline.html", self.location).href;

function cacheOfflinePage() {
  return caches
    .open(CACHE)
    .then((cache) =>
      cache.add(new Request(OFFLINE_PAGE, { cache: "no-cache" })),
    );
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheOfflinePage().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Online: keep the offline page as current as the app
        event.waitUntil(cacheOfflinePage().catch(() => {}));
        return response;
      })
      .catch(() => caches.match(OFFLINE_PAGE)),
  );
});

// New posts of people you follow: a push from Bazaar (bzr.notifications.create in the author's Buzz)
self.addEventListener("push", (event) => {
  const n = event.data.json();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      await self.registration.showNotification(
        n.senderName ?? n.appName ?? "Buzz",
        {
          body: n.message,
          // One per author: a newer post replaces it without a new alert
          tag: n.path ?? n.id,
          // No sound while Buzz is in front, which shows the post itself
          silent: windows.some((w) => w.focused),
          icon: new URL("icons/icon-192.png", self.location).href,
          // Android status bar: white on transparent
          badge: new URL("icons/badge-96.png", self.location).href,
          data: { path: n.path ?? new URL("./", self.location).pathname },
        },
      );
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const tab = open.find((c) => c.url.startsWith(self.location.origin));
      if (tab) {
        await tab.focus();
        // Refused for a tab this service worker doesn't control yet
        return tab.navigate(url).catch(() => self.clients.openWindow(url));
      }
      return self.clients.openWindow(url);
    })(),
  );
});
