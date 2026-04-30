import api from './api';

const SERVICE_WORKER_PATH = '/sw.js';

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
};

export const supportsPushNotifications = () => (
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'serviceWorker' in navigator &&
  'PushManager' in window
);

export const registerNotificationServiceWorker = async () => {
  if (!supportsPushNotifications()) {
    return null;
  }

  return navigator.serviceWorker.register(SERVICE_WORKER_PATH);
};

export const getPushPermissionState = () => {
  if (!supportsPushNotifications()) {
    return 'unsupported';
  }

  return Notification.permission;
};

export const getExistingPushSubscription = async () => {
  if (!supportsPushNotifications()) {
    return null;
  }

  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
};

export const syncExistingPushSubscription = async () => {
  if (!supportsPushNotifications() || Notification.permission !== 'granted') {
    return null;
  }

  const registration = await registerNotificationServiceWorker();
  const subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    return null;
  }

  await api.post('/api/notifications/subscriptions', {
    subscription: subscription.toJSON()
  });

  return subscription;
};

export const subscribeToBrowserNotifications = async () => {
  if (!supportsPushNotifications()) {
    throw new Error('This browser does not support push notifications.');
  }

  const statusResponse = await api.get('/api/notifications/status');
  const publicKey = statusResponse.data.vapidPublicKey;

  if (!publicKey) {
    throw new Error('Push notifications are not configured on the server.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted.');
  }

  const registration = await registerNotificationServiceWorker();

  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    await api.post('/api/notifications/subscriptions', {
      subscription: existing.toJSON()
    });
    return existing;
  }

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey)
  });

  await api.post('/api/notifications/subscriptions', {
    subscription: subscription.toJSON()
  });

  return subscription;
};

export const unsubscribeFromBrowserNotifications = async () => {
  const subscription = await getExistingPushSubscription();
  if (!subscription) {
    return;
  }

  await api.delete('/api/notifications/subscriptions', {
    data: { endpoint: subscription.endpoint }
  });

  await subscription.unsubscribe();
};
