import test from "node:test";
import assert from "node:assert/strict";
import { fakeStories } from "../src/fakeNews.js";

test("вигадані новини: потрібна кількість, без плейсхолдерів, з позначкою fake", () => {
  const s = fakeStories({ seed: 42, count: 6, now: 1_800_000_000_000 });
  assert.equal(s.length, 6);
  for (const x of s) {
    assert.ok(x.fake === true && x.admin === false);
    assert.ok(x.head.length > 10 && x.rest.length > 10);
    assert.ok(!/[{}]/.test(x.head + x.rest), "лишився незаповнений плейсхолдер: " + x.head);
    assert.ok(["world", "diplomacy", "season"].includes(x.cat));
    assert.ok(x.ts < 1_800_000_000_000);
  }
  assert.equal(new Set(s.map((x) => x.head)).size, 6, "заголовки не повторюються");
  assert.equal(new Set(s.map((x) => x.id)).size, 6, "id унікальні");
});

test("вигадані новини детерміновані: той самий seed дає те саме всім гравцям, інший seed — інше", () => {
  const a = fakeStories({ seed: "2026-12-04:evening", count: 4, now: 1 });
  const b = fakeStories({ seed: "2026-12-04:evening", count: 4, now: 1 });
  const c = fakeStories({ seed: "2026-12-05:evening", count: 4, now: 1 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.map((x) => x.head), c.map((x) => x.head));
});

test("exclude не пускає заголовки, які вже є в реальних новинах", () => {
  const first = fakeStories({ seed: 7, count: 3 });
  const again = fakeStories({ seed: 7, count: 3, exclude: first.map((x) => x.head) });
  for (const x of again) assert.ok(!first.some((f) => f.head === x.head));
});

test("count більший за кількість шаблонів не ламає генератор", () => {
  const s = fakeStories({ seed: 1, count: 500 });
  assert.ok(s.length >= 15 && s.length <= 500);
});
