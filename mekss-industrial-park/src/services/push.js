import apiClient from './api/base.api';

/** Device notifications: permission, this device's push subscription and local fallbacks. */
export const isIos = () => typeof navigator !== 'undefined'
  && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

const isStandalone = () => Boolean(
  window.matchMedia?.('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone,
);

/** 'granted' | 'default' | 'denied' | 'ios-install' (iPhone needs the app on the home screen) | 'unsupported'. */
export const notificationState = () => {
  if (typeof window === 'undefined') return 'unsupported';
  if (!('Notification' in window)) return isIos() && !isStandalone() ? 'ios-install' : 'unsupported';
  return window.Notification.permission;
};

export const requestNotificationPermission = async () => {
  if (!('Notification' in window)) return notificationState();
  return window.Notification.requestPermission();
};

/** The worker is registered by main.jsx in production builds only. */
const registration = async () => {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  return existing ? navigator.serviceWorker.ready : null;
};

const keyBytes = (value) => {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
};

const sameKey = (buffer, bytes) => {
  if (!buffer) return false;
  const current = new Uint8Array(buffer);
  return current.length === bytes.length && current.every((byte, index) => byte === bytes[index]);
};

/** Registers this device for the signed-in person; safe to call on every start. */
export const subscribeDevice = async () => {
  if (notificationState() !== 'granted') return false;
  const worker = await registration();
  if (!worker?.pushManager) return false;
  const { data } = await apiClient.get('/push/public-key');
  const applicationServerKey = keyBytes(data.publicKey);
  let subscription = await worker.pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options?.applicationServerKey, applicationServerKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ||= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  const { endpoint, keys } = subscription.toJSON();
  await apiClient.post('/push/subscribe', { endpoint, p256dh: keys.p256dh, auth: keys.auth });
  return true;
};

/** Called while still signed in, so a signed-out phone stops receiving this account's notifications. */
export const unsubscribeDevice = async () => {
  try {
    const worker = await registration();
    const subscription = await worker?.pushManager?.getSubscription();
    if (subscription) await apiClient.post('/push/unsubscribe', { endpoint: subscription.endpoint });
  } catch {
    // Signing out must never depend on this.
  }
};

/** Shows a system notification from the open app (same tag as the push, so it never doubles). */
export const showLocalNotification = async (item) => {
  if (notificationState() !== 'granted') return;
  const worker = await registration();
  await worker?.showNotification(item.title, {
    body: item.body,
    tag: item.id,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-96.png',
    dir: 'rtl',
    lang: 'fa',
    data: { url: `/messages?tab=notifications&notification=${item.id}` },
  });
};
