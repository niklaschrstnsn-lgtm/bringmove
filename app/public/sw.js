/* BringMove Web-App: Service Worker nur für Push-Mitteilungen (kein Offline-Speicher).
 * Nachricht vom Server (backend/src/webpush.ts): { title, body, url, image?, tag?, important? } */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const icon = new URL('icon-192.png', self.registration.scope).href;
  e.waitUntil(self.registration.showNotification(d.title || 'BringMove', {
    body: d.body || '', icon, badge: icon, image: d.image, tag: d.tag, renotify: !!d.tag, silent: false, vibrate: [180, 90, 180], requireInteraction: !!d.important,
    data: { url: d.url || self.registration.scope }, lang: 'de',
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus().then(w => (w && 'navigate' in w ? w.navigate(url) : w));
    return self.clients.openWindow(url);
  }));
});
