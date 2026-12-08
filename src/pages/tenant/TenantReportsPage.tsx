import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Sparkles, Wrench } from 'lucide-react';
import { getMyTenantOccupancy } from '@/services/tenantDashboard';
import {
  createMaintenanceReport,
  getMyMaintenanceReports,
  uploadMaintenanceReportPhoto,
  suggestMaintenanceReport,
  type MaintenanceAiSuggestion,
} from '@/services/maintenance';
import { maintenanceCreateSchema } from '@/schemas/maintenance';
import { mapSupabaseError } from '@/lib/errors';
import type { MaintenanceCategory, MaintenancePriority, MaintenanceReport } from '@/types/database';
import { MaintenanceStatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';
import { sortRows, type SortDirection } from '@/lib/sorting';

const CATEGORIES: { value: MaintenanceCategory; label: string }[] = [
  { value: 'AC', label: 'AC' },
  { value: 'electrical', label: 'Listrik' },
  { value: 'plumbing', label: 'Plumbing' },
  { value: 'furniture', label: 'Furnitur' },
  { value: 'internet', label: 'Internet' },
  { value: 'other', label: 'Lainnya' },
];

type TenantReportSortKey = 'title' | 'category' | 'priority' | 'status' | 'created_at';

const PRIORITIES: { value: MaintenancePriority; label: string }[] = [
  { value: 'low', label: 'Rendah' },
  { value: 'medium', label: 'Sedang' },
  { value: 'high', label: 'Tinggi' },
];

export default function TenantReportsPage() {
  const [reports, setReports] = useState<MaintenanceReport[]>([]);
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomNumber, setRoomNumber] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'other' as MaintenanceCategory,
    priority: 'medium' as MaintenancePriority,
    file: null as File | null,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<MaintenanceAiSuggestion | null>(null);
  const [sortKey, setSortKey] = useState<TenantReportSortKey>('created_at');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [occupancy, ownReports] = await Promise.all([
        getMyTenantOccupancy(),
        getMyMaintenanceReports(),
      ]);
      setReports(ownReports);
      setPropertyId(occupancy?.tenant.property_id ?? null);
      setTenantId(occupancy?.tenant.id ?? null);
      setRoomId(occupancy?.room?.id ?? occupancy?.tenant.room_id ?? null);
      setRoomNumber(occupancy?.room?.room_number ?? null);
    } catch (err) {
      setError(mapSupabaseError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const sortedReports = useMemo(() => sortRows(
    reports,
    (report) => {
      switch (sortKey) {
        case 'title': return report.title;
        case 'category': return report.category;
        case 'priority': return report.priority;
        case 'status': return report.status;
        case 'created_at': return report.created_at;
      }
    },
    sortDirection,
    sortKey === 'created_at' ? 'date' : 'text',
  ), [reports, sortKey, sortDirection]);

  function handleSort(key: TenantReportSortKey) {
    if (sortKey === key) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDirection('asc'); }
  }

  function resetForm() {
    setForm({
      title: '',
      description: '',
      category: 'other',
      priority: 'medium',
      file: null,
    });
    setFormError(null);
    setAiError(null);
    setAiSuggestion(null);
  }

  async function handleAiAssist() {
    setAiBusy(true);
    setAiError(null);
    setAiSuggestion(null);
    try {
      const suggestion = await suggestMaintenanceReport({
        title: form.title,
        description: form.description,
        category: form.category,
        priority: form.priority,
      });
      setAiSuggestion(suggestion);
    } catch (err) {
      setAiError(mapSupabaseError(err));
    } finally {
      setAiBusy(false);
    }
  }

  function applyAiSuggestion() {
    if (!aiSuggestion) return;
    setForm((current) => ({
      ...current,
      title: aiSuggestion.suggested_title,
      description: aiSuggestion.improved_description,
      category: aiSuggestion.suggested_category,
      priority: aiSuggestion.suggested_priority,
    }));
    setAiSuggestion(null);
    setAiError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = maintenanceCreateSchema.safeParse({
      title: form.title,
      description: form.description,
      category: form.category,
      priority: form.priority,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Input tidak valid.');
      return;
    }
    if (!propertyId || !tenantId) {
      setFormError('Akun Anda belum terhubung ke data penghuni aktif. Hubungi pemilik kos.');
      return;
    }

    setBusy(true);
    setFormError(null);
    setMessage(null);
    try {
      const created = await createMaintenanceReport({
        propertyId,
        tenantId,
        roomId,
        roomNumber,
      }, parsed.data);

      let finalReport = created;
      if (form.file) {
        try {
          await uploadMaintenanceReportPhoto(created.id, form.file);
          finalReport = (await getMyMaintenanceReports()).find((report) => report.id === created.id) ?? created;
        } catch {
          setMessage('Laporan berhasil dibuat, tetapi foto gagal diunggah. Silakan coba lagi.');
          setReports((current) => [created, ...current.filter((report) => report.id !== created.id)]);
          setDialogOpen(false);
          resetForm();
          return;
        }
      }

      setReports((current) => [finalReport, ...current.filter((report) => report.id !== finalReport.id)]);
      setDialogOpen(false);
      resetForm();
      setMessage('Laporan berhasil diajukan.');
    } catch (err) {
      setFormError(mapSupabaseError(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-label="Memuat laporan saya">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold"><Wrench className="h-5 w-5" /> Laporan Saya</h1>
          <p className="mt-1 text-sm text-muted-foreground">Ajukan dan pantau laporan maintenance kamar Anda{roomNumber ? ' (' + roomNumber + ')' : ''}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={sortKey} onValueChange={(value) => handleSort(value as TenantReportSortKey)}>
            <SelectTrigger className="w-44" aria-label="Urutkan laporan"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="title">Judul</SelectItem>
              <SelectItem value="category">Kategori</SelectItem>
              <SelectItem value="priority">Prioritas</SelectItem>
              <SelectItem value="status">Status</SelectItem>
              <SelectItem value="created_at">Tanggal dibuat</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={() => setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc')} aria-label={sortDirection === 'asc' ? 'Urutkan menurun' : 'Urutkan menaik'}>
            {sortDirection === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
          </Button>
          <Button onClick={() => { resetForm(); setDialogOpen(true); }} disabled={!propertyId || !tenantId}><Plus className="h-4 w-4" /> Buat Laporan</Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="space-y-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          <p>{error}</p>
          <Button variant="outline" size="sm" onClick={() => void load()}>Coba lagi</Button>
        </div>
      )}
      {message && <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p>}

      <div className="space-y-3">
        {reports.length === 0 ? (
          <Card><CardContent className="py-10 text-center"><p className="font-medium">Belum ada laporan</p><p className="mt-1 text-sm text-muted-foreground">Buat laporan jika ada kerusakan atau kendala di kamar.</p></CardContent></Card>
        ) : sortedReports.map((report) => (
          <Card key={report.id}>
            <CardContent className="space-y-2 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><span className="font-medium">{report.title}</span><MaintenanceStatusBadge status={report.status} /></div>
                <span className="text-xs text-muted-foreground">{formatDate(report.created_at)}</span>
              </div>
              <p className="text-sm text-muted-foreground">{report.description}</p>
              <p className="text-xs text-muted-foreground">Kategori: {CATEGORIES.find((item) => item.value === report.category)?.label ?? report.category}</p>
              {report.image_url && <p className="text-xs text-muted-foreground">Foto terlampir.</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open && !busy) setDialogOpen(false); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Buat Laporan Maintenance</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1"><Label htmlFor="report-title">Judul</Label><Input id="report-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} disabled={busy} placeholder="Contoh: AC tidak dingin" /></div>
            <div className="space-y-1">
              <Label htmlFor="report-description">Deskripsi</Label>
              <textarea
                id="report-description"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                disabled={busy || aiBusy}
                placeholder="Jelaskan kendala yang terjadi..."
                className="min-h-28 w-full rounded-xl border border-white/70 bg-white/55 px-3 py-2 text-sm shadow-sm backdrop-blur-xl focus-visible:bg-white/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:focus-visible:bg-white/10"
              />
              <div className="space-y-2 rounded-xl border border-primary/15 bg-primary/5 p-3">
                <p className="text-xs leading-5 text-muted-foreground">
                  Asisten AI dapat merapikan teks dan memberi saran kategori/prioritas. Teks akan dikirim ke penyedia AI; jangan masukkan nama lengkap, nomor telepon, atau data pribadi.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    void handleAiAssist();
                  }}
                  disabled={busy || aiBusy || !form.title.trim() || !form.description.trim()}
                >
                  <Sparkles className="mr-2 h-4 w-4" />
                  {aiBusy ? 'Menganalisis...' : 'Bantu rapikan dengan AI'}
                </Button>
                {aiError && <p role="alert" className="text-xs text-destructive">{aiError}</p>}
                {aiSuggestion && (
                  <div className="space-y-2 rounded-lg bg-background p-3">
                    <p className="text-sm font-semibold">Saran AI - periksa sebelum digunakan</p>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Judul yang disarankan</p>
                      <p className="text-sm">{aiSuggestion.suggested_title}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Deskripsi yang disarankan</p>
                      <p className="text-sm">{aiSuggestion.improved_description}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">{aiSuggestion.reason}</p>
                    <p className="text-xs">
                      Kategori: <strong>{aiSuggestion.suggested_category}</strong> · Prioritas: <strong>{aiSuggestion.suggested_priority}</strong>
                    </p>
                    {aiSuggestion.safety_note && <p className="text-xs text-amber-700">{aiSuggestion.safety_note}</p>}
                    <Button type="button" size="sm" onClick={applyAiSuggestion} disabled={busy}>
                      Terapkan saran AI
                    </Button>
                  </div>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Kategori</Label>
                <Select value={form.category} onValueChange={(value) => setForm({ ...form, category: value as MaintenanceCategory })} disabled={busy}>
                  <SelectTrigger aria-label="Kategori laporan"><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Prioritas</Label>
                <Select value={form.priority} onValueChange={(value) => setForm({ ...form, priority: value as MaintenancePriority })} disabled={busy}>
                  <SelectTrigger aria-label="Prioritas laporan"><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORITIES.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="report-photo">Foto (opsional)</Label>
              <Input id="report-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setForm({ ...form, file: event.target.files?.[0] ?? null })} disabled={busy} />
              <p className="text-xs text-muted-foreground">Maksimal 5 MB. JPG, PNG, atau WebP.</p>
            </div>
            {formError && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={busy}>Batal</Button>
              <Button type="submit" disabled={busy}>{busy ? 'Mengirim...' : 'Ajukan Laporan'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
