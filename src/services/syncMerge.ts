// Penggabungan TIGA ARAH untuk data yang dipakai bersama banyak perangkat.
//
//  base   : isi cloud saat terakhir kali perangkat ini sinkron (titik awal bersama)
//  local  : isi di HP ini sekarang
//  remote : isi di cloud sekarang
//
// Aturan per bagian terkecil ("daun", mis. satu sel penjualan `tanggal:TKU`):
//  - lokal tidak berubah dari base  -> ikut cloud (termasuk penghapusan oleh perangkat lain)
//  - cloud tidak berubah dari base  -> ikut lokal (termasuk penghapusan oleh HP ini)
//  - keduanya berubah beda          -> lokal menang (dihitung sebagai bentrok),
//                                      kecuali lokal menghapus & cloud mengubah: versi cloud dipertahankan
//
// Tanpa base (perangkat baru / belum pernah sinkron): gabungan murni, TIDAK ada penghapusan,
// kalau bentrok versi cloud menang.

export const SYNC_KEYS = [
  'pjd',
  'hjd',
  'todayInputs',
  'sisaStock',
  'breakdown',
  'breakdownPerVariant',
  'targetBulanLalu',
  'targetTahunLalu',
  'targetPerVariant',
  'tkus',
  'archives',
  'monthStore',
  'weeklyNotes',
  'weeklyReplies'
] as const;

export type SyncKey = typeof SYNC_KEYS[number];
export type Syncable = Partial<Record<SyncKey, any>>;

// Berapa tingkat wadah yang diurai sampai ke "daun" (nilai di bawahnya dianggap satu kesatuan).
//  pjd: tanggal -> TKU -> sel | targetPerVariant: varian -> TKU -> item | breakdown: TKU -> larik 31 hari
const DEPTH: Record<Exclude<SyncKey, 'tkus'>, number> = {
  pjd: 2,
  hjd: 2, // tanggal -> TKU -> satu catatan operasional utuh
  todayInputs: 1,
  sisaStock: 1, // tku.id -> satu rekaman utuh (diperbarui sebagai satu kesatuan)
  breakdown: 1,
  breakdownPerVariant: 2,
  targetBulanLalu: 1,
  targetTahunLalu: 1,
  targetPerVariant: 2,
  archives: 1,
  monthStore: 1,
  weeklyNotes: 1, // kunci periode:tku:minggu -> satu catatan utuh
  weeklyReplies: 1
};

export interface MergeStats {
  conflicts: number;    // keduanya berubah beda -> lokal menang
  localDeletes: number; // penghapusan oleh HP ini yang diteruskan ke cloud
  leaves: number;       // jumlah bagian yang dibandingkan
}

export interface MergeResult {
  merged: Syncable;
  stats: MergeStats;
  usedBase: boolean;
}

const isContainer = (x: any): boolean => x !== null && typeof x === 'object';

const definedKeys = (o: any): string[] => Object.keys(o).filter(k => o[k] !== undefined);

// Perbandingan isi tanpa peduli urutan kunci (jsonb di Postgres mengurutkan ulang kunci objek).
export function deepEq(a: any, b: any): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  if (a === null || b === null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return typeof a === 'number' ? (Number.isNaN(a) && Number.isNaN(b)) : false;
  const aa = Array.isArray(a);
  if (aa !== Array.isArray(b)) return false;
  if (aa) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEq(a[i], b[i])) return false;
    return true;
  }
  const ka = definedKeys(a);
  const kb = definedKeys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (b[k] === undefined) return false;
    if (!deepEq(a[k], b[k])) return false;
  }
  return true;
}

function leaf(b: any, l: any, r: any, nb: boolean, cx: MergeStats): any {
  cx.leaves++;
  if (deepEq(l, r)) return l;
  if (nb) return r !== undefined ? r : l;
  const lChanged = !deepEq(l, b);
  const rChanged = !deepEq(r, b);
  if (!lChanged) return r;
  if (!rChanged) {
    if (l === undefined && r !== undefined && b !== undefined) cx.localDeletes++;
    return l;
  }
  cx.conflicts++;
  if (l === undefined) return r;
  return l;
}

function m3(b: any, l: any, r: any, depth: number, nb: boolean, cx: MergeStats): any {
  const canDescend =
    depth > 0 &&
    !(l === undefined && r === undefined) &&
    (l === undefined || isContainer(l)) &&
    (r === undefined || isContainer(r)) &&
    (b === undefined || isContainer(b));
  if (!canDescend) return leaf(b, l, r, nb, cx);

  const lo = l ?? {};
  const ro = r ?? {};
  const bo = b ?? {};
  const asArray = Array.isArray(l) || Array.isArray(r);
  const keys = new Set<string>([...definedKeys(lo), ...definedKeys(ro)]);
  const out: any = asArray ? [] : {};
  keys.forEach(k => {
    const v = m3(bo[k], lo[k], ro[k], depth - 1, nb, cx);
    if (v !== undefined) out[k] = v;
  });
  return out;
}

const tkusById = (a: any): Record<string, any> => {
  const o: Record<string, any> = {};
  if (Array.isArray(a)) {
    a.forEach(t => {
      if (t && t.id !== undefined && t.id !== null) o[String(t.id)] = t;
    });
  }
  return o;
};

// Penggabungan record harian TKU yang anti-kehilangan data (lossless):
// 1. Data tidak boleh dihapus secara otomatis hanya karena satu perangkat lokal belum menyalinnya.
// 2. Data penjualan riil (> 0) tidak boleh ditimpa oleh angka 0 yang belum diisi.
// 3. Update data operasional (absen, jwp, l250, l300) tetap dapat digabungkan tanpa menghilangkan data penjualan.
function mergeDailyRecord(
  b: any,
  l: any,
  r: any,
  nb: boolean,
  cx: MergeStats
): any {
  cx.leaves++;
  if (!l && !r) return undefined;
  if (!l) return r;
  if (!r) return l;
  if (deepEq(l, r)) return l;

  // 1. Cek timestamp perubahan eksplisit jika ada (u = epoch ms)
  const lTime = Number(l?.u) || 0;
  const rTime = Number(r?.u) || 0;
  if (lTime > 0 || rTime > 0) {
    if (lTime >= rTime) return l;
    return r;
  }

  // 2. Jika 3-way merge dengan base (nb = false):
  if (!nb && b !== undefined) {
    const lChanged = !deepEq(l, b);
    const rChanged = !deepEq(r, b);
    // Hanya lokal yang diubah oleh pengguna (remote tidak berubah sejak sinkron terakhir)
    if (lChanged && !rChanged) {
      return l;
    }
    // Hanya remote yang diubah di perangkat lain (lokal tidak disentuh)
    if (!lChanged && rChanged) {
      return r;
    }
  }

  // 3. Fallback jika salah satu adalah placeholder kosong / belum diisi sama sekali
  // HANYA berlaku jika lokal tidak pernah diubah sengaja (b kosong atau l belum disentuh)
  const lHasSales = Boolean(l.sold > 0 || (Array.isArray(l.v) && l.v.some((x: number) => x > 0)));
  const rHasSales = Boolean(r.sold > 0 || (Array.isArray(r.v) && r.v.some((x: number) => x > 0)));

  if (rHasSales && !lHasSales && (!b || !b.sold)) {
    return {
      ...r,
      ...l,
      v: r.v,
      b: r.b,
      sold: r.sold,
      bb: r.bb,
      pdmV: r.pdmV ?? l.pdmV,
      pdm: r.pdm ?? l.pdm,
      absen: l.absen ?? r.absen,
      frek: l.frek ?? r.frek,
      areaText: l.areaText ?? r.areaText,
      areaC: l.areaC ?? r.areaC,
      areaD: l.areaD ?? r.areaD,
      vTku: l.vTku ?? r.vTku,
      sTku: l.sTku ?? r.sTku,
      l250: l.l250 ?? r.l250,
      l300: l.l300 ?? r.l300,
      jwpManual: (l.jwpManual && l.jwpManual > 0) ? l.jwpManual : (r.jwpManual ?? l.jwpManual),
      yl: l.yl ?? r.yl,
      ar: l.ar ?? r.ar,
    };
  }

  if (lHasSales && !rHasSales && (!b || !b.sold)) {
    return {
      ...r,
      ...l,
      v: l.v,
      b: l.b,
      sold: l.sold,
      bb: l.bb,
      pdmV: l.pdmV ?? r.pdmV,
      pdm: l.pdm ?? r.pdm,
      absen: l.absen ?? r.absen,
      frek: l.frek ?? r.frek,
      areaText: l.areaText ?? r.areaText,
      areaC: l.areaC ?? r.areaC,
      areaD: l.areaD ?? r.areaD,
      vTku: l.vTku ?? r.vTku,
      sTku: l.sTku ?? r.sTku,
      l250: l.l250 ?? r.l250,
      l300: l.l300 ?? r.l300,
      jwpManual: (l.jwpManual && l.jwpManual > 0) ? l.jwpManual : (r.jwpManual ?? l.jwpManual),
      yl: l.yl ?? r.yl,
      ar: l.ar ?? r.ar,
    };
  }

  // Jika dua-duanya punya penjualan atau dua-duanya 0:
  if (nb) return l; // lokal diutamakan
  const lChanged = !deepEq(l, b);
  const rChanged = !deepEq(r, b);
  if (!lChanged) return r;
  if (!rChanged) return l;

  // Bentrok (keduanya mengubah): gabungkan field, utamakan lokal tapi jangan hilangkan nilai yang tidak undefined
  cx.conflicts++;
  return {
    ...r,
    ...l,
    v: l.v ?? r.v,
    b: l.b ?? r.b,
    sold: l.sold ?? r.sold,
    bb: l.bb ?? r.bb,
    pdmV: l.pdmV ?? r.pdmV,
    pdm: l.pdm ?? r.pdm,
    yl: l.yl ?? r.yl,
    ar: l.ar ?? r.ar,
    absen: l.absen ?? r.absen,
    frek: l.frek ?? r.frek,
    areaText: l.areaText ?? r.areaText,
    areaC: l.areaC ?? r.areaC,
    areaD: l.areaD ?? r.areaD,
    vTku: l.vTku ?? r.vTku,
    sTku: l.sTku ?? r.sTku,
    l250: l.l250 ?? r.l250,
    l300: l.l300 ?? r.l300,
    jwpManual: (l.jwpManual && l.jwpManual > 0) ? l.jwpManual : (r.jwpManual ?? l.jwpManual),
  };
}

function runMerge(base: Syncable | null, local: Syncable, remote: Syncable, nb: boolean): { merged: Syncable; stats: MergeStats } {
  const stats: MergeStats = { conflicts: 0, localDeletes: 0, leaves: 0 };
  const out: Syncable = {};

  SYNC_KEYS.forEach(key => {
    if (key === 'tkus') {
      const lt = local.tkus;
      const rt = remote.tkus;
      if (!Array.isArray(lt) && !Array.isArray(rt)) return;
      const bm = !nb && base && Array.isArray(base.tkus) ? tkusById(base.tkus) : undefined;
      const merged = m3(bm, tkusById(lt), tkusById(rt), 2, nb || bm === undefined, stats) || {};
      // Urutan: ikut HP ini dulu, lalu TKU yang hanya ada di cloud.
      const order: string[] = [];
      const push = (t: any) => {
        const id = t && t.id !== undefined && t.id !== null ? String(t.id) : null;
        if (id !== null && id in merged && !order.includes(id)) order.push(id);
      };
      (Array.isArray(lt) ? lt : []).forEach(push);
      (Array.isArray(rt) ? rt : []).forEach(push);
      Object.keys(merged).forEach(id => { if (!order.includes(id)) order.push(id); });
      out.tkus = order.map(id => merged[id]);
      return;
    }

    if (key === 'pjd') {
      const lp = (local.pjd || {}) as Record<string, any>;
      const rp = (remote.pjd || {}) as Record<string, any>;
      const bp = (!nb && base && base.pjd ? base.pjd : {}) as Record<string, any>;
      const allDates = new Set<string>([...Object.keys(lp), ...Object.keys(rp)]);
      const mergedPjd: Record<string, Record<string, any>> = {};

      allDates.forEach(date => {
        const lDay = lp[date] || {};
        const rDay = rp[date] || {};
        const bDay = bp[date] || {};
        const allTkuKeys = new Set<string>([...Object.keys(lDay), ...Object.keys(rDay)]);
        const mergedDay: Record<string, any> = {};

        allTkuKeys.forEach(tkuKey => {
          const mRec = mergeDailyRecord(bDay[tkuKey], lDay[tkuKey], rDay[tkuKey], nb, stats);
          if (mRec !== undefined) mergedDay[tkuKey] = mRec;
        });
        if (Object.keys(mergedDay).length > 0) {
          mergedPjd[date] = mergedDay;
        }
      });
      out.pjd = mergedPjd;
      return;
    }

    if (key === 'todayInputs') {
      const lt = (local.todayInputs || {}) as Record<string, any>;
      const rt = (remote.todayInputs || {}) as Record<string, any>;
      const bt = (!nb && base && base.todayInputs ? base.todayInputs : {}) as Record<string, any>;
      const allTkuKeys = new Set<string>([...Object.keys(lt), ...Object.keys(rt)]);
      const mergedInputs: Record<string, any> = Array.isArray(lt) || Array.isArray(rt) ? [] : {};

      allTkuKeys.forEach(tkuKey => {
        const mRec = mergeDailyRecord(bt[tkuKey], lt[tkuKey], rt[tkuKey], nb, stats);
        if (mRec !== undefined) mergedInputs[tkuKey] = mRec;
      });
      out.todayInputs = mergedInputs;
      return;
    }

    if (key === 'sisaStock') {
      const ls = (local.sisaStock || {}) as Record<string, any>;
      const rs = (remote.sisaStock || {}) as Record<string, any>;
      const bs = (!nb && base && base.sisaStock ? base.sisaStock : {}) as Record<string, any>;
      const allKeys = new Set<string>([...Object.keys(ls), ...Object.keys(rs)]);
      const mergedStock: Record<string, any> = {};

      allKeys.forEach(k => {
        const lRec = ls[k];
        const rRec = rs[k];
        const bRec = bs[k];
        stats.leaves++;
        if (!lRec && !rRec) return;
        if (!lRec) { mergedStock[k] = rRec; return; }
        if (!rRec) { mergedStock[k] = lRec; return; }
        if (deepEq(lRec, rRec)) { mergedStock[k] = lRec; return; }
        const lChanged = !deepEq(lRec, bRec);
        const rChanged = !deepEq(rRec, bRec);
        if (!lChanged) { mergedStock[k] = rRec; return; }
        if (!rChanged) { mergedStock[k] = lRec; return; }
        stats.conflicts++;
        const lTime = lRec.updatedAt || 0;
        const rTime = rRec.updatedAt || 0;
        mergedStock[k] = rTime > lTime ? rRec : lRec;
      });
      out.sisaStock = mergedStock;
      return;
    }

    if (key === 'archives') {
      const la = (local.archives || {}) as Record<string, any>;
      const ra = (remote.archives || {}) as Record<string, any>;
      const allKeys = new Set<string>([...Object.keys(la), ...Object.keys(ra)]);
      const mergedArchives: Record<string, any> = {};

      allKeys.forEach(k => {
        const lArc = la[k];
        const rArc = ra[k];
        stats.leaves++;
        if (!lArc && !rArc) return;
        if (!lArc) { mergedArchives[k] = rArc; return; }
        if (!rArc) { mergedArchives[k] = lArc; return; }
        // Keduanya ada: bandingkan timestamp u (epoch ms) terakhir diedit
        const lTime = Number(lArc.u) || 0;
        const rTime = Number(rArc.u) || 0;

        // Arsip tanpa cap waktu (u kosong/0) = hasil buatan otomatis yang belum pernah diedit:
        // tidak boleh menimpa arsip yang sudah punya cap waktu (pernah disimpan/dikoreksi pengguna).
        const winner = lTime > rTime ? lArc : (rTime > lTime ? rArc : lArc);
        const other = winner === lArc ? rArc : lArc;

        // Gabungkan catatan agar tidak hilang jika salah satu sisi punya catatan lebih lengkap
        let mergedNotes = winner.catatan;
        if (other.catatan?.n && Object.keys(other.catatan.n).length > 0) {
          mergedNotes = {
            n: { ...(other.catatan.n || {}), ...(winner.catatan?.n || {}) },
            r: { ...(other.catatan.r || {}), ...(winner.catatan?.r || {}) },
          };
        }

        mergedArchives[k] = {
          ...winner,
          ...(mergedNotes ? { catatan: mergedNotes } : {})
        };
      });
      out.archives = mergedArchives;
      return;
    }

    const v = m3(base ? base[key] : undefined, local[key], remote[key], DEPTH[key], nb, stats);
    if (v !== undefined) out[key] = v;
  });

  return { merged: out, stats };
}

export function mergeSyncable(
  base: Syncable | null,
  local: Syncable,
  remote: Syncable,
  opts: { guard?: boolean } = {}
): MergeResult {
  let nb = base === null;
  let res = runMerge(base, local, remote, nb);
  // Pengaman: kalau tiba-tiba sangat banyak data "terhapus" oleh HP ini, curigai base-nya
  // (mis. HP belum sempat menerapkan hasil gabungan sebelumnya) lalu gabungkan tanpa penghapusan.
  if (!nb && opts.guard && res.stats.localDeletes > 5 && res.stats.localDeletes > 0.2 * res.stats.leaves) {
    nb = true;
    res = runMerge(base, local, remote, true);
  }
  return { merged: res.merged, stats: res.stats, usedBase: !nb };
}

// Ambil hanya bagian yang digabung dari payload cloud / state.
export function pickSyncable(payload: any): Syncable {
  const out: Syncable = {};
  if (!payload || typeof payload !== 'object') return out;
  SYNC_KEYS.forEach(k => {
    if (payload[k] !== undefined) out[k] = payload[k];
  });
  return out;
}
