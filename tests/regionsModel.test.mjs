import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildRegionModel } from "../src/map/regionsModel.js";

/* Антарктида: кільце берега перетинає лінію зміни дат (-180° → 180°) і в даних не замкнене через полюс.
   Раніше це давало «клин» на плоскій карті й діру навколо полюса на глобусі. */

const jumpTopo = () => ({
  type: "Topology",
  transform: { scale: [1, 1], translate: [-180, -85] },
  objects: { regions: { type: "GeometryCollection", geometries: [
    { type: "Polygon", arcs: [[0]], properties: { cn_region_id: "aq", cn_region_name: "Antarctica", cn_region_iso: "AQ" } },
  ] } },
  // абсолютні (lon, lat): (-57,-63) → (-120,-84) → (-180,-84) | стрибок | (180,-84) … (100,-70) → (-57,-63)
  arcs: [[[123, 22], [-63, -21], [-60, 0], [360, 0], [-80, 14], [-157, -7]]],
});

/* Найбільший стрибок по довготі. Замикальний край уздовж межі проєкції (|lat| = 85.05) легальний: він і є «дном» полігона. */
const maxDLon = (coords) => {
  let m = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    if (Math.abs(a[1]) === 85.05 && Math.abs(b[1]) === 85.05 && a[1] === b[1]) continue;
    m = Math.max(m, Math.abs(b[0] - a[0]));
  }
  return m;
};

test("антимеридіан: заливка замкнена вздовж краю проєкції, без стрибка на 360°", async () => {
  const model = await buildRegionModel(jumpTopo());
  const fc = JSON.parse((await model.regionsGeoJsonChunks()).join(""));
  const ring = fc.features[0].geometry.coordinates[0][0];
  assert.ok(maxDLon(ring) <= 180, "у кільці лишився стрибок через весь світ");
  assert.ok(ring.some((p) => p[0] === -180 && p[1] === -85.05) && ring.some((p) => p[0] === 180 && p[1] === -85.05), "немає точок замикання на дні карти");
});

test("антимеридіан: лінія узбережжя розрізана, мосту через світ немає", async () => {
  const model = await buildRegionModel(jumpTopo());
  const fc = JSON.parse((await model.bordersGeoJsonChunks()).join(""));
  const g = fc.features[0].geometry;
  assert.equal(g.type, "MultiLineString");
  assert.equal(g.coordinates.length, 2);
  for (const line of g.coordinates) assert.ok(maxDLon(line) <= 180);
});

test("звичайна арка лишається LineString", async () => {
  const topo = { type: "Topology", transform: { scale: [1, 1], translate: [0, 0] },
    objects: { regions: { type: "GeometryCollection", geometries: [{ type: "Polygon", arcs: [[0]], properties: { cn_region_id: "a", cn_region_name: "A", cn_region_iso: "AA" } }] } },
    arcs: [[[0, 0], [10, 0], [0, 10], [-10, 0], [0, -10]]] };
  const model = await buildRegionModel(topo);
  const fc = JSON.parse((await model.bordersGeoJsonChunks()).join(""));
  assert.equal(fc.features[0].geometry.type, "LineString");
});

const LITE = new URL("../public/data/world-topology-lite.json", import.meta.url);
test("реальна карта: у жодній заливці й лінії немає стрибків через світ", { skip: !fs.existsSync(LITE) }, async () => {
  const model = await buildRegionModel(JSON.parse(fs.readFileSync(LITE, "utf8")));
  const regions = JSON.parse((await model.regionsGeoJsonChunks()).join(""));
  for (const f of regions.features) for (const poly of f.geometry.coordinates) for (const ring of poly) assert.ok(maxDLon(ring) <= 180, "стрибок у заливці області " + f.id);
  const borders = JSON.parse((await model.bordersGeoJsonChunks()).join(""));
  for (const f of borders.features) {
    const lines = f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
    for (const l of lines) assert.ok(maxDLon(l) <= 180, "стрибок у лінії " + f.id);
  }
});
