/**
 * Absen berbasis kode area YL.
 *  - Center   : angka area saja, 1-2 digit (mis. 2, 11).
 *  - Dropping : 3 digit berawalan 2, area = dua digit di belakang (201 = area 1, 211 = area 11).
 *  - Pemisah  : koma dan/atau spasi ("2,3", "2, 3", "2 3" sama saja). Angka ganda di hari yang sama diabaikan.
 *
 * Hitungan:
 *  - Hari      : absen = frek = jumlah area berbeda yang hadir hari itu.
 *  - Bulan     : absen = jumlah area BERBEDA sepanjang bulan (YL yang sama tidak dijumlah dua kali),
 *                frek  = jumlah seluruh kehadiran harian (area sama di hari berbeda tetap dijumlah).
 */
export interface ParsedAreas {
  center: number[];     // area center (unik, urut naik)
  dropping: number[];   // area dropping (unik, urut naik)
  invalid: string[];    // token yang ditolak
}

export const parseAreaCodes = (text: string | null | undefined): ParsedAreas => {
  const center = new Set<number>();
  const dropping = new Set<number>();
  const invalid: string[] = [];
  const tokens = String(text ?? '').split(/[\s,;]+/).filter(Boolean);
  for (const tk of tokens) {
    if (!/^\d+$/.test(tk)) { invalid.push(tk); continue; }
    const n = Number(tk);
    if (tk.length <= 2) {
      if (n >= 1) center.add(n); else invalid.push(tk);
    } else if (tk.length === 3 && tk[0] === '2') {
      const area = n - 200;
      if (area >= 1) dropping.add(area); else invalid.push(tk);
    } else {
      invalid.push(tk);
    }
  }
  const asc = (s: Set<number>) => [...s].sort((a, b) => a - b);
  return { center: asc(center), dropping: asc(dropping), invalid };
};

/** Jumlah absen pada satu hari (center + dropping). */
export const dayAbsenCount = (p: { center: number[]; dropping: number[] }): number =>
  p.center.length + p.dropping.length;

/** Teks ringkas hasil bacaan untuk ditampilkan di bawah kolom input. */
export const describeAreas = (p: ParsedAreas): string => {
  const parts: string[] = [];
  if (p.center.length) parts.push(`Center: ${p.center.join(', ')} (${p.center.length} absen)`);
  if (p.dropping.length) parts.push(`Dropping: ${p.dropping.map(a => 200 + a).join(', ')} (${p.dropping.length} absen)`);
  if (!parts.length) parts.push('Tidak ada absen');
  if (p.invalid.length) parts.push(`Tidak dikenali: ${p.invalid.join(', ')}`);
  return parts.join(' • ');
};

export interface AreaDay { center?: number[]; dropping?: number[]; }

/** Rekap bulan dari catatan harian. Hari tanpa catatan = tidak ada absen. */
export const monthAbsenFromDays = (days: AreaDay[]): { absen: number; frek: number } => {
  const c = new Set<number>();
  const d = new Set<number>();
  let frek = 0;
  for (const day of days) {
    const cs = day.center ?? [];
    const ds = day.dropping ?? [];
    cs.forEach(a => c.add(a));
    ds.forEach(a => d.add(a));
    frek += new Set(cs).size + new Set(ds).size;
  }
  return { absen: c.size + d.size, frek };
};

/**
 * Penghitung absen bulanan.
 *  - Mode harian: area yang sama tidak dijumlah dua kali (jumlah area berbeda). Hari lama yang hanya punya
 *    angka absen (tanpa kode area) tetap dijumlahkan apa adanya.
 *  - Mode lama (bulan sebelumnya): angka terbaru yang berlaku (pembaruan), sama seperti sebelumnya.
 */
export class AbsenAcc {
  private c = new Set<number>();
  private d = new Set<number>();
  private extra: number;
  private legacy: number;
  private daily: boolean;
  constructor(daily: boolean, initial = 0) {
    this.daily = daily;
    this.extra = daily ? initial : 0;
    this.legacy = daily ? 0 : initial;
  }
  add(rec: { absen?: number | null; areaC?: number[]; areaD?: number[] } | null | undefined): void {
    if (!rec) return;
    if (!this.daily) {
      if (rec.absen !== undefined && rec.absen !== null) this.legacy = Number(rec.absen) || 0;
      return;
    }
    if (Array.isArray(rec.areaC) || Array.isArray(rec.areaD)) {
      (rec.areaC ?? []).forEach(a => this.c.add(a));
      (rec.areaD ?? []).forEach(a => this.d.add(a));
    } else if (rec.absen !== undefined && rec.absen !== null) {
      this.extra += Number(rec.absen) || 0;
    }
  }
  get value(): number {
    return this.daily ? this.c.size + this.d.size + this.extra : this.legacy;
  }
}
