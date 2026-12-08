import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invokeTelegram, fromMock } = vi.hoisted(() => ({
  invokeTelegram: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: invokeTelegram,
    },
    from: fromMock,
  },
}));

import * as svc from './maintenance';

const sampleReport = {
  id: 'report-1',
  property_id: 'property-1',
  tenant_id: 'tenant-1',
  title: 'AC bocor',
  category: 'AC',
  status: 'in_progress',
  updated_at: '2026-12-08T10:00:00.000Z',
} as const;

describe('maintenance service contract', () => {
  it('mengekspos fungsi yang diharapkan, tanpa storage/upload', () => {
    for (const fn of [
      'getMaintenanceReports',
      'getMaintenanceReport',
      'getMyMaintenanceReports',
      'createMaintenanceReport',
      'updateMaintenanceReport',
      'updateMyMaintenanceReport',
    ]) {
      expect(typeof (svc as Record<string, unknown>)[fn]).toBe('function');
    }
    for (const fn of ['uploadReportPhoto', 'updateReportImage', 'getSignedUrl', 'createBucket', 'deleteMaintenanceReport']) {
      expect((svc as Record<string, unknown>)[fn]).toBeUndefined();
    }
  });
});

describe('maintenance Telegram notification dispatch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invokeTelegram.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('mengirim laporan baru ke pemilik properti dengan dedupe key stabil', async () => {
    await svc.dispatchMaintenanceTelegramNotification(
      'maintenance_created',
      { ...sampleReport, status: 'submitted' },
      'A-01',
    );

    expect(invokeTelegram).toHaveBeenCalledWith('telegram-notify', {
      body: {
        event_type: 'maintenance_created',
        property_id: 'property-1',
        dedupe_key: 'maintenance_created:report-1',
        data: {
          title: 'AC bocor',
          category: 'AC',
          status: 'Diajukan',
          room_number: 'A-01',
        },
      },
    });
  });

  it('mengirim perubahan status ke akun Telegram tenant yang terkait', async () => {
    await svc.dispatchMaintenanceTelegramNotification(
      'tenant_maintenance_status_changed',
      sampleReport,
      'A-01',
    );

    expect(invokeTelegram).toHaveBeenCalledWith('telegram-notify', {
      body: {
        event_type: 'tenant_maintenance_status_changed',
        property_id: 'property-1',
        tenant_id: 'tenant-1',
        dedupe_key: 'maintenance_status_changed:report-1:in_progress:2026-12-08T10:00:00.000Z',
        data: {
          title: 'AC bocor',
          status: 'Sedang diproses',
          room_number: 'A-01',
        },
      },
    });
  });

  it('tidak menggagalkan operasi maintenance ketika Telegram sedang gagal', async () => {
    invokeTelegram.mockRejectedValueOnce(new Error('Telegram unavailable'));

    await expect(svc.dispatchMaintenanceTelegramNotification(
      'maintenance_created',
      sampleReport,
      'A-01',
    )).resolves.toBeUndefined();
  });

  it('mengembalikan laporan yang sudah tersimpan tanpa menunggu Telegram', async () => {
    const savedReport = { ...sampleReport, status: 'submitted' };
    const single = vi.fn().mockResolvedValue({ data: savedReport, error: null });
    const insert = vi.fn().mockReturnValue({
      select: () => ({ single }),
    });
    fromMock.mockReturnValue({ insert });

    let releaseTelegram: ((value: unknown) => void) | undefined;
    invokeTelegram.mockImplementation(() => new Promise((resolve) => {
      releaseTelegram = resolve;
    }));

    const reportPromise = svc.createMaintenanceReport(
      {
        propertyId: 'property-1',
        tenantId: 'tenant-1',
        roomId: 'room-1',
        roomNumber: 'A-01',
      },
      {
        title: 'AC bocor',
        description: 'Air menetes dari AC',
        category: 'AC',
        priority: 'medium',
      },
    );

    const finishedBeforeTelegram = await Promise.race([
      reportPromise.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 25)),
    ]);

    expect(finishedBeforeTelegram).toBe(true);
    expect(invokeTelegram).toHaveBeenCalledWith('telegram-notify', expect.any(Object));
    releaseTelegram?.({ data: { ok: true }, error: null });
    await reportPromise;
  });
});
