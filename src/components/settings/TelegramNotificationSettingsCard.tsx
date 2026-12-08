import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, ExternalLink, RefreshCw, Send, Unlink, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import {
  createTelegramLink,
  DEFAULT_NOTIFICATION_PREFERENCES,
  getMyNotificationPreferences,
  getMyTelegramConnection,
  saveMyNotificationPreferences,
  sendTelegramTestNotification,
  unlinkTelegram,
  type NotificationPreferences,
  type TelegramConnection,
  type TelegramLinkResponse,
} from '@/services/telegram';
import { mapSupabaseError } from '@/lib/errors';
import { formatDate } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

interface TelegramNotificationSettingsCardProps {
  role: 'owner' | 'tenant';
}

interface PreferenceOption {
  key: keyof NotificationPreferences;
  label: string;
  description: string;
  ownerOnly?: boolean;
}

const PREFERENCE_OPTIONS: PreferenceOption[] = [
  {
    key: 'telegram_enabled',
    label: 'Aktifkan Notifikasi Telegram',
    description: 'Kontrol utama untuk menerima seluruh notifikasi KosManage melalui bot Telegram.',
  },
  {
    key: 'notify_payments',
    label: 'Notifikasi Pembayaran',
    description: 'Pembayaran berhasil dikonfirmasi, status pembayaran berubah, atau tagihan belum lunas.',
  },
  {
    key: 'notify_billing',
    label: 'Notifikasi Tagihan',
    description: 'Tagihan sewa bulanan baru diterbitkan dan pengingat menjelang jatuh tempo.',
  },
  {
    key: 'notify_maintenance',
    label: 'Notifikasi Maintenance',
    description: 'Laporan kerusakan baru dan pembaruan status perbaikan kamar.',
  },
  {
    key: 'notify_lease',
    label: 'Notifikasi Masa Sewa',
    description: 'Pengingat masa sewa akan berakhir serta pendaftaran penghuni baru.',
  },
  {
    key: 'notify_finance_summary',
    label: 'Ringkasan Keuangan',
    description: 'Ringkasan pembayaran dan piutang bulanan untuk pemilik kos.',
    ownerOnly: true,
  },
];

export default function TelegramNotificationSettingsCard({
  role,
}: TelegramNotificationSettingsCardProps) {
  const { user } = useAuth();
  const [connection, setConnection] = useState<TelegramConnection | null>(null);
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [pendingLink, setPendingLink] = useState<TelegramLinkResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<'link' | 'unlink' | 'test' | 'prefs' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function loadStatus() {
    setLoading(true);
    try {
      const [conn, loadedPrefs] = await Promise.all([
        getMyTelegramConnection(),
        getMyNotificationPreferences(),
      ]);
      setConnection(conn);
      setPrefs(loadedPrefs);
      if (conn?.is_active) {
        setPendingLink(null);
      }
    } catch (err) {
      setFeedback({ kind: 'err', text: mapSupabaseError(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStatus();
  }, []);

  async function handleConnect() {
    setBusyAction('link');
    setFeedback(null);
    try {
      const link = await createTelegramLink();
      setPendingLink(link);
      if (link.deep_link) {
        window.open(link.deep_link, '_blank', 'noopener,noreferrer');
        setFeedback({
          kind: 'ok',
          text: 'Tautan Telegram dibuat (berlaku 10 menit). Tekan Start di bot Telegram lalu klik "Periksa Status".',
        });
      } else {
        setFeedback({
          kind: 'err',
          text: 'Bot Telegram belum dikonfigurasi pada server.',
        });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat tautan Telegram.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUnlink() {
    setBusyAction('unlink');
    setFeedback(null);
    try {
      await unlinkTelegram();
      setConnection(null);
      setPendingLink(null);
      setFeedback({ kind: 'ok', text: 'Koneksi Telegram berhasil diputuskan.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal memutuskan koneksi Telegram.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendTest() {
    setBusyAction('test');
    setFeedback(null);
    try {
      const res = await sendTelegramTestNotification();
      setFeedback({
        kind: 'ok',
        text: res.mocked
          ? 'Notifikasi percobaan diproses pada mode uji (mock).'
          : 'Notifikasi percobaan berhasil dikirim ke Telegram Anda.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim notifikasi percobaan.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleTogglePreference(key: keyof NotificationPreferences) {
    if (!user) return;
    const next: NotificationPreferences = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setBusyAction('prefs');
    setFeedback(null);
    try {
      const saved = await saveMyNotificationPreferences(user.id, next);
      setPrefs(saved);
      setFeedback({ kind: 'ok', text: 'Preferensi notifikasi disimpan dan berlaku di Web & Mobile.' });
    } catch (err) {
      setPrefs(prefs);
      setFeedback({ kind: 'err', text: mapSupabaseError(err) });
    } finally {
      setBusyAction(null);
    }
  }

  const isLinked = Boolean(connection && connection.is_active);
  const visibleOptions = PREFERENCE_OPTIONS.filter((opt) => !opt.ownerOnly || role === 'owner');

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
          <CardTitle className="text-sm">Pengaturan Notifikasi Telegram</CardTitle>
        </div>
        {loading ? (
          <Skeleton className="h-5 w-24" />
        ) : isLinked ? (
          connection?.is_blocked ? (
            <Badge variant="destructive">Bot Diblokir</Badge>
          ) : (
            <Badge variant="success">Terhubung</Badge>
          )
        ) : (
          <Badge variant="secondary">Belum Terhubung</Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <>
            {feedback && (
              <div
                role={feedback.kind === 'ok' ? 'status' : 'alert'}
                className={`rounded-md p-3 text-sm ${
                  feedback.kind === 'ok'
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-destructive/10 text-destructive'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="rounded-xl border border-white/50 bg-white/40 p-3.5 dark:border-white/10 dark:bg-white/5">
              {isLinked && connection ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 text-sm">
                    {connection.is_blocked ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium">
                        {connection.telegram_username
                          ? `@${connection.telegram_username}`
                          : connection.telegram_first_name ?? 'Akun Telegram Terhubung'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Terhubung sejak {formatDate(connection.linked_at)}.
                        {connection.is_blocked
                          ? ' Bot diblokir pada Telegram Anda — buka blokir lalu hubungkan ulang.'
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleSendTest()}
                      disabled={busyAction !== null || connection.is_blocked}
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      {busyAction === 'test' ? 'Mengirim...' : 'Kirim Notifikasi Percobaan'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => void handleUnlink()}
                      disabled={busyAction !== null}
                    >
                      <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                      {busyAction === 'unlink' ? 'Memutuskan...' : 'Putuskan Telegram'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p className="text-sm font-medium text-foreground">Cara menghubungkan Telegram</p>
                    <ol className="list-decimal space-y-0.5 pl-4">
                      <li>Klik tombol <strong>Hubungkan Telegram</strong> untuk membuat tautan aman sekali pakai (berlaku 10 menit).</li>
                      <li>Buka bot KosManage di Telegram lalu tekan tombol <strong>Start</strong>.</li>
                      <li>Kembali ke halaman ini dan klik <strong>Periksa Status</strong> untuk memverifikasi koneksi.</li>
                    </ol>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleConnect()}
                      disabled={busyAction !== null}
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      {busyAction === 'link' ? 'Menyiapkan tautan...' : 'Hubungkan Telegram'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void loadStatus()}
                      disabled={busyAction !== null}
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Periksa Status
                    </Button>
                  </div>

                  {pendingLink?.deep_link && (
                    <div className="rounded-md bg-primary/5 p-2.5 text-xs">
                      <p className="font-medium text-foreground">Tautan aktif (berlaku 10 menit):</p>
                      <a
                        href={pendingLink.deep_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 break-all text-primary underline"
                      >
                        Buka @{pendingLink.bot_username ?? 'KosManageBot'} di Telegram
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Preferensi Notifikasi
              </p>
              <div className="divide-y divide-border/50 rounded-xl border border-white/50 bg-white/30 dark:border-white/10 dark:bg-white/5">
                {visibleOptions.map((opt) => {
                  const checked = prefs[opt.key];
                  const disabled =
                    busyAction === 'prefs' ||
                    (opt.key !== 'telegram_enabled' && !prefs.telegram_enabled);
                  return (
                    <label
                      key={opt.key}
                      className={`flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm ${
                        disabled ? 'opacity-60' : 'cursor-pointer'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block font-medium">{opt.label}</span>
                        <span className="block text-xs text-muted-foreground">{opt.description}</span>
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        aria-label={opt.label}
                        checked={checked}
                        disabled={disabled}
                        onChange={() => void handleTogglePreference(opt.key)}
                        className="h-4 w-4 shrink-0 accent-primary"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
