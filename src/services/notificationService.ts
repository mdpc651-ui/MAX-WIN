import type { NotificationPermissionState, UserNotificationRecord } from '../types/auth';

export function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const perm = Notification.permission;
  if (perm === 'granted' || perm === 'denied' || perm === 'default') {
    return perm;
  }
  return 'default';
}

export async function requestMobileNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted' || result === 'denied' || result === 'default') {
      return result;
    }
    return getNotificationPermissionState();
  } catch {
    return getNotificationPermissionState();
  }
}

export async function showMobileNotification(options: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const notifTag = options.tag || `maxwin-${Date.now()}`;

  try {
    if ('serviceWorker' in navigator) {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
      ]);
      if (registration && 'showNotification' in registration) {
        await registration.showNotification(options.title, {
          body: options.body,
          tag: notifTag,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
        });
        return true;
      }
    }
  } catch {
    // Fall back to standard Notification constructor
  }

  try {
    new Notification(options.title, {
      body: options.body,
      tag: notifTag,
      icon: '/pwa-192x192.png',
    });
    return true;
  } catch {
    return false;
  }
}

export async function dispatchPendingMobileAlerts(
  userId: string,
  notifications: UserNotificationRecord[],
): Promise<string[]> {
  if (typeof window === 'undefined' || !userId || notifications.length === 0) {
    return [];
  }
  const permission = getNotificationPermissionState();
  if (permission !== 'granted') {
    return [];
  }

  const storageKey = `maxwin_seen_notifs_${userId}`;
  let seenIds: string[] = [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      seenIds = parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    seenIds = [];
  }

  const seenSet = new Set(seenIds);
  const unseen = notifications.filter((item) => !seenSet.has(item.id));
  if (unseen.length === 0) {
    return [];
  }

  const deliveredIds: string[] = [];
  // Dispatch newest up to 3 alerts at once so device notification tray is not flooded
  for (const item of unseen.slice(0, 3)) {
    const shown = await showMobileNotification({
      title: item.title,
      body: item.body,
      tag: `mw-notif-${item.id}`,
    });
    seenSet.add(item.id);
    if (shown) {
      deliveredIds.push(item.id);
    }
  }

  // Mark any remaining backlog items as seen after capping popup bursts
  for (const item of unseen.slice(3)) {
    seenSet.add(item.id);
  }

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(Array.from(seenSet).slice(-120)));
  } catch {
    // Ignore storage quota errors
  }

  return deliveredIds;
}
