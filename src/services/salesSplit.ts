import type { DailySalesRecord } from '../types';

/**
 * Catatan harian menyimpan TOTAL penjualan (YL + TKU) di `v` dan `sold`, supaya dashboard, tren, s/YL dan
 * persen BB otomatis memakai total. Bagian TKU saja disimpan terpisah di `vTku` / `sTku`.
 * Bagian YL = total - TKU. Data lama (tanpa vTku) berarti seluruhnya penjualan YL.
 */
type V4 = [number, number, number, number];
const ZERO: V4 = [0, 0, 0, 0];

export const tkuPart = (rec?: Pick<DailySalesRecord, 'vTku'> | null): V4 => {
  const t = rec?.vTku;
  return Array.isArray(t) && t.length === 4 ? [Number(t[0]) || 0, Number(t[1]) || 0, Number(t[2]) || 0, Number(t[3]) || 0] : [...ZERO] as V4;
};

/** Penjualan YL per varian (total dikurangi bagian TKU saja). */
export const ylV = (rec?: Pick<DailySalesRecord, 'v' | 'vTku'> | null): V4 => {
  const v = rec?.v;
  const t = tkuPart(rec);
  if (!Array.isArray(v)) return [...ZERO] as V4;
  return [0, 1, 2, 3].map(i => Math.max(0, (Number(v[i]) || 0) - t[i])) as V4;
};

export const sum4 = (a: ArrayLike<number>): number => (Number(a[0]) || 0) + (Number(a[1]) || 0) + (Number(a[2]) || 0) + (Number(a[3]) || 0);

/** Total per varian dari bagian YL + bagian TKU. */
export const combineV = (yl: ArrayLike<number>, tku: ArrayLike<number>): V4 =>
  [0, 1, 2, 3].map(i => (Number(yl[i]) || 0) + (Number(tku[i]) || 0)) as V4;

/** Penjualan YL (total) pada satu hari. */
export const ylSold = (rec?: Pick<DailySalesRecord, 'v' | 'vTku' | 'sold'> | null): number => sum4(ylV(rec));
