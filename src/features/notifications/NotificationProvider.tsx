import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase } from '@/lib/supabase';

export interface AppNotification {
  id: string;
  profile_id: string;
  title: string;
  message: string;
  type: string;
  data: Record<string, unknown> | null;
  is_read: boolean;
  created_at: string;
}

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const userId = user?.id;
    if (!userId) {
      setNotifications([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const { data, error: queryError } = await supabase
      .from('notifications')
      .select('id, profile_id, title, message, type, data, is_read, created_at')
      .eq('profile_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (queryError) {
      setError('Notifikasi belum dapat dimuat. Periksa koneksi lalu coba lagi.');
      setLoading(false);
      throw queryError;
    }

    setNotifications((data ?? []) as AppNotification[]);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    const userId = user?.id;

    if (!userId) {
      setNotifications([]);
      setLoading(false);
      setError(null);
      return;
    }

    setNotifications([]);
    setLoading(true);
    setError(null);

    void (async () => {
      const { data, error: queryError } = await supabase
        .from('notifications')
        .select('id, profile_id, title, message, type, data, is_read, created_at')
        .eq('profile_id', userId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!active) return;
      if (queryError) {
        setError('Notifikasi belum dapat dimuat. Periksa koneksi lalu coba lagi.');
      } else {
        setNotifications((data ?? []) as AppNotification[]);
      }
      setLoading(false);
    })();

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `profile_id=eq.${userId}`,
        },
        (payload) => {
          if (!active) return;

          if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string }).id;
            if (deletedId) {
              setNotifications((current) => current.filter((item) => item.id !== deletedId));
            }
            return;
          }

          const record = payload.new as AppNotification;
          if (!record?.id || record.profile_id !== userId) return;

          setNotifications((current) => {
            const exists = current.some((item) => item.id === record.id);
            const next = exists
              ? current.map((item) => item.id === record.id ? record : item)
              : [record, ...current];
            return next
              .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
              .slice(0, 50);
          });
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setError('Pembaruan real-time terputus. Daftar tetap bisa diperbarui manual.');
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const markAsRead = useCallback(async (id: string) => {
    const userId = user?.id;
    if (!userId) return;

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('profile_id', userId);

    if (updateError) throw updateError;
    setNotifications((current) => current.map((item) =>
      item.id === id ? { ...item, is_read: true } : item,
    ));
  }, [user?.id]);

  const markAllAsRead = useCallback(async () => {
    const userId = user?.id;
    if (!userId) return;

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('profile_id', userId)
      .eq('is_read', false);

    if (updateError) throw updateError;
    setNotifications((current) => current.map((item) => ({ ...item, is_read: true })));
  }, [user?.id]);

  const value = useMemo<NotificationContextValue>(() => ({
    notifications,
    unreadCount: notifications.filter((item) => !item.is_read).length,
    loading,
    error,
    refresh,
    markAsRead,
    markAllAsRead,
  }), [notifications, loading, error, refresh, markAsRead, markAllAsRead]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications harus dipakai di dalam NotificationProvider.');
  }
  return context;
}
