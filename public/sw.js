/* Web Push Service Worker */
// Take control right away so a new version (and push handling) is active
// without waiting for every tab to close.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_e) {
    try {
      payload = { title: 'Notification', body: event.data?.text?.() };
    } catch (_e2) {
      payload = { title: 'Notification', body: '' };
    }
  }
  const title = payload.title || 'New pickup request';
  const options = {
    body: payload.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    data: {
      url: payload.url || '/',
      ...(payload.data || {}),
    },
    requireInteraction: true,
    // Vibrate pattern for Android; iOS ignores it.
    vibrate: [250, 100, 250, 100, 400],
    // Same tag replaces the previous notification instead of piling up; renotify
    // still makes the phone sound again.
    tag: payload.tag || payload.data?.tag || 'scrapco-pickup-offer',
    renotify: true,
  };
  // Every push must end in a visible notification (iPhones revoke permission otherwise).
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/';
  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of allClients) {
        try {
          if ('focus' in client) {
            await client.focus();
            if ('navigate' in client) await client.navigate(targetUrl);
            return;
          }
        } catch (_e) {}
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
