import test from "node:test";
import assert from "node:assert/strict";
import { verdict, OWNER } from "../api/_hub.js";

test("власник проходить усюди", () => assert.equal(verdict(OWNER, { maintenance: true, disabled: ["scene"] }, true, "scene"), null));
test("блокування, перерва, винятки, вимкнені функції", () => {
  assert.ok(verdict(1, {}, true));
  assert.ok(verdict(1, { maintenance: true }, false));
  assert.equal(verdict(1, { maintenance: true, exceptions: [1] }, false), null);
  assert.ok(verdict(1, { disabled: ["ether"] }, false, "ether"));
});
