import { useEffect, useRef } from "react";
import { getMap } from "../../shared/terrain.js";

/* Мініатюра карти: 1 піксель на клітинку (масштабується CSS без згладжування). highlight — індекс країни, що підсвічується */
export function drawPreview(canvas, mapId, highlight = -1) {
  const map = getMap(mapId);
  canvas.width = map.W; canvas.height = map.H;
  const g = canvas.getContext("2d");
  const img = g.createImageData(map.W, map.H), px = new Uint32Array(img.data.buffer);
  const pack = (r, gr, b) => (0xff000000 | (b << 16) | (gr << 8) | r) >>> 0;
  const WATER = pack(42, 127, 214), LAND = map.snow ? pack(228, 240, 248) : pack(105, 201, 87), HI = pack(255, 210, 63), MTN = pack(96, 140, 80);
  for (let i = 0; i < map.N; i++) {
    const c = map.ctry[i];
    px[i] = !c ? WATER : c - 1 === highlight ? HI : map.land[i] === 2 ? MTN : LAND;
  }
  g.putImageData(img, 0, 0);
}

export function MapPreview({ mapId, highlight = -1, className }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) drawPreview(ref.current, mapId, highlight); }, [mapId, highlight]);
  return <canvas ref={ref} className={className} />;
}
