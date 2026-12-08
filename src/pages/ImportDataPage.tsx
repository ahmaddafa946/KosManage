import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Trash2,
  Upload,
} from 'lucide-react';
import { useProperty } from '@/hooks/useProperty';
import { mapSupabaseError } from '@/lib/errors';
import {
  downloadErrorReportCsv,
  downloadTemplateFile,
  MAX_IMPORT_ROWS,
  parseImportFile,
} from '@/lib/excelImport/parser';
import { validateImportRows } from '@/lib/excelImport/validator';
import {
  IMPORT_CATEGORY_CONFIGS,
  type ExistingPropertyData,
  type ImportCategory,
  type ImportExecutionSummary,
  type ImportValidationResult,
  type ParsedImportFile,
} from '@/lib/excelImport/types';
import { executeImport, fetchExistingPropertyData } from '@/services/excelImport';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const CATEGORY_ORDER: ImportCategory[] = ['rooms', 'tenants', 'leases', 'payments'];

const CATEGORY_DESTINATION: Record<ImportCategory, { to: string; label: string }> = {
  rooms: { to: '/rooms', label: 'Lihat Halaman Kamar' },
  tenants: { to: '/tenants', label: 'Lihat Halaman Penghuni' },
  leases: { to: '/tenants', label: 'Lihat Data Penghuni & Sewa' },
  payments: { to: '/payments', label: 'Lihat Halaman Pembayaran' },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImportDataPage() {
  const { property, loading: propLoading } = useProperty();
  const [category, setCategory] = useState<ImportCategory>('rooms');
  const [existingData, setExistingData] = useState<ExistingPropertyData | null>(null);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [parsedFile, setParsedFile] = useState<ParsedImportFile | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [validation, setValidation] = useState<ImportValidationResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ImportExecutionSummary | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeConfig = IMPORT_CATEGORY_CONFIGS[category];

  async function refreshExistingData(propertyId: string) {
    setLoadingExisting(true);
    setLoadError(null);
    try {
      const data = await fetchExistingPropertyData(propertyId);
      setExistingData(data);
    } catch (err) {
      setLoadError(mapSupabaseError(err));
    } finally {
      setLoadingExisting(false);
    }
  }

  useEffect(() => {
    if (!propLoading && property) {
      void refreshExistingData(property.id);
    }
  }, [propLoading, property?.id]);

  function resetFileState() {
    setParsedFile(null);
    setParseError(null);
    setValidation(null);
    setSummary(null);
    setConfirmOpen(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleSelectCategory(next: ImportCategory) {
    setCategory(next);
    resetFileState();
  }

  async function processSelectedFile(file: File | null) {
    if (!file) return;
    setParseError(null);
    setSummary(null);
    setValidation(null);

    try {
      const parsed = await parseImportFile(file);
      setParsedFile(parsed);
      const baseData: ExistingPropertyData = existingData ?? {
        rooms: [],
        tenants: [],
        payments: [],
      };
      const result = validateImportRows(category, parsed.headers, parsed.rows, baseData);
      setValidation(result);
    } catch (err) {
      setParsedFile(null);
      setValidation(null);
      setParseError(err instanceof Error ? err.message : 'Gagal membaca file.');
    }
  }

  function handleFileInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    void processSelectedFile(file);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    void processSelectedFile(file);
  }

  async function handleConfirmImport() {
    if (!property || !validation) return;
    setImporting(true);
    try {
      const result = await executeImport(property.id, category, validation.rows);
      setSummary(result);
      setConfirmOpen(false);
      // Refresh existing records so subsequent imports see up-to-date data without full page reload
      await refreshExistingData(property.id);
    } catch (err) {
      setParseError(mapSupabaseError(err));
      setConfirmOpen(false);
    } finally {
      setImporting(false);
    }
  }

  if (propLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!property) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Properti belum tersedia. Tambahkan data kos pada menu Pengaturan terlebih dahulu.
        </CardContent>
      </Card>
    );
  }

  const previewColumns = activeConfig.columns.slice(0, 6);

  return (
    <div className="space-y-5">
      {/* A. Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Import Data</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pindahkan data kamar, penghuni, data sewa, dan riwayat pembayaran dari file Excel (.xlsx) atau CSV secara cepat dan tervalidasi.
          </p>
        </div>
        <Badge variant="secondary" className="w-fit gap-1.5 py-1">
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
          Tersimpan ke database KosManage ({property.name})
        </Badge>
      </div>

      {loadError && (
        <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {loadError}
        </div>
      )}

      {/* B. Pilihan jenis data */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="tablist" aria-label="Pilih kategori import">
        {CATEGORY_ORDER.map((catId) => {
          const cfg = IMPORT_CATEGORY_CONFIGS[catId];
          const active = category === catId;
          return (
            <button
              key={catId}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSelectCategory(catId)}
              className={`rounded-xl border p-4 text-left transition-all ${
                active
                  ? 'border-primary bg-primary/10 shadow-sm ring-1 ring-primary/30'
                  : 'border-white/50 bg-white/40 hover:bg-white/60 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{cfg.label}</span>
                <FileSpreadsheet className={`h-4 w-4 ${active ? 'text-primary' : 'text-muted-foreground'}`} aria-hidden="true" />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2">{cfg.description}</p>
            </button>
          );
        })}
      </div>

      {/* C. Template & Area Upload */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">{activeConfig.label}</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">{activeConfig.notes}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => downloadTemplateFile(category)}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Unduh Template (.xlsx)
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-primary bg-primary/10'
                : 'border-border/70 bg-white/30 dark:bg-white/5'
            }`}
          >
            <input
              ref={fileInputRef}
              id="excel-import-file"
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              onChange={handleFileInputChange}
              aria-label="Pilih file Excel atau CSV"
            />
            <Upload className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium">
              Seret & lepas file Excel (.xlsx) atau CSV di sini
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Maksimal ukuran 5 MB dan {MAX_IMPORT_ROWS} baris per import. File diproses secara lokal di browser.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingExisting || importing}
                onClick={() => fileInputRef.current?.click()}
              >
                {parsedFile ? 'Ganti File' : 'Pilih File'}
              </Button>
              {parsedFile && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={importing}
                  onClick={resetFileState}
                >
                  <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                  Hapus File
                </Button>
              )}
            </div>
          </div>

          {parsedFile && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/50 bg-white/40 px-3.5 py-2.5 text-sm dark:border-white/10 dark:bg-white/5">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate font-medium">{parsedFile.fileName}</span>
                <span className="text-xs text-muted-foreground">
                  ({formatFileSize(parsedFile.fileSize)} · {parsedFile.rows.length} baris)
                </span>
              </div>
              <span className="text-xs text-muted-foreground">
                Kolom wajib: {activeConfig.requiredColumns.join(', ')}
              </span>
            </div>
          )}

          {parseError && (
            <div role="alert" className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{parseError}</span>
            </div>
          )}

          {validation && validation.missingRequiredColumns.length > 0 && (
            <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              Kolom wajib tidak ditemukan pada file:{' '}
              <strong>{validation.missingRequiredColumns.join(', ')}</strong>. Unduh template resmi agar nama kolom sesuai.
            </div>
          )}
        </CardContent>
      </Card>

      {/* D. Preview Data */}
      {validation && validation.missingRequiredColumns.length === 0 && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Preview & Validasi Data</CardTitle>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge variant="secondary">Total: {validation.totalCount}</Badge>
                <Badge variant="success">Valid: {validation.validCount}</Badge>
                <Badge variant="outline">Duplikat: {validation.duplicateCount}</Badge>
                <Badge variant={validation.invalidCount > 0 ? 'destructive' : 'secondary'}>
                  Bermasalah: {validation.invalidCount}
                </Badge>
              </div>
            </div>
            <Button
              type="button"
              disabled={validation.validCount === 0 || importing}
              onClick={() => setConfirmOpen(true)}
            >
              Konfirmasi & Import ({validation.validCount} baris valid)
            </Button>
          </CardHeader>

          <CardContent className="p-0">
            <div className="max-h-96 w-full overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">Baris</TableHead>
                    <TableHead className="w-28">Status</TableHead>
                    {previewColumns.map((col) => (
                      <TableHead key={col}>{col}</TableHead>
                    ))}
                    <TableHead>Keterangan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {validation.rows.map((row) => (
                    <TableRow key={row.rowNumber}>
                      <TableCell className="font-mono text-xs">{row.rowNumber}</TableCell>
                      <TableCell>
                        {row.status === 'valid' && <Badge variant="success">Valid</Badge>}
                        {row.status === 'duplicate' && <Badge variant="outline">Duplikat</Badge>}
                        {row.status === 'invalid' && <Badge variant="destructive">Bermasalah</Badge>}
                      </TableCell>
                      {previewColumns.map((col) => (
                        <TableCell key={col} className="max-w-44 truncate text-xs">
                          {String(row.raw[col] ?? '-')}
                        </TableCell>
                      ))}
                      <TableCell className="text-xs text-muted-foreground">
                        {row.errors.length > 0 ? (
                          <span className={row.status === 'invalid' ? 'text-destructive' : ''}>
                            {row.errors.join(' ')}
                          </span>
                        ) : (
                          'Siap diimpor'
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* E. Hasil Import */}
      {summary && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              {summary.failedCount === 0 ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              )}
              <CardTitle className="text-base">
                {summary.failedCount === 0
                  ? 'Import Selesai'
                  : 'Import Selesai Sebagian (Terdapat Baris Gagal)'}
              </CardTitle>
            </div>
            <div className="flex flex-wrap gap-2">
              {summary.failures.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadErrorReportCsv(category, summary.failures)}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Unduh Laporan Kesalahan (.csv)
                </Button>
              )}
              <Button asChild size="sm" variant="outline">
                <Link to={CATEGORY_DESTINATION[category].to}>
                  {CATEGORY_DESTINATION[category].label}
                </Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-emerald-500/10 p-3">
                <p className="text-xs text-muted-foreground">Berhasil Disimpan</p>
                <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                  {summary.successCount}
                </p>
              </div>
              <div className="rounded-lg bg-slate-500/10 p-3">
                <p className="text-xs text-muted-foreground">Dilewati (Duplikat)</p>
                <p className="text-2xl font-bold">{summary.skippedDuplicateCount}</p>
              </div>
              <div className="rounded-lg bg-destructive/10 p-3">
                <p className="text-xs text-muted-foreground">Gagal / Tidak Valid</p>
                <p className="text-2xl font-bold text-destructive">{summary.failedCount}</p>
              </div>
            </div>

            {summary.failures.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Daftar Kesalahan
                </p>
                <ul className="max-h-48 space-y-1 overflow-auto rounded-lg border p-3 text-xs">
                  {summary.failures.map((item) => (
                    <li key={`${item.rowNumber}-${item.status}`} className="text-destructive">
                      <strong>Baris {item.rowNumber}:</strong> {item.errors.join(' ')}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Dialog Konfirmasi */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Konfirmasi {activeConfig.label}</DialogTitle>
          </DialogHeader>
          {validation && (
            <div className="space-y-3 text-sm">
              <p>
                Data valid akan disimpan ke database KosManage untuk properti{' '}
                <strong>{property.name}</strong>. Baris duplikat dan bermasalah akan dilewati tanpa menimpa data lama.
              </p>
              <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 text-xs">
                <div>Total data: <strong>{validation.totalCount}</strong></div>
                <div>Data valid: <strong className="text-emerald-600">{validation.validCount}</strong></div>
                <div>Data duplikat (dilewati): <strong>{validation.duplicateCount}</strong></div>
                <div>Data bermasalah (dilewati): <strong className="text-destructive">{validation.invalidCount}</strong></div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={importing} onClick={() => setConfirmOpen(false)}>
              Batal
            </Button>
            <Button type="button" disabled={importing} onClick={() => void handleConfirmImport()}>
              {importing ? 'Menyimpan...' : 'Ya, Mulai Import'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
