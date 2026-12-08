import { supabase } from '@/lib/supabase';

export interface TelegramConnection {
  id: string;
  user_id: string;
  telegram_chat_id: string;
  telegram_username: string | null;
  telegram_first_name: string | null;
  is_active: boolean;
  is_blocked: boolean;
  linked_at: string;
}

export interface NotificationPreferences {
  telegram_enabled: boolean;
  notify_payments: boolean;
  notify_billing: boolean;
  notify_maintenance: boolean;
  notify_lease: boolean;
  notify_finance_summary: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  telegram_enabled: true,
  notify_payments: true,
  notify_billing: true,
  notify_maintenance: true,
  notify_lease: true,
  notify_finance_summary: true,
};

export interface TelegramLinkResponse {
  deep_link: string | null;
  expires_at: string;
  expires_in_seconds: number;
  bot_username: string | null;
  bot_configured: boolean;
}

export interface TelegramTestResponse {
  ok: boolean;
  status: 'sent';
  message_id?: number | null;
  mocked?: boolean;
}

function extractFunctionError(error: unknown, data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && 'error' in data) {
    const msg = (data as { error?: unknown }).error;
    if (typeof msg === 'string' && msg.trim().length > 0) return msg;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export async function getMyTelegramConnection(): Promise<TelegramConnection | null> {
  const { data, error } = await supabase
    .from('user_telegram_connections')
    .select(
      'id, user_id, telegram_chat_id, telegram_username, telegram_first_name, is_active, is_blocked, linked_at',
    )
    .maybeSingle();
  if (error) throw error;
  return (data as TelegramConnection | null) ?? null;
}

export async function getMyNotificationPreferences(): Promise<NotificationPreferences> {
  const { data, error } = await supabase
    .from('user_notification_preferences')
    .select(
      'telegram_enabled, notify_payments, notify_billing, notify_maintenance, notify_lease, notify_finance_summary',
    )
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  return {
    telegram_enabled: Boolean(data.telegram_enabled),
    notify_payments: Boolean(data.notify_payments),
    notify_billing: Boolean(data.notify_billing),
    notify_maintenance: Boolean(data.notify_maintenance),
    notify_lease: Boolean(data.notify_lease),
    notify_finance_summary: Boolean(data.notify_finance_summary),
  };
}

export async function saveMyNotificationPreferences(
  userId: string,
  prefs: NotificationPreferences,
): Promise<NotificationPreferences> {
  const { data, error } = await supabase
    .from('user_notification_preferences')
    .upsert(
      {
        user_id: userId,
        ...prefs,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )
    .select(
      'telegram_enabled, notify_payments, notify_billing, notify_maintenance, notify_lease, notify_finance_summary',
    )
    .single();
  if (error) throw error;
  return data as NotificationPreferences;
}

export async function createTelegramLink(): Promise<TelegramLinkResponse> {
  const { data, error } = await supabase.functions.invoke('telegram-link', {
    method: 'POST',
    body: {},
  });
  if (error || !data || (typeof data === 'object' && 'error' in data)) {
    throw new Error(
      extractFunctionError(error, data, 'Gagal membuat tautan penghubung Telegram.'),
    );
  }
  return data as TelegramLinkResponse;
}

export async function unlinkTelegram(): Promise<void> {
  const { data, error } = await supabase.functions.invoke('telegram-unlink', {
    method: 'POST',
    body: {},
  });
  if (error || (data && typeof data === 'object' && 'error' in data)) {
    throw new Error(
      extractFunctionError(error, data, 'Gagal memutuskan koneksi Telegram.'),
    );
  }
}

export async function sendTelegramTestNotification(): Promise<TelegramTestResponse> {
  const { data, error } = await supabase.functions.invoke('telegram-test', {
    method: 'POST',
    body: {},
  });
  if (error || !data || (typeof data === 'object' && 'error' in data)) {
    throw new Error(
      extractFunctionError(error, data, 'Gagal mengirim notifikasi percobaan Telegram.'),
    );
  }
  return data as TelegramTestResponse;
}
