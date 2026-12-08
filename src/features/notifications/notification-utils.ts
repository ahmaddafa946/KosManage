import type { UserRole } from '@/types/database';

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
