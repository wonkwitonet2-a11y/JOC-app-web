export type VariantCode = 'YO' | 'OM' | 'OS' | 'YT';

export interface VariantInfo {
  code: VariantCode;
  name: string;
  color: string;
  badgeBg: string;
  badgeText: string;
}

export const VARIANTS: VariantInfo[] = [
  { code: 'YO', name: 'Yakult Original', color: '#c8102e', badgeBg: 'bg-red-50 dark:bg-red-950/40', badgeText: 'text-red-700 dark:text-red-400' },
  { code: 'OM', name: 'Original Mangga', color: '#f59e0b', badgeBg: 'bg-amber-50 dark:bg-amber-950/40', badgeText: 'text-amber-700 dark:text-amber-400' },
  { code: 'OS', name: 'Original Stroberi', color: '#ec4899', badgeBg: 'bg-pink-50 dark:bg-pink-950/40', badgeText: 'text-pink-700 dark:text-pink-400' },
  { code: 'YT', name: 'Yakult Light', color: '#0ea5e9', badgeBg: 'bg-sky-50 dark:bg-sky-950/40', badgeText: 'text-sky-700 dark:text-sky-400' },
];

export interface TkuItem {
  id: number;
  nama: string;
  rayon: 1 | 2;
  targetHarian: number; // botol per hari
  penjualanAkm: [number, number, number, number]; // [YO, OM, OS, YT]
  aktif: boolean;
  pic?: string;
  alamat?: string;
  hp?: string;
  jumlahArea?: number;
  jumlahYl?: number;
  coverageArea?: number;
  jumlahYlLy?: number;
  diffYl?: number;
  absenYl?: number;
  frekuensiAbsen?: number;
  akmJwp?: number;
  sYl?: number;
  l250?: number;
  l300?: number;
  bbAkm?: [number, number, number, number]; // [YO, OM, OS, YT]
}

export interface DailySalesRecord {
  v: [number, number, number, number]; // sales per variant [YO, OM, OS, YT]
  b: [number, number, number, number]; // bottle returns per variant
  sold: number;
  bb: number;
  pdmV?: [number, number, number, number]; // PDM per varian [YO, OM, OS, YT]
  pdm?: number; // Total PDM (sum of pdmV or total)
  yl?: number;
  ar?: number;
  l250?: number;
  l300?: number;
  jwp?: number; // (lama) JWP otomatis; tidak lagi ditulis, hanya dibaca sebagai cadangan data lama
  jwpm?: number;
  jwpManual?: number; // JWP kumulatif yang diisi manual oleh TKU (nilai terbaru berlaku)
  absen?: number;
  frek?: number;
  // Absen berbasis kode area (lihat services/absenArea.ts). absen & frek di atas tetap diisi (harian) agar kode lama berjalan.
  areaText?: string; // teks yang diketik, mis. "2, 3" atau "203"
  areaC?: number[]; // area center yang hadir pada hari ini
  areaD?: number[]; // area dropping yang hadir pada hari ini (203 -> 3)
  vTku?: [number, number, number, number]; // penjualan TKU saja per varian [YO, OM, OS, YT] (tanpa BB/PDM)
  sTku?: number; // total penjualan TKU saja (jumlah vTku); total hari = sold + sTku
  u?: number; // timestamp ms saat data ini diedit/disimpan
}

export interface DailyOpsRecord {
  pdmV?: [number, number, number, number];
  pdm?: number;
  yl?: number;
  area?: number;
  l250?: number;
  l300?: number;
  jwp?: number;
  absen?: number;
  frek?: number;
}

export interface TargetVariantItem {
  tg?: number;
  bl?: number;
  ty?: number;
}

export interface ArchiveRow {
  nama: string;
  rayon: number;
  varian: [number, number, number, number]; // [YO, OM, OS, YT]
  rataVarian?: [number, number, number, number]; // [Rata YO, Rata OM, Rata OS, Rata YT]
  total: number;
  rataHarian?: number;
  targetHarian?: number;
  vsTargetPct?: number;
  bulanLalu?: number;
  vsLmPct?: number;
  tahunLalu?: number;
  vsLyPct?: number;
  akmBb?: number;
  akmBbPct?: number;
  akmJwp?: number;
  sYl?: number;
  absenYl?: number;
  frekuensiAbsen?: number;
  jumlahYl?: number;
  jumlahArea?: number;
  coverageArea?: number;
  l250?: number;
  l300?: number;
}

export interface ArchiveRecord {
  periode: string; // e.g. "2026-08"
  namaBulan: string;
  d: number; // days in month
  terkunci: boolean;
  rows: ArchiveRow[];
  // Salinan catatan Kendala & Solusi TKU (n) dan tanggapan admin (r) bulan ini, diambil saat "Simpan Bulan Ini".
  // Arsip lama tanpa field ini menampilkan catatan langsung dari data aktif.
  catatan?: { n: Record<string, WeeklyNote>; r: Record<string, WeeklyReply> };
  u?: number; // epoch ms terakhir diubah (agar koreksi arsip tidak tertimpa saat sinkronisasi)
}

// ===== Sisa Stock =====
// Grup stok: 4 varian + loose (botol lepas). Tiap grup bisa punya BANYAK tanggal exp.
export type StockGroup = VariantCode | 'LOOSE';

export interface StockBatch {
  exp: string; // YYYY-MM-DD
  qty: number; // jumlah botol untuk tanggal exp tsb
}

// Satu rekaman per TKU. Sifatnya PERBARUI: simpan = menimpa seluruh isi sebelumnya (bukan menambah).
export interface SisaStockRecord {
  updatedAt: string; // ISO time terakhir diperbarui
  batches: Record<StockGroup, StockBatch[]>;
}

// ===== Catatan mingguan TKU =====
// Kunci catatan: `${YYYY-MM}:${tku.id}:${nomor minggu}` (nomor minggu mulai 1, mengikuti getWeeksOfMonth).
// Catatan TKU (weeklyNotes) dan tanggapan admin (weeklyReplies) disimpan di dua peta terpisah
// supaya tulisan TKU dan tulisan admin tidak saling menimpa saat sinkron antar HP.
export type SolusiStatus = 'belum' | 'proses' | 'selesai';

export interface WeeklyNote {
  a: string; // alasan / kendala (kolom "Kenapa")
  s: string; // solusi / tindak lanjut (kolom "Tindakan")
  l: string[]; // label penyebab cepat (catatan lama; form baru tidak memakainya)
  st: SolusiStatus; // status solusi
  u: string; // ISO time terakhir diubah
  // Field log Kendala & Solusi (opsional; catatan mingguan lama tidak punya field ini):
  d?: string; // tanggal kejadian YYYY-MM-DD
  tp?: string; // topik
  ar?: string; // area YL, mis. "A04"
  h?: string; // hasil
}

export interface WeeklyReply {
  t: string; // tanggapan admin
  u: string; // ISO time terakhir diubah
}

export interface MotivationQuote {
  id: number;
  teks: string;
  aktif: boolean;
}

export interface SupabaseConfig {
  u: string;
  k: string;
  locked?: boolean;
}

// Data kerja yang berlaku PER BULAN. Saat bulan kerja dipindah, isi ini disimpan ke monthStore
// (bulan lama) dan diganti dengan milik bulan tujuan (atau lembar kosong jika bulan baru).
export interface TkuMonthlyFields {
  targetHarian: number;
  penjualanAkm: [number, number, number, number];
  jumlahArea?: number;
  jumlahYl?: number;
  coverageArea?: number;
  absenYl?: number;
  frekuensiAbsen?: number;
  akmJwp?: number;
  sYl?: number;
  l250?: number;
  l300?: number;
  bbAkm?: [number, number, number, number];
}

export interface MonthSnapshot {
  periode: string; // YYYY-MM
  savedAt: string; // ISO time
  tkuMonthly: Record<number, TkuMonthlyFields>; // tku.id -> angka bulan tsb
  targetBulanLalu: Record<number, number>; // tku.id -> nilai
  targetTahunLalu: Record<number, number>;
  targetPerVariant: {
    YO: Record<number, TargetVariantItem>;
    OM: Record<number, TargetVariantItem>;
    OS: Record<number, TargetVariantItem>;
    YT: Record<number, TargetVariantItem>;
  };
  breakdown: Record<number, number[]>; // tku.id -> 31 angka
  breakdownPerVariant: {
    YO: Record<number, number[]>;
    OM: Record<number, number[]>;
    OS: Record<number, number[]>;
    YT: Record<number, number[]>;
  };
  todayInputs: Record<number, DailySalesRecord>; // tku.id -> input
  bbHarian: Record<number, number>;
}

export interface AppState {
  dataVersion?: string;
  role: 'a' | 't' | null; // 'a': admin, 't': tku
  activeTkuId: number;
  currentMenu: string;
  selectedRayon: number; // 0: Cabang, 1: Rayon 1, 2: Rayon 2
  activeDate: string; // YYYY-MM-DD
  activePeriod: string; // YYYY-MM-01
  currentDayNum: number;
  pembagiHari?: number; // Pembagi hari aktif untuk hitung rata-rata penjualan di Dashboard
  pembagiHariMode?: 'tanggal'; // Tanpa cut-off: pembagi selalu = tanggal update (maks. tanggal terakhir bulan kerja)
  pembagiKhususTku?: Record<number, number>; // tkuIndex -> pembagi khusus hari
  /** Tanggal pembagi (rata2) & pengali JWP yang dipilih manual di Dashboard admin. Hanya berlaku untuk bulan `period`; kosong = otomatis (tanggal transaksi terakhir). */
  pembagiManual?: { period: string; day: number } | null;
  pembagiBreakdown?: number; // Pembagi khusus HANYA untuk menu breakdown rencana
  pembagiBreakdownMode?: 'auto' | 'manual'; // 'auto': ikut tanggal beranda, 'manual': diisi manual khusus breakdown
  pembagiKhususBreakdownTku?: Record<number, number>; // tkuIndex -> pembagi khusus breakdown rencana
  targetBulanLalu: number[];
  targetTahunLalu: number[];
  targetPerVariant: {
    YO: Record<number, TargetVariantItem>;
    OM: Record<number, TargetVariantItem>;
    OS: Record<number, TargetVariantItem>;
    YT: Record<number, TargetVariantItem>;
  };
  breakdown: Record<number, number[]>; // tkuId -> array of 31 numbers
  breakdownPerVariant: {
    YO: Record<number, number[]>;
    OM: Record<number, number[]>;
    OS: Record<number, number[]>;
    YT: Record<number, number[]>;
  };
  todayInputs: Record<number, DailySalesRecord>;
  sisaStock?: Record<number, SisaStockRecord>; // tku.id -> snapshot sisa stock terbaru (diperbarui, bukan dijumlah)
  pjd: Record<string, Record<number, DailySalesRecord>>; // date -> tkuIndex -> record
  hjd: Record<string, Record<number, DailyOpsRecord>>; // date -> tkuIndex -> record
  bbHarian: Record<number, number>; // dayNum -> total BB
  quotes: MotivationQuote[];
  archives: Record<string, ArchiveRecord>;
  monthStore?: Record<string, MonthSnapshot>; // YYYY-MM -> data kerja bulan yang sedang tidak aktif
  weeklyNotes?: Record<string, WeeklyNote>; // catatan mingguan yang ditulis TKU (kunci: periode:tkuId:minggu)
  weeklyReplies?: Record<string, WeeklyReply>; // tanggapan admin atas catatan TKU (kunci sama)
  activeArchiveKey: string | null;
  supabaseConfig: SupabaseConfig;
  tkus: TkuItem[];
  adminPin: string;
  tkuPin: string;
  theme: 'light' | 'dark' | 'system';
}
