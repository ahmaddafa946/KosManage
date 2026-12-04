import { supabase } from '@/lib/supabase';
import type { Payment, PaymentMethod, PaymentStatus } from '@/types/database';
import type { PaymentInput } from '@/schemas/payment';

export interface PaymentFilters {
  billingPeriod?: string;
  status?: PaymentStatus | 'all';
  method?: PaymentMethod | 'all';
  tenantId?: string;
}

export interface TenantPaymentTransaction {
  id: string;
  payment_id: string;
  tenant_id: string;
  order_id: string;
  payment_method: 'qris' | 'bank_transfer' | 'cash';
  payment_provider: string;
  gross_amount: number;
  status: string;
  qr_string: string | null;
  qr_url: string | null;
  va_number: string | null;
  bank: string | null;
  gateway_reference: string | null;
  expires_at: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface CreateTenantPaymentInput {
  invoiceId: string;
  paymentMethod: 'qris' | 'bank_transfer';
  bank?: 'bca' | 'bni' | 'bri' | 'permata' | 'mandiri';
}

export interface CreateTenantPaymentResult {
  transaction_id: string;
  order_id: string;
  payment_method: 'qris' | 'bank_transfer';
  gross_amount: number;
  status: string;
  qr_string: string | null;
  qr_url: string | null;
  va_number: string | null;
  bank: string | null;
  expires_at: string | null;
}

export async function getPayments(propertyId: string, f: PaymentFilters = {}): Promise<Payment[]> {
  let q = supabase
    .from('payments')
    .select('*, tenant:tenants!payments_tenant_id_fkey(id,name), room:rooms!payments_room_id_fkey(id,room_number)')
    .eq('property_id', propertyId);
  if (f.billingPeriod) q = q.eq('billing_period', f.billingPeriod);
  if (f.status && f.status !== 'all') q = q.eq('status', f.status);
  if (f.method && f.method !== 'all') q = q.eq('payment_method', f.method);
  if (f.tenantId) q = q.eq('tenant_id', f.tenantId);
  q = q.order('due_date', { ascending: false });
  const { data, error } = await q;
  if (error) throw error;
  return data as unknown as Payment[];
}

export async function getPayment(id: string) {
  const { data, error } = await supabase
    .from('payments')
    .select('*, tenant:tenants!payments_tenant_id_fkey(*), room:rooms!payments_room_id_fkey(*)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createPayment(propertyId: string, input: PaymentInput): Promise<Payment> {
  const payload = {
    property_id: propertyId,
    tenant_id: input.tenant_id,
    billing_period: input.billing_period,
    due_date: input.due_date,
    amount_due: input.amount_due,
    amount_paid: input.amount_paid ?? 0,
    payment_date: input.payment_date || null,
    payment_method: input.payment_method ?? null,
    notes: input.notes ?? null,
  };
  const { data, error } = await supabase.from('payments').insert(payload).select().single();
  if (error) throw error;
  return data as Payment;
}

export async function updatePayment(id: string, patch: Partial<PaymentInput>): Promise<Payment> {
  const normalized = { ...patch } as Record<string, unknown>;
  if (normalized.payment_date === '') normalized.payment_date = null;
  const { data, error } = await supabase.from('payments').update(normalized).eq('id', id).select().single();
  if (error) throw error;
  return data as Payment;
}

export async function deletePayment(id: string): Promise<void> {
  const { error } = await supabase.from('payments').delete().eq('id', id);
  if (error) throw error;
}

/** Tenant can only read invoices allowed by the database's tenant-scoped RLS policy. */
export async function getMyBills(): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('*, room:rooms!payments_room_id_fkey(id,room_number)')
    .order('due_date', { ascending: false });
  if (error) throw error;
  return data as unknown as Payment[];
}

/** Tenant can only read payment attempts allowed by payment_transactions RLS. */
export async function getMyPaymentTransactions(): Promise<TenantPaymentTransaction[]> {
  const { data, error } = await supabase
    .from('payment_transactions')
    .select('id,payment_id,tenant_id,order_id,payment_method,payment_provider,gross_amount,status,qr_string,qr_url,va_number,bank,gateway_reference,expires_at,paid_at,created_at')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as TenantPaymentTransaction[];
}

/**
 * Create a payment intent through the server-side gateway.
 * Never send a price or amount: the Edge Function reads the authoritative invoice.
 */
export async function createTenantPayment(
  input: CreateTenantPaymentInput,
): Promise<CreateTenantPaymentResult> {
  const body: Record<string, string> = {
    invoice_id: input.invoiceId,
    payment_method: input.paymentMethod,
  };
  if (input.paymentMethod === 'bank_transfer') {
    if (!input.bank) throw new Error('Pilih bank untuk pembayaran transfer.');
    body.bank = input.bank;
  }

  const { data, error } = await supabase.functions.invoke('create-payment', { body });
  if (error) throw new Error(await extractFunctionError(error));
  if (!data || typeof data !== 'object') {
    throw new Error('Respons payment gateway tidak valid.');
  }

  const payload = data as Record<string, unknown>;
  if (
    typeof payload.transaction_id !== 'string' ||
    typeof payload.order_id !== 'string' ||
    typeof payload.status !== 'string' ||
    typeof payload.gross_amount !== 'number'
  ) {
    throw new Error('Detail transaksi dari payment gateway tidak lengkap.');
  }

  return {
    transaction_id: payload.transaction_id,
    order_id: payload.order_id,
    payment_method: input.paymentMethod,
    gross_amount: payload.gross_amount,
    status: payload.status,
    qr_string: typeof payload.qr_string === 'string' ? payload.qr_string : null,
    qr_url: typeof payload.qr_url === 'string' ? payload.qr_url : null,
    va_number: typeof payload.va_number === 'string' ? payload.va_number : null,
    bank: typeof payload.bank === 'string' ? payload.bank : null,
    expires_at: typeof payload.expires_at === 'string' ? payload.expires_at : null,
  };
}

/** Refresh an order with the gateway; only server-verified state changes can settle an invoice. */
export async function syncTenantPaymentStatus(orderId: string): Promise<{ mapped_status: string; changed: boolean }> {
  const { data, error } = await supabase.functions.invoke('payment-status', {
    body: { order_id: orderId },
  });
  if (error) throw new Error(await extractFunctionError(error));
  if (!data || typeof data !== 'object' || typeof (data as Record<string, unknown>).mapped_status !== 'string') {
    throw new Error('Respons status pembayaran tidak valid.');
  }
  const payload = data as Record<string, unknown>;
  return {
    mapped_status: payload.mapped_status as string,
    changed: payload.changed === true,
  };
}

async function extractFunctionError(error: { message: string; context?: unknown }): Promise<string> {
  const ctx = error.context as { clone?: () => { json?: () => Promise<unknown> }; json?: () => Promise<unknown> } | undefined;
  if (ctx) {
    try {
      const reader = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
      if (typeof reader.json === 'function') {
        const body = (await reader.json()) as { code?: string; error?: string } | null;
        const combined = [body?.code, body?.error].filter(Boolean).join(' ');
        if (combined) return mapTenantPaymentError(combined);
      }
    } catch {
      // Fall back to error.message
    }
  }
  return mapTenantPaymentError(error.message);
}

function mapTenantPaymentError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('active_transaction_exists')) {
    return 'Masih ada transaksi aktif untuk tagihan ini. Periksa status transaksi sebelumnya.';
  }
  if (normalized.includes('not configured') || normalized.includes('gateway_config_error')) {
    return 'Pembayaran online belum dikonfigurasi di server. Hubungi pemilik kos.';
  }
  if (normalized.includes('forbidden') || normalized.includes('access denied')) {
    return 'Tagihan ini bukan milik akun Anda.';
  }
  if (normalized.includes('already paid')) return 'Tagihan ini sudah lunas.';
  if (normalized.includes('invoice not found')) return 'Tagihan tidak ditemukan.';
  return message || 'Pembayaran gagal diproses. Coba lagi.';
}
