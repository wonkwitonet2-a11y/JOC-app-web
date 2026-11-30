import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAreaCodes, dayAbsenCount, monthAbsenFromDays, describeAreas } from '../src/services/absenArea';

test('pemisah koma/spasi setara', () => {
  for (const s of ['2,3', '2, 3', '2 3', '2,3,', ' 2 ,3 ']) {
    const p = parseAreaCodes(s);
    assert.deepEqual(p.center, [2, 3]); assert.deepEqual(p.dropping, []); assert.deepEqual(p.invalid, []);
  }
});
test('area lebih dari 10 dan dropping 211', () => {
  const p = parseAreaCodes('2, 11, 203, 211');
  assert.deepEqual(p.center, [2, 11]); assert.deepEqual(p.dropping, [3, 11]);
  assert.equal(dayAbsenCount(p), 4);
  assert.equal(describeAreas(p), 'Center: 2, 11 (2 absen) • Dropping: 203, 211 (2 absen)');
});
test('angka ganda diabaikan, kode salah ditolak', () => {
  const p = parseAreaCodes('2,2,3,0,200,301,1234,abc');
  assert.deepEqual(p.center, [2, 3]);
  assert.deepEqual(p.invalid, ['0', '200', '301', '1234', 'abc']);
});
test('contoh center: hari1 area 2, hari2 area 2,3', () => {
  const r = monthAbsenFromDays([{ center: [2] }, { center: [2, 3] }]);
  assert.deepEqual(r, { absen: 2, frek: 3 });
});
test('contoh dropping: 203 dua hari', () => {
  const r = monthAbsenFromDays([{ dropping: [3] }, { dropping: [3] }]);
  assert.deepEqual(r, { absen: 1, frek: 2 });
});
test('kunjungan tanpa penjualan tetap dihitung; hari kosong 0', () => {
  const r = monthAbsenFromDays([{ dropping: [3] }, {}, { dropping: [3] }]);
  assert.deepEqual(r, { absen: 1, frek: 2 });
});

import { AbsenAcc } from '../src/services/absenArea';
test('AbsenAcc harian: area berbeda, hari lama dijumlah apa adanya', () => {
  const a = new AbsenAcc(true, 0);
  a.add({ absen: 1, areaC: [2], areaD: [] });
  a.add({ absen: 2, areaC: [2, 3], areaD: [] });
  assert.equal(a.value, 2);
  a.add({ absen: 4 }); // data lama tanpa kode area
  assert.equal(a.value, 6);
});
test('AbsenAcc mode lama: angka terbaru berlaku', () => {
  const a = new AbsenAcc(false, 5);
  a.add({ absen: 7 }); a.add({}); a.add({ absen: 9 });
  assert.equal(a.value, 9);
});
