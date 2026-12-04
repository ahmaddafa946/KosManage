import { describe, expect, it } from 'vitest';
import { getFinancialMetrics, getBarPercentage } from './financeMetrics';

describe('financial report metrics', () => {
  it('menghitung total dan tingkat penagihan lintas periode', () => {
    expect(getFinancialMetrics([
      { due: 1_000_000, paid: 750_000, outstanding: 250_000 },
      { due: 500_000, paid: 500_000, outstanding: 0 },
    ])).toEqual({
      totalDue: 1_500_000,
      totalPaid: 1_250_000,
      totalOutstanding: 250_000,
      collectionRate: 83.3,
      averageMonthlyReceived: 625_000,
    });
  });

  it('menghindari pembagian nol ketika belum ada tagihan', () => {
    expect(getFinancialMetrics([])).toEqual({
      totalDue: 0,
      totalPaid: 0,
      totalOutstanding: 0,
      collectionRate: 0,
      averageMonthlyReceived: 0,
    });
  });

  it('membatasi tinggi batang grafik pada rentang 0 sampai 100 persen', () => {
    expect(getBarPercentage(50, 100)).toBe(50);
    expect(getBarPercentage(150, 100)).toBe(100);
    expect(getBarPercentage(-10, 100)).toBe(0);
    expect(getBarPercentage(20, 0)).toBe(0);
  });
});
