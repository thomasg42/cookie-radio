// Shows the notification. It keeps no copies of pages, so a phone never gets stuck on an old version.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* still show something: phones cancel pages that stay silent */ }
  e.waitUntil((async () => {
    await self.registration.showNotification(m.title || 'New cookie order', {
      body: m.body || 'Open Cookie Orders to see it.', tag: m.id, icon: 'icons/icon-192.png',
    });
    for (const page of await self.clients.matchAll({ type: 'window' })) page.postMessage('order');
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL('baker/', self.registration.scope).href;
  e.waitUntil((async () => {
    const page = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((c) => c.url.startsWith(url));
    return page ? page.focus() : self.clients.openWindow(url);
  })());
});
