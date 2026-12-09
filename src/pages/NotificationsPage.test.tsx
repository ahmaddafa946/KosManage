import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import NotificationsPage from '@/pages/NotificationsPage';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  refresh: vi.fn(),
  notifications: [] as Array<{
    id: string;
    profile_id: string;
    title: string;
    message: string;
    type: string;
    data: Record<string, unknown> | null;
    is_read: boolean;
    created_at: string;
  }>,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({ role: 'owner' }),
}));

vi.mock('@/features/notifications/NotificationProvider', () => ({
  useNotifications: () => ({
    notifications: mocks.notifications,
    unreadCount: mocks.notifications.filter((item) => !item.is_read).length,
    loading: false,
    error: null,
    refresh: mocks.refresh,
    markAsRead: mocks.markAsRead,
    markAllAsRead: mocks.markAllAsRead,
  }),
}));

describe('NotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.notifications = [{
      id: 'maintenance-1',
      profile_id: 'owner-1',
      title: 'Laporan maintenance baru',
      message: 'Laporan kamar A1',
      type: 'maintenance_created',
      data: null,
      is_read: false,
      created_at: '2026-12-09T00:00:00.000Z',
    }];
  });

  it('opens the related page even when marking the notification read fails', async () => {
    mocks.markAsRead.mockRejectedValueOnce(new Error('temporary network error'));

    render(<NotificationsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Buka notifikasi Laporan maintenance baru' }));

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/reports');
      expect(screen.getByRole('alert').textContent).toContain(
        'Status notifikasi gagal diperbarui',
      );
    });
  });
});
