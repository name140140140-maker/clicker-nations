import test from "node:test";
import assert from "node:assert/strict";
import { DICTS, translate, orderedLanguages, countryName } from "../src/i18n/index.js";
import { MAPS } from "../shared/maps/index.js";

const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, p + k + ".") : [[p + k, v]]));
const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

test("uk, ru, en мають однаковий набір ключів і плейсхолдерів, жодного порожнього рядка", () => {
  const base = Object.fromEntries(flat(DICTS.uk));
  for (const lang of ["ru", "en"]) {
    const other = Object.fromEntries(flat(DICTS[lang]));
    assert.deepEqual(Object.keys(other).sort(), Object.keys(base).sort(), `ключі ${lang}`);
    for (const [k, v] of Object.entries(other)) {
      assert.ok(typeof v === "string" && v.trim(), `${lang}.${k} порожній`);
      if (!k.startsWith("countries.")) assert.equal(ph(v), ph(base[k]), `плейсхолдери ${lang}.${k}`);
    }
  }
});

test("кожна країна кожної карти має назву трьома мовами", () => {
  for (const def of Object.values(MAPS)) for (const [id] of def.countries) for (const lang of ["uk", "ru", "en"]) {
    assert.ok(DICTS[lang].countries[id], `${lang}: ${id}`);
  }
  assert.equal(countryName("uk", "ukraine"), "Україна");
  assert.equal(countryName("ru", "ukraine"), "Украина");
  assert.equal(countryName("en", "ukraine"), "Ukraine");
});

test("порядок мов залежить від мови Telegram; невідома — англійська першою", () => {
  assert.deepEqual(orderedLanguages("uk"), ["uk", "ru", "en"]);
  assert.deepEqual(orderedLanguages("ru-RU"), ["ru", "uk", "en"]);
  assert.deepEqual(orderedLanguages("en"), ["en", "uk", "ru"]);
  assert.deepEqual(orderedLanguages("de"), ["en", "uk", "ru"]);
  assert.deepEqual(orderedLanguages(undefined), ["en", "uk", "ru"]);
});

test("translate: підстановки, запасний варіант англійською, невідомий ключ", () => {
  assert.equal(translate("uk", "tips.need", { n: 15 }), "Не вистачає Power: треба 15");
  assert.equal(translate("de", "common.ok"), "OK");
  assert.equal(translate("en", "no.such.key"), "no.such.key");
});
