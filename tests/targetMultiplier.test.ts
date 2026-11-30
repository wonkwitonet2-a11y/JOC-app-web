import { test } from 'node:test';
import assert from 'node:assert/strict';
import { multiplierByVisit, isDropVisit, isTkuOnlyDay } from '../src/services/targetMultiplier';

// November 2026: tgl 1 = Minggu. DP ganjil: kunjungan Sen(2) Rab(4) Jum(6).
const wd = (d: number) => new Date(2026, 10, d).getDay();
const rec = (o: object) => o as any;

test('kunjungan Sen, Selasa kosong -> Rabu x2', () => {
  const visit = (d: number) => d === 2;
  assert.equal(multiplierByVisit(4, wd, d => visit(d) || d === 4), 2);
});
test('Selasa ada penjualan TKU saja -> Selasa 0, Rabu tetap x2', () => {
  const recs: Record<number, any> = {
    2: rec({ v: [10, 0, 0, 0], sold: 10, absen: 1 }),
    3: rec({ v: [5, 0, 0, 0], vTku: [5, 0, 0, 0], sold: 5, sTku: 5 }),
    4: rec({ v: [10, 0, 0, 0], sold: 10, absen: 1 }),
  };
  const visit = (d: number) => isDropVisit(recs[d]);
  const tkuOnly = (d: number) => isTkuOnlyDay(recs[d]);
  assert.equal(multiplierByVisit(3, wd, visit, tkuOnly), 0);
  assert.equal(multiplierByVisit(4, wd, visit, tkuOnly), 2);
});
test('kunjungan tanpa penjualan tetap dihitung kunjungan', () => {
  const r = rec({ v: [0, 0, 0, 0], sold: 0, absen: 1 });
  assert.equal(isDropVisit(r), true);
  assert.equal(isTkuOnlyDay(r), false);
});
test('Minggu 0 dan Senin setelah Minggu x2 (hari kerja sebelumnya kunjungan)', () => {
  assert.equal(multiplierByVisit(1, wd, () => true), 0);
  assert.equal(multiplierByVisit(2, wd, d => d !== 1), 2); // tgl 1 Minggu dilewati
});
