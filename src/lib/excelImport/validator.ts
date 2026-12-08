import {
  normalizePhoneDigits,
  parseFlexibleDate,
  parseIndonesianNumber,
  sanitizeCellString,
} from './parser';
import {
  IMPORT_CATEGORY_CONFIGS,
  type ExistingPropertyData,
  type ExistingTenantRef,
  type ImportCategory,
  type ImportValidationResult,
  type NormalizedLeaseImport,
  type NormalizedPaymentImport,
  type NormalizedRoomImport,
  type NormalizedTenantImport,
  type ParsedSheetRow,
  type ValidatedImportRow,
} from './types';
import type { PaymentMethod, RoomStatus, TenantStatus } from '@/types/database';

const VALID_ROOM_STATUSES = new Set<RoomStatus>(['available', 'occupied', 'maintenance']);
const VALID_TENANT_STATUSES = new Set<TenantStatus>(['active', 'inactive']);
const VALID_PAYMENT_METHODS = new Set<PaymentMethod>(['cash', 'transfer', 'ewallet', 'qris']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{8,20}$/;
const PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function findTenantByIdentifier(
  tenants: ExistingTenantRef[],
  identifier: string,
): ExistingTenantRef | null {
  const clean = identifier.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  const normalizedPhone = normalizePhoneDigits(clean);

  return (
    tenants.find((t) => {
      if (t.email && t.email.trim().toLowerCase() === lower) return true;
      if (t.identity_number && t.identity_number.trim().toLowerCase() === lower) return true;
      if (t.phone && normalizedPhone.length >= 8 && normalizePhoneDigits(t.phone) === normalizedPhone) {
        return true;
      }
      return false;
    }) ?? null
  );
}

export function validateImportRows(
  category: ImportCategory,
  headers: string[],
  parsedRows: ParsedSheetRow[],
  existing: ExistingPropertyData,
): ImportValidationResult {
  const cfg = IMPORT_CATEGORY_CONFIGS[category];
  const headerSet = new Set(headers.map((h) => h.toLowerCase()));
  const missingRequiredColumns = cfg.requiredColumns.filter((col) => !headerSet.has(col));

  if (missingRequiredColumns.length > 0) {
    return {
      category,
      missingRequiredColumns,
      rows: [],
      totalCount: 0,
      validCount: 0,
      invalidCount: 0,
      duplicateCount: 0,
    };
  }

  let validated: ValidatedImportRow[];
  switch (category) {
    case 'rooms':
      validated = validateRooms(parsedRows, existing);
      break;
    case 'tenants':
      validated = validateTenants(parsedRows, existing);
      break;
    case 'leases':
      validated = validateLeases(parsedRows, existing);
      break;
    case 'payments':
      validated = validatePayments(parsedRows, existing);
      break;
  }

  let validCount = 0;
  let invalidCount = 0;
  let duplicateCount = 0;
  for (const row of validated) {
    if (row.status === 'valid') validCount++;
    else if (row.status === 'duplicate') duplicateCount++;
    else invalidCount++;
  }

  return {
    category,
    missingRequiredColumns: [],
    rows: validated,
    totalCount: validated.length,
    validCount,
    invalidCount,
    duplicateCount,
  };
}

function validateRooms(
  parsedRows: ParsedSheetRow[],
  existing: ExistingPropertyData,
): ValidatedImportRow[] {
  const existingRoomNumbers = new Set(
    existing.rooms.map((r) => r.room_number.trim().toLowerCase()),
  );
  const seenInFile = new Set<string>();

  return parsedRows.map((row) => {
    const errors: string[] = [];
    const roomNumber = sanitizeCellString(row.values.room_number, 20);
    const roomKey = roomNumber.toLowerCase();

    if (!roomNumber) {
      errors.push('Nomor kamar wajib diisi.');
    }

    const rawFloor = sanitizeCellString(row.values.floor, 20);
    let floor: number | null = null;
    if (rawFloor) {
      const parsedFloor = parseIndonesianNumber(row.values.floor);
      if (parsedFloor === null || !Number.isInteger(parsedFloor) || parsedFloor < 0) {
        errors.push('Lantai harus bilangan bulat tidak negatif.');
      } else {
        floor = parsedFloor;
      }
    }

    const price = parseIndonesianNumber(row.values.price);
    if (price === null || price < 0) {
      errors.push('Harga sewa wajib berupa angka tidak negatif.');
    }

    const rawStatus = sanitizeCellString(row.values.status, 30).toLowerCase();
    const status = (rawStatus || 'available') as RoomStatus;
    if (!VALID_ROOM_STATUSES.has(status)) {
      errors.push('Status kamar harus available, occupied, atau maintenance.');
    }

    const facilities = sanitizeCellString(row.values.facilities, 500) || null;
    const notes = sanitizeCellString(row.values.notes, 1000) || null;

    if (errors.length === 0 && (existingRoomNumbers.has(roomKey) || seenInFile.has(roomKey))) {
      return {
        rowNumber: row.rowNumber,
        raw: row.values,
        status: 'duplicate',
        errors: [
          existingRoomNumbers.has(roomKey)
            ? `Nomor kamar "${roomNumber}" sudah ada di database.`
            : `Nomor kamar "${roomNumber}" duplikat di dalam file.`,
        ],
        normalized: null,
      };
    }

    if (errors.length > 0) {
      return {
        rowNumber: row.rowNumber,
        raw: row.values,
        status: 'invalid',
        errors,
        normalized: null,
      };
    }

    seenInFile.add(roomKey);
    const normalized: NormalizedRoomImport = {
      room_number: roomNumber,
      floor,
      price: price!,
      status,
      facilities,
      notes,
    };

    return {
      rowNumber: row.rowNumber,
      raw: row.values,
      status: 'valid',
      errors: [],
      normalized,
    };
  });
}

function validateTenants(
  parsedRows: ParsedSheetRow[],
  existing: ExistingPropertyData,
): ValidatedImportRow[] {
  const existingEmails = new Set(
    existing.tenants.map((t) => t.email?.trim().toLowerCase()).filter(Boolean) as string[],
  );
  const existingPhones = new Set(
    existing.tenants
      .map((t) => (t.phone ? normalizePhoneDigits(t.phone) : ''))
      .filter((p) => p.length >= 8),
  );
  const existingIds = new Set(
    existing.tenants.map((t) => t.identity_number?.trim().toLowerCase()).filter(Boolean) as string[],
  );

  const seenEmails = new Set<string>();
  const seenPhones = new Set<string>();
  const seenIds = new Set<string>();
  const claimedRoomIds = new Set<string>();

  const roomMap = new Map(
    existing.rooms.map((r) => [r.room_number.trim().toLowerCase(), r]),
  );

  return parsedRows.map((row) => {
    const errors: string[] = [];
    const name = sanitizeCellString(row.values.name, 100);
    if (!name) errors.push('Nama penghuni wajib diisi.');

    const email = sanitizeCellString(row.values.email, 120).toLowerCase() || null;
    if (email && !EMAIL_REGEX.test(email)) {
      errors.push('Format email tidak valid.');
    }

    const phone = sanitizeCellString(row.values.phone, 20) || null;
    const phoneDigits = phone ? normalizePhoneDigits(phone) : '';
    if (phone && (!PHONE_REGEX.test(phone) || phoneDigits.length < 8)) {
      errors.push('Format nomor telepon tidak valid.');
    }

    const identityNumber = sanitizeCellString(row.values.identity_number, 30) || null;

    const rawStatus = sanitizeCellString(row.values.status, 20).toLowerCase();
    const status = (rawStatus || 'active') as TenantStatus;
    if (!VALID_TENANT_STATUSES.has(status)) {
      errors.push('Status penghuni harus active atau inactive.');
    }

    const startDate = parseFlexibleDate(row.values.start_date);
    if (!startDate) {
      errors.push('Tanggal mulai sewa (start_date) tidak valid.');
    }

    const rawEndDate = sanitizeCellString(row.values.end_date, 40);
    let endDate: string | null = null;
    if (rawEndDate) {
      endDate = parseFlexibleDate(row.values.end_date);
      if (!endDate) {
        errors.push('Tanggal selesai sewa (end_date) tidak valid.');
      } else if (startDate && endDate < startDate) {
        errors.push('Tanggal selesai tidak boleh sebelum tanggal mulai.');
      }
    }

    const rentPrice = parseIndonesianNumber(row.values.rent_price);
    if (rentPrice === null || rentPrice < 0) {
      errors.push('Harga sewa (rent_price) wajib berupa angka tidak negatif.');
    }

    const rawDeposit = sanitizeCellString(row.values.deposit, 40);
    let deposit: number | null = null;
    if (rawDeposit) {
      const parsedDeposit = parseIndonesianNumber(row.values.deposit);
      if (parsedDeposit === null || parsedDeposit < 0) {
        errors.push('Deposit harus berupa angka tidak negatif.');
      } else {
        deposit = parsedDeposit;
      }
    }

    const roomNumber = sanitizeCellString(row.values.room_number, 20);
    let roomId: string | null = null;
    if (roomNumber) {
      const room = roomMap.get(roomNumber.toLowerCase());
      if (!room) {
        errors.push(`Kamar "${roomNumber}" tidak ditemukan pada properti Anda.`);
      } else if (status === 'active' && (room.status !== 'available' || claimedRoomIds.has(room.id))) {
        errors.push(`Kamar "${roomNumber}" sedang tidak tersedia (${room.status === 'maintenance' ? 'maintenance' : 'sudah ditempati'}).`);
      } else {
        roomId = room.id;
      }
    } else if (status === 'active') {
      errors.push('Penghuni aktif wajib memiliki room_number yang tersedia.');
    }

    const notes = sanitizeCellString(row.values.notes, 1000) || null;

    // Duplicate detection ONLY by real identifiers (email, phone, identity_number) — NEVER by name alone
    const dupReasons: string[] = [];
    if (email && (existingEmails.has(email) || seenEmails.has(email))) {
      dupReasons.push(`Email "${email}" sudah terdaftar.`);
    }
    if (phoneDigits.length >= 8 && (existingPhones.has(phoneDigits) || seenPhones.has(phoneDigits))) {
      dupReasons.push(`Nomor telepon "${phone}" sudah terdaftar.`);
    }
    if (identityNumber && (existingIds.has(identityNumber.toLowerCase()) || seenIds.has(identityNumber.toLowerCase()))) {
      dupReasons.push(`Nomor identitas "${identityNumber}" sudah terdaftar.`);
    }

    if (errors.length === 0 && dupReasons.length > 0) {
      return {
        rowNumber: row.rowNumber,
        raw: row.values,
        status: 'duplicate',
        errors: dupReasons,
        normalized: null,
      };
    }

    if (errors.length > 0) {
      return {
        rowNumber: row.rowNumber,
        raw: row.values,
        status: 'invalid',
        errors,
        normalized: null,
      };
    }

    if (email) seenEmails.add(email);
    if (phoneDigits.length >= 8) seenPhones.add(phoneDigits);
    if (identityNumber) seenIds.add(identityNumber.toLowerCase());
    if (status === 'active' && roomId) claimedRoomIds.add(roomId);

    const normalized: NormalizedTenantImport = {
      name,
      phone,
      email,
      identity_number: identityNumber,
      room_id: roomId,
      start_date: startDate!,
      end_date: endDate,
      rent_price: rentPrice!,
      deposit,
      status,
      notes,
    };

    return {
      rowNumber: row.rowNumber,
      raw: row.values,
      status: 'valid',
      errors: [],
      normalized,
    };
  });
}

function validateLeases(
  parsedRows: ParsedSheetRow[],
  existing: ExistingPropertyData,
): ValidatedImportRow[] {
  const roomMap = new Map(
    existing.rooms.map((r) => [r.room_number.trim().toLowerCase(), r]),
  );
  const existingLeaseKeys = new Set(
    existing.tenants
      .filter((t) => Boolean(t.room_id))
      .map((t) => `${t.id}|${t.room_id}|${t.start_date}`),
  );
  const seenLeaseKeys = new Set<string>();
  const claimedRoomIds = new Set<string>();

  return parsedRows.map((row) => {
    const errors: string[] = [];
    const identifier = sanitizeCellString(row.values.tenant_identifier, 120);
    const tenant = findTenantByIdentifier(existing.tenants, identifier);
    if (!identifier) {
      errors.push('Identitas penghuni (tenant_identifier) wajib diisi.');
    } else if (!tenant) {
      errors.push(`Penghuni "${identifier}" tidak ditemukan. Impor data penghuni terlebih dahulu.`);
    }

    const rawStatus = sanitizeCellString(row.values.status, 20).toLowerCase();
    const status = (rawStatus || 'active') as TenantStatus;
    if (!VALID_TENANT_STATUSES.has(status)) {
      errors.push('Status sewa harus active atau inactive.');
    }

    const roomNumber = sanitizeCellString(row.values.room_number, 20);
    const room = roomNumber ? roomMap.get(roomNumber.toLowerCase()) ?? null : null;
    if (!roomNumber) {
      errors.push('Nomor kamar (room_number) wajib diisi.');
    } else if (!room) {
      errors.push(`Kamar "${roomNumber}" tidak ditemukan pada properti Anda.`);
    } else if (status === 'active') {
      const occupiedByOther =
        room.status === 'occupied' && (!tenant || tenant.room_id !== room.id);
      if (room.status === 'maintenance' || occupiedByOther || claimedRoomIds.has(room.id)) {
        errors.push(`Kamar "${roomNumber}" tidak tersedia untuk disewa aktif.`);
      }
    }

    const startDate = parseFlexibleDate(row.values.start_date);
    if (!startDate) errors.push('Tanggal mulai sewa (start_date) tidak valid.');

    const rawEndDate = sanitizeCellString(row.values.end_date, 40);
    let endDate: string | null = null;
    if (rawEndDate) {
      endDate = parseFlexibleDate(row.values.end_date);
      if (!endDate) {
        errors.push('Tanggal selesai sewa (end_date) tidak valid.');
      } else if (startDate && endDate < startDate) {
        errors.push('Tanggal selesai sewa tidak boleh sebelum tanggal mulai.');
      }
    }

    const rentPrice = parseIndonesianNumber(row.values.rent_price);
    if (rentPrice === null || rentPrice < 0) {
      errors.push('Nominal sewa (rent_price) wajib berupa angka tidak negatif.');
    }

    const rawDeposit = sanitizeCellString(row.values.deposit, 40);
    let deposit: number | null = null;
    if (rawDeposit) {
      const parsedDeposit = parseIndonesianNumber(row.values.deposit);
      if (parsedDeposit === null || parsedDeposit < 0) {
        errors.push('Deposit harus berupa angka tidak negatif.');
      } else {
        deposit = parsedDeposit;
      }
    }

    const notes = sanitizeCellString(row.values.notes, 1000) || null;

    if (errors.length === 0 && tenant && room && startDate) {
      const leaseKey = `${tenant.id}|${room.id}|${startDate}`;
      if (existingLeaseKeys.has(leaseKey) || seenLeaseKeys.has(leaseKey)) {
        return {
          rowNumber: row.rowNumber,
          raw: row.values,
          status: 'duplicate',
          errors: ['Data sewa dengan penghuni, kamar, dan tanggal mulai tersebut sudah ada.'],
          normalized: null,
        };
      }
      seenLeaseKeys.add(leaseKey);
      if (status === 'active') claimedRoomIds.add(room.id);

      const normalized: NormalizedLeaseImport = {
        tenant_id: tenant.id,
        room_id: room.id,
        start_date: startDate,
        end_date: endDate,
        rent_price: rentPrice!,
        deposit,
        status,
        notes,
      };
      return {
        rowNumber: row.rowNumber,
        raw: row.values,
        status: 'valid',
        errors: [],
        normalized,
      };
    }

    return {
      rowNumber: row.rowNumber,
      raw: row.values,
      status: 'invalid',
      errors,
      normalized: null,
    };
  });
}

function validatePayments(
  parsedRows: ParsedSheetRow[],
  existing: ExistingPropertyData,
): ValidatedImportRow[] {
  const existingPeriodKeys = new Set(
    existing.payments.map((p) => `${p.tenant_id}|${p.billing_period}`),
  );
  const existingRefs = new Set(
    existing.payments
      .map((p) => p.payment_reference?.trim().toLowerCase())
      .filter(Boolean) as string[],
  );
  const seenPeriodKeys = new Set<string>();
  const seenRefs = new Set<string>();
  const importedAt = new Date().toISOString();

  return parsedRows.map((row) => {
    const errors: string[] = [];
    const identifier = sanitizeCellString(row.values.tenant_identifier, 120);
    const tenant = findTenantByIdentifier(existing.tenants, identifier);
    if (!identifier) {
      errors.push('Identitas penghuni (tenant_identifier) wajib diisi.');
    } else if (!tenant) {
      errors.push(`Penghuni "${identifier}" tidak ditemukan pada properti Anda.`);
    }

    const billingPeriod = sanitizeCellString(row.values.billing_period, 10);
    if (!PERIOD_REGEX.test(billingPeriod)) {
      errors.push('Periode tagihan (billing_period) wajib format YYYY-MM (contoh: 2026-11).');
    }

    const dueDate = parseFlexibleDate(row.values.due_date);
    if (!dueDate) {
      errors.push('Tanggal jatuh tempo (due_date) tidak valid.');
    }

    const amountDue = parseIndonesianNumber(row.values.amount_due);
    if (amountDue === null || amountDue < 0) {
      errors.push('Nominal tagihan (amount_due) wajib berupa angka tidak negatif.');
    }

    const rawAmountPaid = sanitizeCellString(row.values.amount_paid, 40);
    let amountPaid = 0;
    if (rawAmountPaid) {
      const parsedPaid = parseIndonesianNumber(row.values.amount_paid);
      if (parsedPaid === null || parsedPaid < 0) {
        errors.push('Nominal dibayar (amount_paid) harus berupa angka tidak negatif.');
      } else {
        amountPaid = parsedPaid;
      }
    }

    const rawPaymentDate = sanitizeCellString(row.values.payment_date, 40);
    let paymentDate: string | null = null;
    if (rawPaymentDate) {
      paymentDate = parseFlexibleDate(row.values.payment_date);
      if (!paymentDate) {
        errors.push('Tanggal pembayaran (payment_date) tidak valid.');
      }
    }

    const rawMethod = sanitizeCellString(row.values.payment_method, 20).toLowerCase();
    let paymentMethod: PaymentMethod | null = null;
    if (rawMethod) {
      if (!VALID_PAYMENT_METHODS.has(rawMethod as PaymentMethod)) {
        errors.push('Metode pembayaran harus cash, transfer, ewallet, atau qris.');
      } else {
        paymentMethod = rawMethod as PaymentMethod;
      }
    }

    const paymentReference = sanitizeCellString(row.values.payment_reference, 120) || null;
    const notes = sanitizeCellString(row.values.notes, 1000) || null;

    if (errors.length === 0 && tenant) {
      const periodKey = `${tenant.id}|${billingPeriod}`;
      const refKey = paymentReference?.toLowerCase() ?? null;
      const dupReasons: string[] = [];
      if (existingPeriodKeys.has(periodKey) || seenPeriodKeys.has(periodKey)) {
        dupReasons.push(`Pembayaran penghuni untuk periode ${billingPeriod} sudah ada.`);
      }
      if (refKey && (existingRefs.has(refKey) || seenRefs.has(refKey))) {
        dupReasons.push(`Referensi pembayaran "${paymentReference}" sudah terdaftar.`);
      }

      if (dupReasons.length > 0) {
        return {
          rowNumber: row.rowNumber,
          raw: row.values,
          status: 'duplicate',
          errors: dupReasons,
          normalized: null,
        };
      }

      seenPeriodKeys.add(periodKey);
      if (refKey) seenRefs.add(refKey);

      const normalized: NormalizedPaymentImport = {
        tenant_id: tenant.id,
        room_id: tenant.room_id,
        billing_period: billingPeriod,
        due_date: dueDate!,
        amount_due: amountDue!,
        amount_paid: amountPaid,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        payment_reference: paymentReference,
        notes: notes ? `[Import Historis] ${notes}` : '[Import Historis]',
        is_renewal: false,
        metadata: {
          source: 'excel_historical_import',
          imported_at: importedAt,
        },
      };

      return {
        rowNumber: row.rowNumber,
        raw: row.values,
        status: 'valid',
        errors: [],
        normalized,
      };
    }

    return {
      rowNumber: row.rowNumber,
      raw: row.values,
      status: 'invalid',
      errors,
      normalized: null,
    };
  });
}
