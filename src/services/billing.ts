import { supabase } from '@/lib/supabase';

export interface GeneratePropertyBillsResult {
  eligible_count: number;
  created_count: number;
  skipped_count: number;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Ask the database to generate the monthly invoices for the current owner property.
 * The database derives each invoice amount from the active tenant's rent_price,
 * checks ownership, and makes the operation idempotent by tenant + billing period.
 */
export async function generatePropertyBills(
  propertyId: string,
  billingPeriod: string,
  dueDate: string,
): Promise<GeneratePropertyBillsResult> {
  const { data, error } = await supabase.rpc('generate_property_bills', {
    p_property_id: propertyId,
    p_billing_period: billingPeriod,
    p_due_date: dueDate,
  });

  if (error) throw error;

  const result = Array.isArray(data) ? data[0] : data;
  if (
    !result ||
    typeof result !== 'object' ||
    !isCount((result as Record<string, unknown>).eligible_count) ||
    !isCount((result as Record<string, unknown>).created_count) ||
    !isCount((result as Record<string, unknown>).skipped_count)
  ) {
    throw new Error('Respons pembuatan tagihan tidak valid.');
  }

  return {
    eligible_count: (result as GeneratePropertyBillsResult).eligible_count,
    created_count: (result as GeneratePropertyBillsResult).created_count,
    skipped_count: (result as GeneratePropertyBillsResult).skipped_count,
  };
}
