import test from "node:test";
import assert from "node:assert/strict";
import { chunkLayout, chunkOf, applyChunk, extractChunk, emptyChunk, toBase64, fromBase64 } from "../shared/chunks.js";

test("розкладка чанків для карти 240×96", () => {
  const L = chunkLayout(240, 96, 40, 32);
  assert.deepEqual([L.cols, L.rows, L.count, L.cellsPer], [6, 3, 18, 1280]);
  assert.equal(chunkOf(L, 0), 0);
  assert.equal(chunkOf(L, 239), 5);
  assert.equal(chunkOf(L, 95 * 240 + 239), 17);
});

test("base64 Uint16 туди й назад", () => {
  const a = Uint16Array.from([0, 1, 65535, 258]);
  assert.deepEqual(fromBase64(toBase64(a), 4), a);
});

test("чанк записується й зчитується без втрат, сусідні чанки не зачіпаються", () => {
  const L = chunkLayout(240, 96, 40, 32);
  const owners = new Uint16Array(240 * 96);
  owners[5] = 7; owners[40] = 9; owners[95 * 240 + 239] = 65535;
  const a = new Uint16Array(owners.length);
  applyChunk(L, a, 0, extractChunk(L, owners, 0));
  assert.equal(a[5], 7);
  assert.equal(a[40], 0, "клітинка з іншого чанка не потрапила");
  const b = new Uint16Array(owners.length);
  applyChunk(L, b, 17, extractChunk(L, owners, 17));
  assert.equal(b[95 * 240 + 239], 65535);
  assert.equal(emptyChunk(L).length, 3416);
});

test("карта, що не ділиться націло: зайві клітинки чанка ігноруються", () => {
  const L = chunkLayout(50, 20, 40, 32);
  const owners = new Uint16Array(50 * 20).fill(3);
  const out = new Uint16Array(50 * 20);
  for (let id = 0; id < L.count; id++) applyChunk(L, out, id, extractChunk(L, owners, id));
  assert.deepEqual(out, owners);
});
