/*
 * Service worker di SeaPulse: SOLO notifiche push (avvisi sui preferiti).
 * Volutamente niente "fetch" e niente cache: l'app funziona e si aggiorna
 * esattamente come senza service worker; questo file si sveglia solo quando
 * arriva un avviso o lo si tocca.
 *
 * Messaggio atteso (lo cifra e lo manda la pipeline):
 *   { "title": "...", "body": "...", "url": "/?spot=<slug>", "tag": "spot-<id>" }
 * Stesso `tag` = la notifica nuova sostituisce la vecchia dello stesso spot,
 * così non si accumulano.
 */

const ICON = "/icons/icon-192.png";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" && data.title ? data.title : "SeaPulse";
  const options = {
    body: typeof data.body === "string" ? data.body : "",
    icon: ICON,
    tag: typeof data.tag === "string" ? data.tag : undefined,
    renotify: typeof data.tag === "string",
    data: { url: safeUrl(data.url) },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(safeUrl(event.notification.data && event.notification.data.url), self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});

/** Solo indirizzi del nostro sito ("/..."): un messaggio non può mandare altrove. */
function safeUrl(url) {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : "/";
}
