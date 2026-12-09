import { describe, expect, it } from 'vitest';
import {
  getNotificationDestination,
  isCurrentNotificationAccount,
  isLatestNotificationRefresh,
  markSelectedNotificationsAsRead,
  mergeNotificationSnapshot,
} from './notification-utils';

describe('getNotificationDestination', () => {
  it('opens maintenance reports for the correct role', () => {
    expect(getNotificationDestination({ type: 'maintenance_created' }, 'owner')).toBe('/reports');
    expect(getNotificationDestination({ type: 'maintenance_status_changed' }, 'tenant')).toBe('/tenant/reports');
    expect(getNotificationDestination({ type: 'maintenance_received' }, 'tenant')).toBe('/tenant/reports');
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


const notification = (
  id: string,
  is_read = false,
  created_at = '2026-12-09T00:00:00.000Z',
) => ({
  id,
  profile_id: 'profile-1',
  title: id,
  message: `Pesan ${id}`,
  type: 'maintenance_created',
  data: null,
  is_read,
  created_at,
});

describe('notification state helpers', () => {
  it('keeps realtime inserts received while the initial snapshot is loading', () => {
    const snapshot = [notification('older')];
    const inserted = notification('newer', false, '2026-12-09T00:01:00.000Z');

    const result = mergeNotificationSnapshot(snapshot, [
      { eventType: 'INSERT', notification: inserted },
    ]);

    expect(result.map((item) => item.id)).toEqual(['newer', 'older']);
  });

  it('lets a realtime update override the older snapshot version', () => {
    const snapshot = [notification('same-row', false)];
    const updated = notification('same-row', true);

    const result = mergeNotificationSnapshot(snapshot, [
      { eventType: 'UPDATE', notification: updated },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].is_read).toBe(true);
  });

  it('does not resurrect notifications removed by a realtime delete', () => {
    const snapshot = [notification('deleted'), notification('kept')];

    const result = mergeNotificationSnapshot(snapshot, [
      { eventType: 'DELETE', id: 'deleted' },
    ]);

    expect(result.map((item) => item.id)).toEqual(['kept']);
  });

  it('marks only rows returned by the bulk update as read', () => {
    const result = markSelectedNotificationsAsRead(
      [notification('existing'), notification('arrived-during-request')],
      ['existing'],
    );

    expect(result.find((item) => item.id === 'existing')?.is_read).toBe(true);
    expect(result.find((item) => item.id === 'arrived-during-request')?.is_read).toBe(false);
  });

  it('rejects refresh results after the active account changes', () => {
    expect(isCurrentNotificationAccount('profile-old', 'profile-new')).toBe(false);
    expect(isCurrentNotificationAccount('profile-current', 'profile-current')).toBe(true);
  });


  it('rejects snapshots from superseded concurrent refresh requests', () => {
    expect(isLatestNotificationRefresh(1, 2)).toBe(false);
    expect(isLatestNotificationRefresh(2, 2)).toBe(true);
  });
});
