// 무거운 변환 계산을 화면과 따로 돌린다
import { buildColumns, makePlan, shapes, unpackColumns, globalFloor, floorSurface, floorAt } from './plan.js';
import { flatten, gridShapes, gridPGM } from './grid.js';
let col = null, q = null;
const reply = (id, m, tr = []) => postMessage({ id, ...m }, tr);
onmessage = async ({ data: d }) => {
  try {
    if (d.type === 'load') { const r = await fetch(d.url); if (!r.ok) throw Error('지도 파일을 받지 못했습니다'); const b = /json$/.test(d.url) ? Uint8Array.from(atob((await r.json()).base64), c => c.charCodeAt(0)) : new Uint8Array(await r.arrayBuffer()); col = unpackColumns(b, d.meta); reply(d.id, { ok: 1 }); }
    if (d.type === 'plan') { q = makePlan(col, d.opts); const s = shapes(q), b = q.box, w = b.x1 - b.x0, h = b.y1 - b.y0, raw = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (q.raw[(b.y1 - 1 - y) * q.w + b.x0 + x]) { const k = 4 * (y * w + x); raw[k] = 230; raw[k + 1] = 36; raw[k + 2] = 107; raw[k + 3] = 150; } reply(d.id, { shapes: s, area: q.area, count: q.walls.length, raw: new ImageData(raw, w, h), box: b }, [raw.buffer]); }
    if (d.type === 'pgm') { const r = gridPGM(d.grid || flatten(q), d.meta || col, d.name, !!d.grid); reply(d.id, r, [r.pgm.buffer]); }
    if (d.type === 'grid') { const g = flatten(q); reply(d.id, { grid: g }, [g.buffer]); } // 화면에 보이는 도면을 칸 지도로
    if (d.type === 'shapes') reply(d.id, gridShapes(d.grid, d.meta)); // 고친 칸 지도를 다시 선으로
    if (d.type === 'side') { const { w, h, mask } = col, b = q?.box || { x0: 0, x1: w, y0: 0, y1: h }, W = b.x1 - b.x0, o = new Uint16Array(W * 32); for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) { const m = mask[y * w + x]; if (m) for (let k = 0; k < 32; k++) if (m >>> k & 1) o[k * W + x - b.x0]++; } reply(d.id, { side: o, W }, [o.buffer]); }
    if (d.type === 'points') { // 사용자가 연 파일: 세로 칸을 만들고, 화면용 점을 추린다
      const p = d.p, n = p.length / 3; let ext = [0, 1].map(a => { let lo = Infinity, hi = -Infinity; for (let i = a; i < p.length; i += 3) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; } return hi - lo; }); const big = Math.max(...ext), res = big > 260 || (n < 150000 && big > 30) ? 0.2 : n < 300000 || big > 130 ? 0.1 : 0.05;
      if (big > 1500) throw Error(`wide ${Math.round(big)}`);
      col = buildColumns(p, { res }); const f = floorSurface(p, globalFloor(p)), c = Math.cos(col.angle), s = Math.sin(col.angle), W = col.w * res, H = col.h * res, M = Math.min(n, 480000), a = new Uint16Array(M * 3), m8 = new Uint8Array(M * 2), step = n / M; let m = 0;
      for (let t = 0; t < M; t++) { const i = Math.min(n - 1, Math.floor((t * 0.6180339887 % 1) * n)), X = p[3 * i], Y = p[3 * i + 1], Z = p[3 * i + 2], hh = Z - floorAt(f, X, Y), u = X * c + Y * s - col.u0, v = -X * s + Y * c - col.v0; if (u < 0 || v < 0 || u > W || v > H || hh < -0.6 || hh > 4.4) continue; a[3 * m] = u / W * 65535; a[3 * m + 1] = v / H * 65535; a[3 * m + 2] = Math.max(0, Math.min(65535, (Z - col.floor + 3) / 10 * 65535)); m8[2 * m] = Math.max(0, Math.min(255, (hh + 1) / 0.0216)); m8[2 * m + 1] = 128; m++; }
      const { mask, ...meta } = col; reply(d.id, { a: a.slice(0, 3 * m), b: m8.slice(0, 2 * m), count: m, total: n, meta }); }
  } catch (e) { reply(d.id, { error: e.message || String(e) }); }
};
