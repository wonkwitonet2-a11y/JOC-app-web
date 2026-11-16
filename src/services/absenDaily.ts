/**
 * Absen & frekuensi absen.
 *  - Mulai ABSEN_DAILY_FROM: dicatat HARIAN (seperti penjualan). Total bulan = penjumlahan semua hari.
 *    Hari tanpa catatan dihitung 0.
 *  - Bulan sebelumnya (data lama): tetap akumulatif/pembaruan, angka terbaru yang dipakai.
 * Ganti ABSEN_DAILY_FROM jika bulan mulai pemakaian harian berbeda.
 */
export const ABSEN_DAILY_FROM = '2026-11';

export const isAbsenDaily = (periodKey: string): boolean => periodKey >= ABSEN_DAILY_FROM;

/** Gabungkan satu catatan ke total berjalan. v undefined = tidak ada catatan, total tidak berubah. */
export const foldAbsen = (acc: number, v: number | null | undefined, daily: boolean): number => {
  if (v === undefined || v === null) return acc;
  const n = Number(v) || 0;
  return daily ? acc + n : n;
};
