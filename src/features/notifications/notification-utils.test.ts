import { describe, expect, it } from 'vitest';
import { getNotificationDestination } from './notification-utils';

describe('getNotificationDestination', () => {
  it('opens maintenance reports for the correct role', () => {
    expect(getNotificationDestination({ type: 'maintenance_created' }, 'owner')).toBe('/reports');
    expect(getNotificationDestination({ type: 'maintenance_status_changed' }, 'tenant')).toBe('/tenant/reports');
  });

  it('opens payment pages for owner and tenant events', () => {
    expect(getNotificationDestination({ type: 'payment_success' }, 'tenant')).toBe('/tenant/payments');
    expect(getNotificationDestination({ type: 'cash_confirmation_required' }, 'owner')).toBe('/payments');
    expect(getNotificationDestination({ type: 'tenant_payment_status_changed' }, 'tenant')).toBe('/tenant/payments');
  });

  it('routes lease and finance events to their related pages', () => {
    expect(getNotificationDestination({ type: 'tenant_registered' }, 'owner')).toBe('/tenants');
    expect(getNotificationDestination({ type: 'finance_summary' }, 'owner')).toBe('/financial-reports');
  });

  it('falls back to the correct role dashboard for unknown event types', () => {
    expect(getNotificationDestination({ type: 'unknown' }, 'owner')).toBe('/dashboard');
    expect(getNotificationDestination({ type: 'unknown' }, 'tenant')).toBe('/tenant');
  });
});
