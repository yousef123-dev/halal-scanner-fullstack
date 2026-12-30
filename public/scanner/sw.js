/* Minimal pass-through service worker for the scanner app.
   Keeps registration working without interfering with Vercel caching. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
