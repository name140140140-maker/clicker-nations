import test from "node:test";
import assert from "node:assert/strict";
import { ICONS } from "../src/ui/icons.js";

test("кожна піксельна іконка — рівно 12×12 і лише відомі символи", () => {
  for (const [name, rows] of Object.entries(ICONS)) {
    assert.equal(rows.length, 12, `${name}: рядків ${rows.length}`);
    rows.forEach((r, y) => {
      assert.equal(r.length, 12, `${name}, рядок ${y}: довжина ${r.length}`);
      assert.match(r, /^[#abwg.]+$/, `${name}, рядок ${y}`);
    });
  }
});
