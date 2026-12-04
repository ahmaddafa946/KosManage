import { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, Copy, CreditCard, RefreshCw } from 'lucide-react';
import {
  createTenantPayment,
  getMyBills,
  getMyPaymentTransactions,
  syncTenantPaymentStatus,
  type TenantPaymentTransaction,
} from '@/services/payments';
import { formatRupiah, formatDate } from '@/lib/utils';
import type { Payment } from '@/types/database';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PaymentStatusBadge } from '@/components/StatusBadge';
import { Skeleton } from '@/components/ui/skeleton';

type OnlineMethod = 'qris' | 'bank_transfer';
type BankCode = 'bca' | 'bni' | 'bri' | 'permata' | 'mandiri';

const BANKS: { value: BankCode; label: string }[] = [
  { value: 'bca', label: 'BCA' },
  { value: 'bni', label: 'BNI' },
  { value: 'bri', label: 'BRI' },
  { value: 'permata', label: 'Permata' },
  { value: 'mandiri', label: 'Mandiri' },
];

const ACTIVE_TRANSACTION_STATUSES = new Set(['created', 'pending', 'waiting_confirmation']);

function activeTransactionFor(
  bill: Payment,
  transactions: TenantPaymentTransaction[],
): TenantPaymentTransaction | undefined {
  return transactions.find(
    (transaction) =>
      transaction.payment_id === bill.id &&
      ACTIVE_TRANSACTION_STATUSES.has(transaction.status),
  );
}

function expirationLabel(value: string | null): string {
  if (!value) return 'Tidak tersedia';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Tidak tersedia'
    : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function TenantPaymentsPage() {
  const [bills, setBills] = useState<Payment[]>([]);
  const [transactions, setTransactions] = useState<TenantPaymentTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [method, setMethod] = useState<Record<string, OnlineMethod>>({});
  const [bank, setBank] = useState<Record<string, BankCode>>({});
  const [busyBillId, setBusyBillId] = useState<string | null>(null);
  const [checkingOrderId, setCheckingOrderId] = useState<string | null>(null);

  async function load(showLoader = true) {
    if (showLoader) setLoading(true);
    try {
      const [nextBills, nextTransactions] = await Promise.all([
        getMyBills(),
        getMyPaymentTransactions(),
      ]);
      setBills(nextBills);
      setTransactions(nextTransactions);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Gagal memuat tagihan.');
    } finally {
      if (showLoader) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const unpaid = bills.filter((bill) => bill.status !== 'paid');
  const history = bills.filter((bill) => bill.status === 'paid');

  async function handleCreatePayment(bill: Payment) {
    const selectedMethod = method[bill.id] ?? 'qris';
    const selectedBank = bank[bill.id] ?? 'bca';
    setBusyBillId(bill.id);
    setNotice(null);
    setError(null);

    try {
      await createTenantPayment({
        invoiceId: bill.id,
        paymentMethod: selectedMethod,
        ...(selectedMethod === 'bank_transfer' ? { bank: selectedBank } : {}),
      });
      setNotice('Transaksi pembayaran berhasil dibuat. Ikuti instruksi pembayaran di bawah tagihan.');
      await load(false);
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : 'Pembayaran gagal dibuat.');
    } finally {
      setBusyBillId(null);
    }
  }

  async function handleCheckStatus(transaction: TenantPaymentTransaction) {
    setCheckingOrderId(transaction.order_id);
    setNotice(null);
    setError(null);
    try {
      const result = await syncTenantPaymentStatus(transaction.order_id);
      setNotice(
        result.changed
          ? 'Status pembayaran berhasil diperbarui dari penyedia pembayaran.'
          : 'Status transaksi sudah diperiksa. Belum ada perubahan status.',
      );
      await load(false);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Gagal memeriksa status pembayaran.');
    } finally {
      setCheckingOrderId(null);
    }
  }

  async function handleCopy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Nomor pembayaran berhasil disalin.');
    } catch {
      setError('Tidak dapat menyalin otomatis. Silakan salin nomor secara manual.');
    }
  }

  if (loading) {
    return (
      <div className="space-y-3" aria-label="Memuat tagihan">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Pembayaran Saya</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Lihat tagihan sewa dan lakukan pembayaran melalui QRIS atau transfer bank.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {notice}
        </div>
      )}

      <section aria-label="Tagihan aktif" className="space-y-3">
        <h2 className="text-base font-medium">Tagihan Aktif ({unpaid.length})</h2>
        {unpaid.length === 0 && (
          <Card>
            <CardContent className="py-6 text-center text-sm text-muted-foreground">
              Tidak ada tagihan aktif. Semua tagihan sudah lunas.
            </CardContent>
          </Card>
        )}
        {unpaid.map((bill) => {
          const outstanding = Math.max(0, Number(bill.amount_due) - Number(bill.amount_paid));
          const activeTransaction = activeTransactionFor(bill, transactions);
          const selectedMethod = method[bill.id] ?? 'qris';
          const selectedBank = bank[bill.id] ?? 'bca';

          return (
            <Card key={bill.id}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>Periode {bill.billing_period} · Jatuh tempo {formatDate(bill.due_date)}</span>
                  <PaymentStatusBadge status={bill.status} />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total tagihan</span>
                  <span className="font-semibold">{formatRupiah(Number(bill.amount_due))}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Sudah dibayar</span>
                  <span>{formatRupiah(Number(bill.amount_paid))}</span>
                </div>
                <div className="flex justify-between border-t pt-3 text-sm">
                  <span className="font-medium">Sisa pembayaran</span>
                  <span className="font-bold">{formatRupiah(outstanding)}</span>
                </div>

                {activeTransaction ? (
                  <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">Instruksi pembayaran</p>
                      <span className="rounded-full bg-amber-500/10 px-2 py-1 text-xs text-amber-700 dark:text-amber-300">
                        Menunggu pembayaran
                      </span>
                    </div>
                    <p className="break-all text-xs text-muted-foreground">
                      ID transaksi: <span>{activeTransaction.order_id}</span>
                    </p>

                    {activeTransaction.payment_method === 'qris' && (
                      <div className="space-y-2">
                        {activeTransaction.qr_url ? (
                          <img
                            src={activeTransaction.qr_url}
                            alt="Kode QRIS pembayaran"
                            className="mx-auto max-h-64 rounded-lg border bg-white p-2"
                          />
                        ) : (
                          <p className="break-all rounded-md bg-background p-3 font-mono text-xs">
                            {activeTransaction.qr_string ?? 'Kode QR belum tersedia.'}
                          </p>
                        )}
                        {activeTransaction.qr_string && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={() => void handleCopy(activeTransaction.qr_string!)}
                          >
                            <Copy /> Salin kode pembayaran
                          </Button>
                        )}
                      </div>
                    )}

                    {activeTransaction.payment_method === 'bank_transfer' && (
                      <div className="space-y-2 text-sm">
                        <p>Bank: <strong>{(activeTransaction.bank ?? '-').toUpperCase()}</strong></p>
                        <div className="flex items-center justify-between gap-2 rounded-md bg-background p-3">
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">Nomor Virtual Account</p>
                            <p className="break-all font-mono font-semibold">{activeTransaction.va_number ?? 'Belum tersedia'}</p>
                          </div>
                          {activeTransaction.va_number && (
                            <Button
                              variant="outline"
                              size="icon"
                              aria-label="Salin nomor virtual account"
                              onClick={() => void handleCopy(activeTransaction.va_number!)}
                            >
                              <Copy />
                            </Button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Clock3 className="h-3.5 w-3.5" />
                      <span>Batas pembayaran: {expirationLabel(activeTransaction.expires_at)}</span>
                    </div>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => void handleCheckStatus(activeTransaction)}
                      disabled={checkingOrderId === activeTransaction.order_id}
                    >
                      <RefreshCw className={checkingOrderId === activeTransaction.order_id ? 'animate-spin' : ''} />
                      {checkingOrderId === activeTransaction.order_id ? 'Memeriksa...' : 'Periksa Status'}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Select
                      value={selectedMethod}
                      onValueChange={(value) => setMethod((current) => ({
                        ...current,
                        [bill.id]: value as OnlineMethod,
                      }))}
                    >
                      <SelectTrigger aria-label="Metode pembayaran">
                        <SelectValue placeholder="Pilih metode pembayaran" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="qris">QRIS</SelectItem>
                        <SelectItem value="bank_transfer">Transfer Bank</SelectItem>
                      </SelectContent>
                    </Select>
                    {selectedMethod === 'bank_transfer' && (
                      <Select
                        value={selectedBank}
                        onValueChange={(value) => setBank((current) => ({
                          ...current,
                          [bill.id]: value as BankCode,
                        }))}
                      >
                        <SelectTrigger aria-label="Pilih bank">
                          <SelectValue placeholder="Pilih bank" />
                        </SelectTrigger>
                        <SelectContent>
                          {BANKS.map((item) => (
                            <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <Button
                      className="w-full"
                      onClick={() => void handleCreatePayment(bill)}
                      disabled={busyBillId === bill.id || outstanding <= 0}
                    >
                      <CreditCard />
                      {busyBillId === bill.id ? 'Membuat transaksi...' : 'Buat Pembayaran'}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section aria-label="Riwayat pembayaran" className="space-y-3">
        <h2 className="text-base font-medium">Riwayat Pembayaran ({history.length})</h2>
        {history.length === 0 && (
          <Card>
            <CardContent className="py-6 text-center text-sm text-muted-foreground">
              Belum ada riwayat pembayaran lunas.
            </CardContent>
          </Card>
        )}
        {history.map((bill) => (
          <Card key={bill.id}>
            <CardContent className="space-y-2 py-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">Periode {bill.billing_period}</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> Lunas
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>{formatRupiah(Number(bill.amount_due))} · {bill.payment_method?.toUpperCase() ?? '-'}</span>
                <span>{bill.payment_date ? formatDate(bill.payment_date) : '-'}</span>
              </div>
              {bill.payment_reference && (
                <p className="break-all text-xs text-muted-foreground">Referensi: {bill.payment_reference}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  );
}
