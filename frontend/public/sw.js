self.addEventListener('push', (event) => {
  if (!event.data) {
    return;
  }

  const payload = event.data.json();
  const options = {
    body: payload.body,
    tag: payload.tag,
    requireInteraction: Boolean(payload.requireInteraction),
    data: payload.data || {},
    icon: '/favicon.svg',
    badge: '/favicon.svg'
  };

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Health Monitor', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/dashboard';

  event.waitUntil((async () => {
    const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const matchingClient = windowClients.find((client) => client.url.includes(targetUrl));

    if (matchingClient) {
      await matchingClient.focus();
      return;
    }

    await self.clients.openWindow(targetUrl);
  })());
});

self.addEventListener('sync', (event) => {
  if (event.tag !== 'health-sync') {
    return;
  }

  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clients.forEach((client) => {
      client.postMessage({ type: 'HEALTH_SYNC_REQUEST' });
    });
  })());
});
