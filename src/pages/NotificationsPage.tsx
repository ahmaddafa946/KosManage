import { useState } from 'react';
import {
  Bell,
  CheckCheck,
  CreditCard,
  FileText,
  ReceiptText,
  Users,
  Wrench,
  RefreshCw,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { useNotifications, type AppNotification } from '@/features/notifications/NotificationProvider';
import { getNotificationDestination } from '@/features/notifications/notification-utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function iconFor(type: string): LucideIcon {
  if (type.startsWith('maintenance_')) return Wrench;
  if (type.startsWith('payment_') || type.startsWith('tenant_payment_') || type === 'cash_confirmation_required') return CreditCard;
  if (type.includes('billing') || type.includes('invoice')) return ReceiptText;
  if (type.includes('tenant') || type.includes('lease')) return Users;
  if (type.includes('report')) return FileText;
  return Bell;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Waktu tidak diketahui';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const {
    notifications,
    unreadCount,
    loading,
    error,
    refresh,
    markAsRead,
    markAllAsRead,
  } = useNotifications();
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  async function openNotification(item: AppNotification) {
    setActionError(null);
    setBusyId(item.id);
    try {
      if (!item.is_read) await markAsRead(item.id);
    } catch {
      // A temporary read-state failure should not block opening the related
      // page. The notification remains unread and can be retried later.
      setActionError('Status notifikasi gagal diperbarui. Notifikasi tetap dapat dibuka.');
    } finally {
      setBusyId(null);
    }

    navigate(getNotificationDestination(item, role));
  }

  async function handleMarkAll() {
    setMarkingAll(true);
    setActionError(null);
    try {
      await markAllAsRead();
    } catch {
      setActionError('Notifikasi belum berhasil ditandai sudah dibaca.');
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            <h1 className="text-xl font-semibold">Pusat Notifikasi</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {unreadCount > 0
              ? `Kamu memiliki ${unreadCount} notifikasi yang belum dibaca.`
              : 'Semua informasi terbaru akunmu ada di sini.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading} aria-label="Muat ulang notifikasi">
            <RefreshCw className="mr-2 h-4 w-4" /> Muat ulang
          </Button>
          <Button size="sm" onClick={() => void handleMarkAll()} disabled={unreadCount === 0 || markingAll}>
            <CheckCheck className="mr-2 h-4 w-4" />
            {markingAll ? 'Memproses...' : 'Tandai semua dibaca'}
          </Button>
        </div>
      </div>

      {(error || actionError) && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {actionError ?? error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-label="Memuat notifikasi">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Bell className="h-7 w-7" />
            </span>
            <div>
              <h2 className="font-semibold">Belum ada notifikasi</h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Notifikasi maintenance, pembayaran, dan informasi akun akan muncul di halaman ini.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => {
            const Icon = iconFor(item.type);
            return (
              <Card
                key={item.id}
                className={item.is_read ? 'transition-colors' : 'border-primary/30 bg-primary/[0.035] transition-colors'}
              >
                <CardContent className="flex items-start gap-3 p-4">
                  <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.is_read ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <button
                    type="button"
                    aria-label={`Buka notifikasi ${item.title}`}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    onClick={() => void openNotification(item)}
                    disabled={busyId === item.id}
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{item.title}</span>
                      {!item.is_read && <span className="h-2 w-2 rounded-full bg-primary" aria-label="Belum dibaca" />}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{item.message}</span>
                    <span className="mt-2 block text-xs text-muted-foreground">{formatDate(item.created_at)}</span>
                  </button>
                  {!item.is_read && (
                    <button
                      type="button"
                      aria-label={`Tandai ${item.title} sudah dibaca`}
                      title="Tandai sudah dibaca"
                      disabled={busyId === item.id}
                      onClick={() => void markAsRead(item.id).catch(() => setActionError('Status notifikasi gagal diperbarui. Coba lagi.'))}
                      className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                    >
                      <CheckCheck className="h-4 w-4" />
                    </button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
