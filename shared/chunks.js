/* Чанки карти «Світ»: карта ділиться на прямокутники, кожен зберігається окремим рядком у базі,
   щоб захоплення не переписувало все одразу. Власники клітинок — Uint16 (little-endian) у base64. */

import { CFG } from './config.js';

export function chunkLayout(W, H, cw = CFG.world.chunk.w, ch = CFG.world.chunk.h) {
  const cols = Math.ceil(W / cw), rows = Math.ceil(H / ch);
  return { W, H, cw, ch, cols, rows, count: cols * rows, cellsPer: cw * ch };
}

export const chunkOf = (L, i) => Math.floor((i / L.W | 0) / L.ch) * L.cols + Math.floor((i % L.W) / L.cw);

/* Глобальний індекс клітинки за локальним індексом у чанку (або -1, якщо поза картою) */
function globalOf(L, id, local) {
  const cx = id % L.cols, cy = (id / L.cols) | 0;
  const x = cx * L.cw + (local % L.cw), y = cy * L.ch + ((local / L.cw) | 0);
  return x < L.W && y < L.H ? y * L.W + x : -1;
}

export function toBase64(u16) {
  const bytes = new Uint8Array(u16.buffer, u16.byteOffset, u16.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(b64, len) {
  const bin = atob(b64);
  const bytes = new Uint8Array(len * 2);
  for (let i = 0; i < bin.length && i < bytes.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Uint16Array(bytes.buffer);   // платформи тут little-endian (x86/ARM)
}

export const emptyChunk = (L) => toBase64(new Uint16Array(L.cellsPer));

/* Записує вміст чанка у загальний масив owners */
export function applyChunk(L, owners, id, b64) {
  const a = fromBase64(b64, L.cellsPer);
  for (let local = 0; local < L.cellsPer; local++) {
    const g = globalOf(L, id, local);
    if (g >= 0) owners[g] = a[local];
  }
}

/* Знімає вміст чанка із загального масиву owners */
export function extractChunk(L, owners, id) {
  const a = new Uint16Array(L.cellsPer);
  for (let local = 0; local < L.cellsPer; local++) {
    const g = globalOf(L, id, local);
    if (g >= 0) a[local] = owners[g];
  }
  return toBase64(a);
}
