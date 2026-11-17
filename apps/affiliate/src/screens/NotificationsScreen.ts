import type { AffiliateApiClient } from '../api/client';

export type NotificationsScreenModel = {
  title: 'Notifications';
  description: string;
  settings: unknown | null;
  deliveries: unknown[];
  error: string | null;
  adminOverrideNote: string;
};

export const notificationsCopy = {
  title: 'Notifications',
  description:
    'WhatsApp preference and limited delivery history. Admin suspension always overrides your opt-in.',
  adminOverrideNote:
    'If an administrator suspends notifications, effective delivery stays off even when enabled here.',
} as const;

export async function loadNotificationsScreen(
  api: AffiliateApiClient,
): Promise<NotificationsScreenModel> {
  const result = await api.getNotifications();
  if (!result.ok) {
    return {
      title: 'Notifications',
      description: notificationsCopy.description,
      settings: null,
      deliveries: [],
      error: result.error,
      adminOverrideNote: notificationsCopy.adminOverrideNote,
    };
  }
  return {
    title: 'Notifications',
    description: notificationsCopy.description,
    settings: result.data,
    deliveries: [],
    error: null,
    adminOverrideNote: notificationsCopy.adminOverrideNote,
  };
}
