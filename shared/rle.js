/* RLE карти: «кількість.значення» через пробіл, рядок за рядком (0 — вода, N — індекс країни + 1). */

export function decodeRle(str, n) {
  const out = new Uint8Array(n);
  let k = 0;
  for (const part of str.split(' ')) {
    const dot = part.indexOf('.');
    const count = Number(part.slice(0, dot));
    const value = Number(part.slice(dot + 1));
    if (!(count >= 0) || !(value >= 0 && value < 256) || k + count > n) throw new Error('Пошкоджений RLE карти');
    out.fill(value, k, k + count);
    k += count;
  }
  if (k !== n) throw new Error(`RLE: очікувалось ${n} клітинок, отримано ${k}`);
  return out;
}

export function encodeRle(arr) {
  const out = [];
  for (let i = 0; i < arr.length; ) {
    let j = i;
    while (j < arr.length && arr[j] === arr[i]) j++;
    out.push(`${j - i}.${arr[i]}`);
    i = j;
  }
  return out.join(' ');
}
