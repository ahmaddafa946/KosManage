import type { UserRole } from '@/types/database';

export interface NotificationRecord {
  id: string;
  profile_id: string;
  title: string;
  message: string;
  type: string;
  data: Record<string, unknown> | null;
  is_read: boolean;
  created_at: string;
}

export type NotificationRealtimeChange =
  | { eventType: 'INSERT' | 'UPDATE'; notification: NotificationRecord }
  | { eventType: 'DELETE'; id: string };

export function applyNotificationRealtimeChange(
  notifications: NotificationRecord[],
  change: NotificationRealtimeChange,
  limit = 50,
): NotificationRecord[] {
  if (change.eventType === 'DELETE') {
    return notifications.filter((item) => item.id !== change.id);
  }

  const exists = notifications.some((item) => item.id === change.notification.id);
  const next = exists
    ? notifications.map((item) =>
        item.id === change.notification.id ? change.notification : item,
      )
    : [change.notification, ...notifications];

  return next
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, limit);
}

export function mergeNotificationSnapshot(
  snapshot: NotificationRecord[],
  realtimeChanges: NotificationRealtimeChange[],
  limit = 50,
): NotificationRecord[] {
  return realtimeChanges.reduce(
    (current, change) => applyNotificationRealtimeChange(current, change, limit),
    [...snapshot]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .slice(0, limit),
  );
}

export function markSelectedNotificationsAsRead(
  notifications: NotificationRecord[],
  updatedIds: string[],
): NotificationRecord[] {
  const updated = new Set(updatedIds);
  if (updated.size === 0) return notifications;

  return notifications.map((item) =>
    updated.has(item.id) ? { ...item, is_read: true } : item,
  );
}

export function isCurrentNotificationAccount(
  requestUserId: string,
  currentUserId: string | null,
): boolean {
  return currentUserId === requestUserId;
}

export function isLatestNotificationRefresh(
  requestId: number,
  latestRequestId: number,
): boolean {
  return requestId === latestRequestId;
}


export interface NotificationTarget {
  type: string;
  data?: Record<string, unknown> | null;
}

export function getNotificationDestination(
  notification: NotificationTarget,
  role: UserRole,
): string {
  const type = notification.type;

  if (type === 'maintenance_created' || type === 'maintenance_status_changed') {
    return role === 'tenant' ? '/tenant/reports' : '/reports';
  }

  if (
    type.startsWith('payment_') ||
    type.startsWith('tenant_payment_') ||
    type === 'invoice_created' ||
    type === 'billing_created' ||
    type === 'cash_confirmation_required' ||
    type === 'cash_payment_rejected'
  ) {
    if (role === 'tenant') return '/tenant/payments';
    return '/payments';
  }

  if (type === 'tenant_registered' || type === 'lease_expiring' || type === 'tenant_lease_expiring') {
    return role === 'tenant' ? '/tenant' : '/tenants';
  }

  if (type === 'finance_summary') {
    return role === 'tenant' ? '/tenant/history' : '/financial-reports';
  }

  return role === 'tenant' ? '/tenant' : '/dashboard';
}
