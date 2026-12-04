import { useState, type FormEvent } from 'react';
import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { generatePropertyBills, type GeneratePropertyBillsResult } from '@/services/billing';
import { mapSupabaseError } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

interface MonthlyBillingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  propertyId: string;
  onGenerated: () => void | Promise<void>;
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function isValidDueDate(period: string, dueDate: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return false;
  }
  if (!dueDate.startsWith(`${period}-`)) return false;
  const [y, m, d] = dueDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export default function MonthlyBillingDialog({
  open,
  onOpenChange,
  propertyId,
  onGenerated,
}: MonthlyBillingDialogProps) {
  const [period, setPeriod] = useState(currentMonth);
  const [dueDate, setDueDate] = useState(`${currentMonth()}-05`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratePropertyBillsResult | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && busy) return;
    if (!nextOpen) {
      setError(null);
      setResult(null);
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidDueDate(period, dueDate)) {
      setError('Tanggal jatuh tempo harus berada di dalam bulan tagihan yang dipilih.');
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const generated = await generatePropertyBills(propertyId, period, dueDate);
      setResult(generated);
      await onGenerated();
    } catch (generationError) {
      setError(mapSupabaseError(generationError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5" /> Buat Tagihan Bulanan
          </DialogTitle>
        </DialogHeader>

        {result ? (
          <div className="space-y-3">
            <div role="status" className="flex items-start gap-2 rounded-lg bg-emerald-500/10 p-3 text-sm">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">Proses pembuatan tagihan selesai.</p>
                <p>{result.created_count} tagihan baru berhasil dibuat untuk periode {period}.</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-lg bg-muted p-3">
                <p className="text-lg font-bold">{result.eligible_count}</p>
                <p className="text-xs text-muted-foreground">Penghuni layak</p>
              </div>
              <div className="rounded-lg bg-muted p-3">
                <p className="text-lg font-bold">{result.created_count}</p>
                <p className="text-xs text-muted-foreground">Dibuat</p>
              </div>
              <div className="rounded-lg bg-muted p-3">
                <p className="text-lg font-bold">{result.skipped_count}</p>
                <p className="text-xs text-muted-foreground">Dilewati</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Tagihan yang sudah ada tidak dibuat ulang. Pembuatan tagihan tidak otomatis memperpanjang masa sewa.
            </p>
            <DialogFooter>
              <Button onClick={() => handleOpenChange(false)}>Selesai</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Sistem akan membuat tagihan untuk penghuni aktif yang masa sewanya mencakup periode pilihan.
              Nominal diambil dari harga sewa pada data penghuni.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="monthly-billing-period">Periode tagihan</Label>
              <Input
                id="monthly-billing-period"
                aria-label="Periode tagihan"
                type="month"
                value={period}
                onChange={(event) => {
                  const nextPeriod = event.target.value;
                  setPeriod(nextPeriod);
                  setDueDate(`${nextPeriod}-05`);
                  setError(null);
                }}
                disabled={busy}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="monthly-billing-due-date">Tanggal jatuh tempo</Label>
              <Input
                id="monthly-billing-due-date"
                aria-label="Tanggal jatuh tempo"
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                disabled={busy}
                required
              />
              <p className="text-xs text-muted-foreground">Pilih tanggal di bulan yang sama dengan periode tagihan.</p>
            </div>

            {error && (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={busy}>
                Batal
              </Button>
              <Button type="submit" disabled={busy || !period || !dueDate}>
                {busy ? 'Membuat tagihan...' : 'Buat Tagihan'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
