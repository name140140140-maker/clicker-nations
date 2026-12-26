import test from "node:test";
import assert from "node:assert/strict";
import { sanitize } from "../api/scene.js";

test("sanitize відкидає порожню сцену", () => assert.equal(sanitize({}), null));
test("sanitize виправляє чужі значення", () => {
  const s = sanitize({ place: "x", actors: [{ kind: "x", x: 99 }], steps: Array(6).fill({ a: 0, do: "x" }).concat({ a: 9 }) });
  assert.equal(s.place, "forest");
  assert.equal(s.actors[0].x, 6);
  assert.equal(s.steps.length, 6);
});
