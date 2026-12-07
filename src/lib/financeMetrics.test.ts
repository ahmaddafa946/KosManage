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

  it('menghitung tagihan sebagian, belum bayar, terlambat, dan periode kosong secara akurat', () => {
    expect(getFinancialMetrics([
      { due: 1_500_000, paid: 1_500_000, outstanding: 0 }, // lunas
      { due: 1_500_000, paid: 500_000, outstanding: 1_000_000 }, // sebagian
      { due: 1_200_000, paid: 0, outstanding: 1_200_000 }, // belum bayar / terlambat
      { due: 0, paid: 0, outstanding: 0 }, // periode tanpa transaksi
    ])).toEqual({
      totalDue: 4_200_000,
      totalPaid: 2_000_000,
      totalOutstanding: 2_200_000,
      collectionRate: 47.6,
      averageMonthlyReceived: 500_000,
    });
  });
});
