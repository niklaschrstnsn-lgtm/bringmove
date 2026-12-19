// Nur für "Zum Startbildschirm hinzufügen" – kein Offline-Speicher, damit nie eine alte Seite erscheint.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
