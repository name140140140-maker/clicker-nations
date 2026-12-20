/* Правила захоплення. Власник клітинки: 0 — нічия, 1…65535 — id гравця. Працює однаково в короткій грі,
   у прогнозі на клієнті й на сервері («Світ»). */

import { CFG } from './config.js';
import { CITY, MOUNTAIN } from './terrain.js';

/* Ціна клітинки за типом рельєфу й поточним власником (0 — нічия) */
export const priceFor = (type, owner) =>
  type === CITY ? CFG.price.city : owner ? CFG.price.enemy : type === MOUNTAIN ? CFG.price.mountain : CFG.price.free;

/* Ціна клітинки i з урахуванням поточного власника */
export const priceOf = (map, owners, i) => priceFor(map.land[i], owners[i]);

/* Чи може гравець me захопити клітинку i: це суша, вона не його, і поруч (або через переправу) є його клітинка */
export function canTake(map, owners, i, me) {
  if (!(i >= 0 && i < map.N) || !map.land[i] || owners[i] === me) return false;
  const { nbOff, nbIdx } = map;
  for (let k = nbOff[i]; k < nbOff[i + 1]; k++) if (owners[nbIdx[k]] === me) return true;
  return false;
}

/* Послідовно захоплює клітинки з cells (порядок важливий: наступна може стати сусідньою до щойно захопленої).
   МУТУЄ owners і повертає: taken — захоплені, prev — їхні попередні власники, spent — витрачений Power,
   rejected — відхилені, need — найменша ціна серед відхилених через нестачу Power (0, якщо таких немає). */
export function planCapture(map, owners, me, cells, power, maxCells = Infinity) {
  const taken = [], prev = [], rejected = [];
  let spent = 0, need = 0;
  const seen = new Set();
  let n = 0;
  for (const i of cells) {
    if (++n > maxCells) break;
    if (seen.has(i)) continue;
    seen.add(i);
    if (!canTake(map, owners, i, me)) { rejected.push(i); continue; }
    const c = priceOf(map, owners, i);
    if (power - spent < c) { rejected.push(i); need = need ? Math.min(need, c) : c; continue; }
    spent += c;
    taken.push(i); prev.push(owners[i]);
    owners[i] = me;
  }
  return { taken, prev, spent, rejected, need };
}

/* Відкат planCapture (для прогнозу на клієнті) */
export function undoCapture(owners, taken, prev) {
  for (let k = taken.length - 1; k >= 0; k--) owners[taken[k]] = prev[k];
}
