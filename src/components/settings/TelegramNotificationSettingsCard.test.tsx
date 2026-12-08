import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TelegramNotificationSettingsCard from './TelegramNotificationSettingsCard';

const mocks = vi.hoisted(() => ({
  getMyTelegramConnection: vi.fn(),
  getMyNotificationPreferences: vi.fn(),
  saveMyNotificationPreferences: vi.fn(),
  createTelegramLink: vi.fn(),
  unlinkTelegram: vi.fn(),
  sendTelegramTestNotification: vi.fn(),
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'owner@kosmanage.test' },
  }),
}));

vi.mock('@/services/telegram', async () => {
  const actual = await vi.importActual<typeof import('@/services/telegram')>('@/services/telegram');
  return {
    ...actual,
    getMyTelegramConnection: mocks.getMyTelegramConnection,
    getMyNotificationPreferences: mocks.getMyNotificationPreferences,
    saveMyNotificationPreferences: mocks.saveMyNotificationPreferences,
    createTelegramLink: mocks.createTelegramLink,
    unlinkTelegram: mocks.unlinkTelegram,
    sendTelegramTestNotification: mocks.sendTelegramTestNotification,
  };
});

describe('TelegramNotificationSettingsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMyNotificationPreferences.mockResolvedValue({
      telegram_enabled: true,
      notify_payments: true,
      notify_billing: true,
      notify_maintenance: true,
      notify_lease: true,
      notify_finance_summary: true,
    });
    vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  it('menampilkan status belum terhubung dan membuat deep link saat tombol Hubungkan Telegram diklik', async () => {
    mocks.getMyTelegramConnection.mockResolvedValue(null);
    mocks.createTelegramLink.mockResolvedValue({
      deep_link: 'https://t.me/KosManageBot?start=abc123token456789',
      expires_at: '2026-12-07T15:10:00Z',
      expires_in_seconds: 600,
      bot_username: 'KosManageBot',
      bot_configured: true,
    });

    render(<TelegramNotificationSettingsCard role="owner" />);

    await waitFor(() => {
      expect(screen.getByText('Belum Terhubung')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Hubungkan Telegram/i }));

    await waitFor(() => {
      expect(mocks.createTelegramLink).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Buka @KosManageBot di Telegram/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Ringkasan Keuangan')).toBeInTheDocument();
  });

  it('menampilkan status terhubung, mengirim notifikasi percobaan, dan memutuskan koneksi', async () => {
    mocks.getMyTelegramConnection.mockResolvedValue({
      id: 'conn-1',
      user_id: 'user-1',
      telegram_chat_id: '123456789',
      telegram_username: 'pemilik_kos',
      telegram_first_name: 'Ahmad',
      is_active: true,
      is_blocked: false,
      linked_at: '2026-12-07T10:00:00Z',
    });
    mocks.sendTelegramTestNotification.mockResolvedValue({ ok: true, status: 'sent', message_id: 42 });
    mocks.unlinkTelegram.mockResolvedValue(undefined);

    render(<TelegramNotificationSettingsCard role="tenant" />);

    await waitFor(() => {
      expect(screen.getByText('Terhubung')).toBeInTheDocument();
      expect(screen.getByText('@pemilik_kos')).toBeInTheDocument();
    });

    // Tenant tidak melihat opsi ownerOnly (Ringkasan Keuangan)
    expect(screen.queryByLabelText('Ringkasan Keuangan')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Kirim Notifikasi Percobaan/i }));
    await waitFor(() => {
      expect(mocks.sendTelegramTestNotification).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Putuskan Telegram/i }));
    await waitFor(() => {
      expect(mocks.unlinkTelegram).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Belum Terhubung')).toBeInTheDocument();
    });
  });

  it('menyimpan perubahan preferensi notifikasi ke Supabase', async () => {
    mocks.getMyTelegramConnection.mockResolvedValue(null);
    mocks.saveMyNotificationPreferences.mockResolvedValue({
      telegram_enabled: true,
      notify_payments: false,
      notify_billing: true,
      notify_maintenance: true,
      notify_lease: true,
      notify_finance_summary: true,
    });

    render(<TelegramNotificationSettingsCard role="owner" />);

    await waitFor(() => {
      expect(screen.getByLabelText('Notifikasi Pembayaran')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Notifikasi Pembayaran'));

    await waitFor(() => {
      expect(mocks.saveMyNotificationPreferences).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ notify_payments: false }),
      );
    });
  });
});
