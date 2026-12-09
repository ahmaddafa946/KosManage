import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  applyNotificationRealtimeChange,
  isCurrentNotificationAccount,
  isLatestNotificationRefresh,
  markSelectedNotificationsAsRead,
  mergeNotificationSnapshot,
  type NotificationRealtimeChange,
  type NotificationRecord,
} from './notification-utils';

export type AppNotification = NotificationRecord;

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
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // A manual refresh may finish after logout or another account signs in.
  // Keep the currently rendered account ID outside any request closure.
  const currentUserIdRef = useRef<string | null>(user?.id ?? null);
  currentUserIdRef.current = user?.id ?? null;

  // Realtime changes are buffered while a REST snapshot is in flight. The
  // snapshot is then reconciled with those events instead of overwriting them.
  const eventSequenceRef = useRef(0);
  const realtimeChangesRef = useRef<
    Array<{ sequence: number; change: NotificationRealtimeChange }>
  >([]);
  const refreshRequestRef = useRef(0);
  const unreadCountRequestRef = useRef(0);

  const refreshUnreadCount = useCallback(async (requestUserId: string) => {
    const requestSequence = ++unreadCountRequestRef.current;
    try {
      const { count, error: countError } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('profile_id', requestUserId)
        .eq('is_read', false);

      if (!isCurrentNotificationAccount(requestUserId, currentUserIdRef.current)) return;
      if (requestSequence !== unreadCountRequestRef.current) return;

      if (countError) {
        setError('Jumlah notifikasi belum dapat diperbarui. Coba muat ulang.');
        return;
      }

      setUnreadCount(count ?? 0);
    } catch {
      if (!isCurrentNotificationAccount(requestUserId, currentUserIdRef.current)) return;
      if (requestSequence !== unreadCountRequestRef.current) return;
      setError('Jumlah notifikasi belum dapat diperbarui. Coba muat ulang.');
    }
  }, []);

  const refresh = useCallback(async () => {
    const requestUserId = user?.id;
    if (!requestUserId) {
      refreshRequestRef.current += 1;
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      setError(null);
      return;
    }

    const requestId = ++refreshRequestRef.current;
    const startingEventSequence = eventSequenceRef.current;
    setLoading(true);
    setError(null);

    let data: AppNotification[] | null = null;
    let queryError: unknown = null;
    try {
      const result = await supabase
        .from('notifications')
        .select('id, profile_id, title, message, type, data, is_read, created_at')
        .eq('profile_id', requestUserId)
        .order('created_at', { ascending: false })
        .limit(50);
      data = (result.data ?? []) as AppNotification[];
      queryError = result.error;
    } catch {
      if (
        !isCurrentNotificationAccount(requestUserId, currentUserIdRef.current) ||
        !isLatestNotificationRefresh(requestId, refreshRequestRef.current)
      ) return;
      setError('Notifikasi belum dapat dimuat. Periksa koneksi lalu coba lagi.');
      setLoading(false);
      return;
    }

    // Only the most recent snapshot may commit. This prevents a slower
    // reconnect/manual refresh from overwriting a newer reconciled snapshot.
    if (
      !isCurrentNotificationAccount(requestUserId, currentUserIdRef.current) ||
      !isLatestNotificationRefresh(requestId, refreshRequestRef.current)
    ) return;

    if (queryError) {
      setError('Notifikasi belum dapat dimuat. Periksa koneksi lalu coba lagi.');
      setLoading(false);
      return;
    }

    const changesDuringRequest = realtimeChangesRef.current
      .filter((entry) => entry.sequence > startingEventSequence)
      .map((entry) => entry.change);

    setNotifications(
      mergeNotificationSnapshot(
        data ?? [],
        changesDuringRequest,
      ),
    );

    // The changes in this snapshot have now been reconciled. Keep only any
    // events that arrive after the current sequence value.
    const reconciledSequence = eventSequenceRef.current;
    realtimeChangesRef.current = realtimeChangesRef.current.filter(
      (entry) => entry.sequence > reconciledSequence,
    );

    setLoading(false);
    void refreshUnreadCount(requestUserId);
  }, [user?.id, refreshUnreadCount]);

  useEffect(() => {
    let active = true;
    let initialLoadStarted = false;
    const userId = user?.id;

    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      setError(null);
      return;
    }

    setNotifications([]);
    setUnreadCount(0);
    setLoading(true);
    setError(null);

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
          if (!active || !isCurrentNotificationAccount(userId, currentUserIdRef.current)) {
            return;
          }

          let change: NotificationRealtimeChange;
          if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string }).id;
            if (!deletedId) return;
            change = { eventType: 'DELETE', id: deletedId };
          } else {
            const record = payload.new as AppNotification;
            if (!record?.id || record.profile_id !== userId) return;
            change = {
              eventType: payload.eventType === 'INSERT' ? 'INSERT' : 'UPDATE',
              notification: record,
            };
          }

          const sequence = ++eventSequenceRef.current;
          realtimeChangesRef.current.push({ sequence, change });
          if (realtimeChangesRef.current.length > 200) {
            realtimeChangesRef.current = realtimeChangesRef.current.slice(-200);
          }

          setNotifications((current) =>
            applyNotificationRealtimeChange(current, change),
          );
          // Query the full unread total; the visible list is intentionally
          // limited to 50 rows and is not a reliable unread-count source.
          void refreshUnreadCount(userId);
        },
      )
      .subscribe((status) => {
        if (!active || !isCurrentNotificationAccount(userId, currentUserIdRef.current)) {
          return;
        }

        if (status === 'SUBSCRIBED') {
          // Subscribe first, then take the REST snapshot. This closes the gap
          // where an insert could occur between snapshot and subscription.
          // Refresh again after a reconnect to catch events missed while offline.
          initialLoadStarted = true;
          setError(null);
          void refresh();
          return;
        }

        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setError('Pembaruan real-time terputus. Daftar tetap bisa diperbarui manual.');
          // Load the persisted list even when Realtime cannot connect.
          if (!initialLoadStarted) {
            initialLoadStarted = true;
            void refresh();
          }
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [user?.id, refresh, refreshUnreadCount]);

  const markAsRead = useCallback(async (id: string) => {
    const userId = user?.id;
    if (!userId) return;

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('profile_id', userId);

    if (updateError) throw updateError;

    if (!isCurrentNotificationAccount(userId, currentUserIdRef.current)) return;
    setNotifications((current) => current.map((item) =>
      item.id === id ? { ...item, is_read: true } : item,
    ));
    void refreshUnreadCount(userId);
  }, [user?.id, refreshUnreadCount]);

  const markAllAsRead = useCallback(async () => {
    const userId = user?.id;
    if (!userId) return;

    const { data, error: updateError } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('profile_id', userId)
      .eq('is_read', false)
      .select('id');

    if (updateError) throw updateError;

    if (!isCurrentNotificationAccount(userId, currentUserIdRef.current)) return;
    // Only mark rows returned by the database write. A notification inserted
    // after that write must remain unread in local state as it does in the DB.
    const updatedIds = (data ?? []).map((row) => row.id as string);
    setNotifications((current) =>
      markSelectedNotificationsAsRead(current, updatedIds),
    );
    void refreshUnreadCount(userId);
  }, [user?.id, refreshUnreadCount]);

  const value = useMemo<NotificationContextValue>(() => ({
    notifications,
    unreadCount,
    loading,
    error,
    refresh,
    markAsRead,
    markAllAsRead,
  }), [
    notifications,
    unreadCount,
    loading,
    error,
    refresh,
    markAsRead,
    markAllAsRead,
  ]);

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
