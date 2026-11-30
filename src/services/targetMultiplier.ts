/**
 * Pengali target harian per TKU.
 *  - Minggu = 0.
 *  - Pengali = jumlah hari "dilewati" tepat sebelum hari itu + 1. Hari dilewati = Minggu atau hari tanpa transaksi.
 *  - TKU biasa : hari transaksi = ada penjualan (YL + TKU).
 *  - TKU dropping (DP), mode harian: hari transaksi = hari KUNJUNGAN, yaitu ada absen atau ada penjualan YL.
 *    Penjualan TKU saja di hari bukan kunjungan tidak dianggap kunjungan: hari itu pengalinya 0 (penjualannya
 *    tetap masuk total) dan hari kunjungan berikutnya tetap dikali sesuai hari yang dilewati (mis. x2).
 */
import type { DailySalesRecord } from '../types';
import { ylSold } from './salesSplit';

export const isDroppingName = (nama: string | undefined | null): boolean => /^DP\b/i.test(String(nama ?? '').trim());

/** Apakah rec adalah hari kunjungan dropping (ada absen atau ada penjualan YL). */
export const isDropVisit = (rec: DailySalesRecord | null | undefined): boolean =>
  !!rec && ((Number(rec.absen) || 0) > 0 || ylSold(rec) > 0);

/** Hari tanpa kunjungan tetapi ada penjualan (penjualan TKU saja). */
export const isTkuOnlyDay = (rec: DailySalesRecord | null | undefined): boolean =>
  !!rec && !isDropVisit(rec) && (Number(rec.sold) || 0) > 0;

export const multiplierByVisit = (
  d: number,
  weekday: (day: number) => number,
  isVisit: (day: number) => boolean,
  tkuOnly: (day: number) => boolean = () => false
): number => {
  if (weekday(d) === 0) return 0;
  if (tkuOnly(d)) return 0;
  let skipped = 0;
  for (let step = 1; step <= 7; step++) {
    const pd = d - step;
    const sun = weekday(pd) === 0;
    if (pd >= 1) {
      if (sun || !isVisit(pd)) skipped++;
      else break;
    } else {
      if (sun) skipped++;
      else break; // hari kerja di bulan sebelumnya
    }
  }
  return skipped + 1;
};
