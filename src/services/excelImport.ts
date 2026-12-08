import { supabase } from '@/lib/supabase';
import { mapSupabaseError } from '@/lib/errors';
import type {
  ExistingPropertyData,
  ImportCategory,
  ImportExecutionSummary,
  ImportFailureItem,
  NormalizedLeaseImport,
  NormalizedPaymentImport,
  NormalizedRoomImport,
  NormalizedTenantImport,
  ValidatedImportRow,
} from '@/lib/excelImport/types';

/**
 * Loads existing rooms, tenants, and payments for the authenticated Owner's property.
 * Relies strictly on Supabase Auth JWT + PostgreSQL RLS (never service_role).
 */
export async function fetchExistingPropertyData(
  propertyId: string,
): Promise<ExistingPropertyData> {
  if (!propertyId) {
    throw new Error('Properti aktif tidak ditemukan untuk akun Owner ini.');
  }

  const [roomsRes, tenantsRes, paymentsRes] = await Promise.all([
    supabase
      .from('rooms')
      .select('id, room_number, status, price')
      .eq('property_id', propertyId),
    supabase
      .from('tenants')
      .select('id, name, email, phone, identity_number, room_id, start_date, end_date, status')
      .eq('property_id', propertyId),
    supabase
      .from('payments')
      .select('id, tenant_id, billing_period, payment_reference')
      .eq('property_id', propertyId),
  ]);

  if (roomsRes.error) throw roomsRes.error;
  if (tenantsRes.error) throw tenantsRes.error;
  if (paymentsRes.error) throw paymentsRes.error;

  return {
    rooms: (roomsRes.data ?? []) as ExistingPropertyData['rooms'],
    tenants: (tenantsRes.data ?? []) as ExistingPropertyData['tenants'],
    payments: (paymentsRes.data ?? []) as ExistingPropertyData['payments'],
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  return code === '23505';
}

/**
 * Persists validated rows row-by-row through Supabase Client with RLS active.
 * - Pre-detected duplicates are skipped safely without overwriting existing records.
 * - Invalid rows are reported transparently.
 * - Partial failures are isolated per row so valid rows are preserved and failures reported clearly.
 */
export async function executeImport(
  propertyId: string,
  category: ImportCategory,
  validatedRows: ValidatedImportRow[],
): Promise<ImportExecutionSummary> {
  if (!propertyId) {
    throw new Error('Properti aktif tidak ditemukan. Pastikan Anda login sebagai Owner.');
  }

  let successCount = 0;
  let skippedDuplicateCount = 0;
  let failedCount = 0;
  const failures: ImportFailureItem[] = [];

  for (const row of validatedRows) {
    if (row.status === 'duplicate') {
      skippedDuplicateCount++;
      continue;
    }

    if (row.status === 'invalid' || !row.normalized) {
      failedCount++;
      failures.push({
        rowNumber: row.rowNumber,
        status: 'invalid',
        errors: row.errors.length > 0 ? row.errors : ['Data baris tidak valid.'],
      });
      continue;
    }

    try {
      let dbError: unknown = null;

      if (category === 'rooms') {
        const payload = row.normalized as NormalizedRoomImport;
        const { error } = await supabase.from('rooms').insert({
          property_id: propertyId,
          room_number: payload.room_number,
          floor: payload.floor,
          price: payload.price,
          status: payload.status,
          facilities: payload.facilities,
          notes: payload.notes,
        });
        dbError = error;
      } else if (category === 'tenants') {
        const payload = row.normalized as NormalizedTenantImport;
        // Explicitly never create Auth account or assign profile_id
        const { error } = await supabase.from('tenants').insert({
          property_id: propertyId,
          name: payload.name,
          phone: payload.phone,
          email: payload.email,
          identity_number: payload.identity_number,
          room_id: payload.room_id,
          start_date: payload.start_date,
          end_date: payload.end_date,
          rent_price: payload.rent_price,
          deposit: payload.deposit,
          status: payload.status,
          notes: payload.notes,
        });
        dbError = error;
      } else if (category === 'leases') {
        const payload = row.normalized as NormalizedLeaseImport;
        const { error } = await supabase
          .from('tenants')
          .update({
            room_id: payload.room_id,
            start_date: payload.start_date,
            end_date: payload.end_date,
            rent_price: payload.rent_price,
            deposit: payload.deposit,
            status: payload.status,
            notes: payload.notes,
          })
          .eq('id', payload.tenant_id)
          .eq('property_id', propertyId);
        dbError = error;
      } else if (category === 'payments') {
        const payload = row.normalized as NormalizedPaymentImport;
        // Historical manual payment record: DB trigger computes status, is_renewal=false, never creates Midtrans tx
        const { error } = await supabase.from('payments').insert({
          property_id: propertyId,
          tenant_id: payload.tenant_id,
          room_id: payload.room_id,
          billing_period: payload.billing_period,
          due_date: payload.due_date,
          amount_due: payload.amount_due,
          amount_paid: payload.amount_paid,
          payment_date: payload.payment_date,
          payment_method: payload.payment_method,
          payment_reference: payload.payment_reference,
          notes: payload.notes,
          is_renewal: false,
          metadata: payload.metadata,
        });
        dbError = error;
      }

      if (dbError) {
        if (isUniqueConstraintError(dbError)) {
          skippedDuplicateCount++;
        } else {
          failedCount++;
          failures.push({
            rowNumber: row.rowNumber,
            status: 'failed',
            errors: [mapSupabaseError(dbError)],
          });
        }
      } else {
        successCount++;
      }
    } catch (err) {
      failedCount++;
      failures.push({
        rowNumber: row.rowNumber,
        status: 'failed',
        errors: [mapSupabaseError(err)],
      });
    }
  }

  return {
    totalProcessed: validatedRows.length,
    successCount,
    failedCount,
    skippedDuplicateCount,
    failures,
  };
}
