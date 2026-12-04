export interface FinancialMetricRow {
  due: number;
  paid: number;
  outstanding: number;
}

export interface FinancialMetrics {
  totalDue: number;
  totalPaid: number;
  totalOutstanding: number;
  collectionRate: number;
  averageMonthlyReceived: number;
}

/** Aggregate cash collection and outstanding amounts across the selected periods. */
export function getFinancialMetrics(rows: FinancialMetricRow[]): FinancialMetrics {
  const totals = rows.reduce(
    (acc, row) => ({
      due: acc.due + Math.max(0, Number(row.due) || 0),
      paid: acc.paid + Math.max(0, Number(row.paid) || 0),
      outstanding: acc.outstanding + Math.max(0, Number(row.outstanding) || 0),
    }),
    { due: 0, paid: 0, outstanding: 0 },
  );

  return {
    totalDue: totals.due,
    totalPaid: totals.paid,
    totalOutstanding: totals.outstanding,
    collectionRate: totals.due > 0
      ? Math.round((totals.paid / totals.due) * 1000) / 10
      : 0,
    averageMonthlyReceived: rows.length > 0 ? totals.paid / rows.length : 0,
  };
}

export function getBarPercentage(value: number, maximum: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(maximum) || maximum <= 0) return 0;
  return Math.min(100, Math.max(0, (value / maximum) * 100));
}
