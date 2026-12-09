import type { PaymentMethod, RoomStatus, TenantStatus } from '@/types/database';

export type ImportCategory = 'rooms' | 'tenants' | 'leases' | 'payments';

export type RowValidationStatus = 'valid' | 'invalid' | 'duplicate';

export interface ParsedSheetRow {
  rowNumber: number;
  values: Record<string, unknown>;
}

export interface ParsedImportFile {
  fileName: string;
  fileSize: number;
  headers: string[];
  rows: ParsedSheetRow[];
}

export interface ExistingRoomRef {
  id: string;
  room_number: string;
  status: RoomStatus;
  price: number;
}

export interface ExistingTenantRef {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  identity_number: string | null;
  room_id: string | null;
  start_date: string;
  end_date: string | null;
  status: TenantStatus;
}

export interface ExistingPaymentRef {
  id: string;
  tenant_id: string;
  billing_period: string;
  payment_reference: string | null;
}

export interface ExistingPropertyData {
  rooms: ExistingRoomRef[];
  tenants: ExistingTenantRef[];
  payments: ExistingPaymentRef[];
}

export interface NormalizedRoomImport {
  room_number: string;
  floor: number | null;
  price: number;
  status: RoomStatus;
  facilities: string | null;
  notes: string | null;
}

export interface NormalizedTenantImport {
  name: string;
  phone: string | null;
  email: string | null;
  identity_number: string | null;
  room_id: string | null;
  start_date: string;
  end_date: string | null;
  rent_price: number;
  deposit: number | null;
  status: TenantStatus;
  notes: string | null;
}

export interface NormalizedLeaseImport {
  tenant_id: string;
  room_id: string;
  start_date: string;
  end_date: string | null;
  rent_price: number;
  deposit: number | null;
  status: TenantStatus;
  notes: string | null;
}

export interface NormalizedPaymentImport {
  tenant_id: string;
  room_id: string | null;
  billing_period: string;
  due_date: string;
  amount_due: number;
  amount_paid: number;
  payment_date: string | null;
  payment_method: PaymentMethod | null;
  payment_reference: string | null;
  notes: string | null;
  is_renewal: false;
  metadata: {
    source: 'excel_historical_import';
    imported_at: string;
  };
}

export type NormalizedImportPayload =
  | NormalizedRoomImport
  | NormalizedTenantImport
  | NormalizedLeaseImport
  | NormalizedPaymentImport;

export interface ValidatedImportRow {
  rowNumber: number;
  raw: Record<string, unknown>;
  status: RowValidationStatus;
  errors: string[];
  normalized: NormalizedImportPayload | null;
}

export interface ImportValidationResult {
  category: ImportCategory;
  missingRequiredColumns: string[];
  rows: ValidatedImportRow[];
  totalCount: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
}

export interface ImportFailureItem {
  rowNumber: number;
  status: 'invalid' | 'failed';
  errors: string[];
}

export interface ImportExecutionSummary {
  totalProcessed: number;
  successCount: number;
  failedCount: number;
  skippedDuplicateCount: number;
  failures: ImportFailureItem[];
}

export interface ImportCategoryConfig {
  id: ImportCategory;
  label: string;
  shortLabel: string;
  description: string;
  templateFileName: string;
  requiredColumns: string[];
  columns: string[];
  sampleRows: Array<Array<string | number>>;
  notes: string;
}

export const IMPORT_CATEGORY_CONFIGS: Record<ImportCategory, ImportCategoryConfig> = {
  rooms: {
    id: 'rooms',
    label: 'Import Kamar',
    shortLabel: 'Kamar',
    description: 'Tambahkan daftar kamar, lantai, harga sewa bulanan, status, dan fasilitas ke properti Anda.',
    templateFileName: 'template_import_kamar_kosmanage.xlsx',
    requiredColumns: ['room_number', 'price'],
    columns: ['room_number', 'floor', 'price', 'status', 'facilities', 'notes'],
    sampleRows: [
      ['A-01', 1, 1500000, 'available', 'AC, WiFi, Kamar Mandi Dalam', 'Dekat tangga'],
      ['A-02', 1, 1350000, 'available', 'Kipas Angin, WiFi', ''],
      ['B-01', 2, 1750000, 'maintenance', 'AC, WiFi, Balkon', 'Perbaikan kran'],
    ],
    notes: 'Status yang diizinkan: available, occupied, atau maintenance. Nomor kamar tidak boleh duplikat dalam properti yang sama.',
  },
  tenants: {
    id: 'tenants',
    label: 'Import Penghuni',
    shortLabel: 'Penghuni',
    description: 'Impor data penghuni baru tanpa membuat akun login Auth secara otomatis.',
    templateFileName: 'template_import_penghuni_kosmanage.xlsx',
    requiredColumns: ['name', 'start_date', 'rent_price'],
    columns: [
      'name',
      'phone',
      'email',
      'identity_number',
      'room_number',
      'start_date',
      'end_date',
      'rent_price',
      'deposit',
      'status',
      'notes',
    ],
    sampleRows: [
      ['Ahmad Fauzi', '081234567890', 'ahmad@contoh.com', '3201010101010001', 'A-01', '2026-12-01', '2027-06-01', 1500000, 500000, 'active', 'Mahasiswa'],
      ['Siti Rahma', '089876543210', 'siti@contoh.com', '3201010202020002', '', '2026-01-01', '2026-06-30', 1350000, 0, 'inactive', 'Riwayat penghuni lama'],
    ],
    notes: 'Penghuni dengan status active wajib mengisi room_number yang tersedia (available). Penghuni tanpa kamar gunakan status inactive.',
  },
  leases: {
    id: 'leases',
    label: 'Import Data Sewa',
    shortLabel: 'Data Sewa',
    description: 'Tautkan penghuni yang sudah terdaftar dengan kamar, periode sewa, dan nominal sewa.',
    templateFileName: 'template_import_sewa_kosmanage.xlsx',
    requiredColumns: ['tenant_identifier', 'room_number', 'start_date', 'rent_price'],
    columns: [
      'tenant_identifier',
      'room_number',
      'start_date',
      'end_date',
      'rent_price',
      'deposit',
      'status',
      'notes',
    ],
    sampleRows: [
      ['siti@contoh.com', 'A-02', '2026-12-01', '2027-06-01', 1350000, 300000, 'active', 'Kontrak 6 bulan'],
    ],
    notes: 'tenant_identifier diisi email, nomor telepon, atau nomor identitas (KTP) penghuni yang sudah terdaftar di properti Anda.',
  },
  payments: {
    id: 'payments',
    label: 'Import Riwayat Pembayaran',
    shortLabel: 'Pembayaran',
    description: 'Impor riwayat pembayaran historis manual tanpa membuat transaksi Midtrans baru.',
    templateFileName: 'template_import_pembayaran_kosmanage.xlsx',
    requiredColumns: ['tenant_identifier', 'billing_period', 'due_date', 'amount_due'],
    columns: [
      'tenant_identifier',
      'billing_period',
      'due_date',
      'amount_due',
      'amount_paid',
      'payment_date',
      'payment_method',
      'payment_reference',
      'notes',
    ],
    sampleRows: [
      ['ahmad@contoh.com', '2026-10', '2026-10-05', 1500000, 1500000, '2026-10-03', 'transfer', 'HIST-202610-A01', 'Pembayaran historis sebelum migrasi'],
      ['ahmad@contoh.com', '2026-11', '2026-11-05', 1500000, 1500000, '2026-11-04', 'cash', 'HIST-202611-A01', 'Tunai'],
    ],
    notes: 'Status pembayaran dihitung otomatis oleh database dari amount_due, amount_paid, dan due_date. Ditandai sebagai data historis (is_renewal=false, tanpa transaksi Midtrans).',
  },
};
