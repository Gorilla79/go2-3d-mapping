// 2D 지도를 칸으로 다루는 계산. 화면 코드는 없고, 브라우저와 Node에서 똑같이 동작합니다.
//
// 칸의 값은 셋뿐입니다. 로봇 지도(PGM)의 205 / 254 / 0 과 그대로 짝이 맞습니다.
//   OUT  모르는 곳(바깥)   FREE  빈 바닥(갈 수 있는 곳)   WALL  벽
// 칸 배열은 아래쪽 줄부터 시작합니다(y가 위로 커짐). PGM은 위쪽 줄부터라서 읽고 쓸 때 뒤집습니다.
import { alignAngle, components, boxDilate, outlines } from './plan.js';

export const OUT = 0, FREE = 1, WALL = 2, KEEP = 255, TODO = 9;
export const PIX = [205, 254, 0]; // OUT, FREE, WALL 의 PGM 값

/** 값을 정하지 못한 칸(TODO)을 가장 가까운 이웃의 값(바닥 또는 바깥)으로 채운다. 벽으로만 둘러싸였으면 alone */
export function settle(g, w, h, list, alone = FREE) {
  let front = list, N = [1, -1, w, -w];
  const look = i => { const x = i % w; let f = 0, o = 0; for (const d of N) { if ((d === 1 && x === w - 1) || (d === -1 && x === 0)) continue; const j = i + d; if (j < 0 || j >= g.length) { o++; continue; } if (g[j] === FREE) f++; else if (g[j] === OUT) o++; } return f ? (o > f ? OUT : FREE) : o ? OUT : -1; };
  while (front.length) {
    const set = [], rest = []; for (const i of front) { if (g[i] !== TODO) continue; const v = look(i); v < 0 ? rest.push(i) : set.push(i, v); }
    if (!set.length) { for (const i of rest) g[i] = alone; break; }
    for (let k = 0; k < set.length; k += 2) g[set[k]] = set[k + 1]; front = rest;
  }
}

/** 곧은 벽 네모를 칸에 채운다. 두께를 칸 수로 반올림해서 어느 벽이나 굵기가 같다 */
function rects(g, w, h, R) {
  for (const r of R) {
    const lie = r.x1 - r.x0 >= r.y1 - r.y0, snap = (a, b, thin) => { const n = Math.max(thin ? 2 : 1, Math.round(b - a)), s = Math.round((a + b - n) / 2); return thin ? [s, s + n] : [Math.round(a), Math.max(Math.round(b), Math.round(a) + 1)]; };
    const [x0, x1] = snap(r.x0, r.x1, !lie), [y0, y1] = snap(r.y0, r.y1, lie);
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) g[y * w + x] = WALL;
  }
}

/** 변환 결과(makePlan)를 화면에 보이는 그대로 칸 지도로 만든다 */
export function flatten(q) {
  const { w, h, wall, room, walls, rest } = q, N = w * h, g = new Uint8Array(N), todo = [];
  for (let i = 0; i < N; i++) g[i] = rest[i] ? WALL : room[i] ? FREE : OUT;
  if (walls.length) { for (let i = 0; i < N; i++) if (wall[i] && !rest[i]) { g[i] = TODO; todo.push(i); } rects(g, w, h, walls); settle(g, w, h, todo, OUT);
    // 곧은 벽 바깥으로 잘려 나간 자투리 바닥은 버린다
    const f = new Uint8Array(N); for (let i = 0; i < N; i++) f[i] = g[i] === FREE ? 1 : 0; const { lab, list } = components(f, w, h), edge = new Uint8Array(list.length); for (let i = w; i < N - w; i++) if (f[i] && (g[i - 1] === OUT || g[i + 1] === OUT || g[i - w] === OUT || g[i + w] === OUT)) edge[lab[i]] = 1; for (let i = 0; i < N; i++) if (f[i] && edge[lab[i]] && list[lab[i]].n * q.res * q.res < 1.5) g[i] = OUT; }
  return g;
}

/** 0이 아닌 칸이 들어 있는 범위 */
export function bounds(g, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) { const b = y * w; let a = 0; while (a < w && !g[b + a]) a++; if (a === w) continue; let c = w - 1; while (!g[b + c]) c--; if (a < x0) x0 = a; if (c > x1) x1 = c; if (y < y0) y0 = y; y1 = y; }
  return x1 < 0 ? { x0: 0, y0: 0, x1: w, y1: h } : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** 칸 지도 → 도면 선(m). SVG, PNG, DXF가 함께 쓴다 */
export function gridShapes(g, { w, h, res }) {
  const b = bounds(g, w, h), W = b.x1 - b.x0, H = b.y1 - b.y0, m = new Uint8Array(W * H), f = new Uint8Array(W * H); let a = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g[(y + b.y0) * w + x + b.x0]; if (v === WALL) m[y * W + x] = 1; else if (v === FREE) { f[y * W + x] = 1; a++; } }
  const P = L => L.map(l => l.map(([x, y]) => [+(x * res).toFixed(3), +(y * res).toFixed(3)]));
  return { shapes: { W: +(W * res).toFixed(2), H: +(H * res).toFixed(2), walls: [], rest: P(outlines(m, W, H, 1.05)), room: P(outlines(f, W, H, 1.05)) }, area: a * res * res, box: b };
}

// ---- 구역 나누기와 정리 ----
/** 바닥 칸마다 가장 가까운 벽·바깥까지의 거리(1/3칸 단위) */
function depth(g, w, h) {
  const d = new Uint16Array(w * h), M = 65000; for (let i = 0; i < d.length; i++) d[i] = g[i] === FREE ? M : 0;
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) { if (!d[i]) continue; let v = d[i]; if (!x || !y || x === w - 1 || y === h - 1) v = 3; else { v = Math.min(v, d[i - 1] + 3, d[i - w] + 3, d[i - w - 1] + 4, d[i - w + 1] + 4); } d[i] = v; }
  for (let y = h - 2; y >= 1; y--) for (let x = w - 2, i = y * w + x; x >= 1; x--, i--) if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 3, d[i + w] + 3, d[i + w + 1] + 4, d[i + w - 1] + 4);
  return d;
}
/** 폭이 gap(m)보다 좁은 틈은 막힌 것으로 보고 바닥을 구역으로 나눈다. lab[칸] = 구역 번호(없으면 -1) */
export function zones(g, w, h, res, gap) {
  const N = w * h, d = depth(g, w, h), lim = gap / res / 2, seed = new Uint8Array(N); for (let i = 0; i < N; i++) if (d[i] && d[i] / 3 - 0.5 >= lim) seed[i] = 1;
  const { lab, list } = components(seed, w, h), Q = new Int32Array(N); let a = 0, b = 0; for (let i = 0; i < N; i++) if (lab[i] >= 0) Q[b++] = i;
  const grow = () => { while (a < b) { const i = Q[a++], x = i % w, l = lab[i]; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && g[j] === FREE && lab[j] < 0) { lab[j] = l; Q[b++] = j; } } };
  grow(); let n = list.length; for (let i = 0; i < N; i++) if (g[i] === FREE && lab[i] < 0) { lab[i] = n++; Q[b++] = i; grow(); }
  const Z = Array.from({ length: n }, () => ({ n: 0, x0: w, y0: h, x1: 0, y1: 0 })); for (let i = 0; i < N; i++) { const l = lab[i]; if (l < 0) continue; const z = Z[l], x = i % w, y = (i / w) | 0; z.n++; if (x < z.x0) z.x0 = x; if (x > z.x1) z.x1 = x; if (y < z.y0) z.y0 = y; if (y > z.y1) z.y1 = y; }
  let main = 0; Z.forEach((z, i) => { if (z.n > Z[main].n) main = i; }); return { lab, list: Z, main };
}
/** 고른 바닥 칸(mask)을 바깥으로 돌린다. 그 구역만 두르던 벽도 함께 지운다. seal(칸)만큼은 남은 바닥과 맞닿은 틈을 벽으로 막는다 */
export function dropZone(g, w, h, mask, seal) {
  const N = w * h, at = new Uint8Array(N); let front = [];
  for (let i = 0; i < N; i++) if (mask[i]) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !mask[j] && g[j] === FREE) { front.push(i); at[i] = 1; break; } }
  for (let k = 1; k < seal; k++) { const nx = []; for (const i of front) { const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && mask[j] && !at[j]) { at[j] = 1; nx.push(j); } } front = nx; }
  const m = new Uint8Array(N), touch = new Set(); for (let i = 0; i < N; i++) m[i] = g[i] === WALL ? 1 : 0; const { lab, list } = components(m, w, h), live = new Uint8Array(list.length);
  for (let i = 0; i < N; i++) { const l = lab[i]; if (l < 0) continue; const x = i % w, y = (i / w) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (x + a < 0 || x + a >= w || y + b < 0 || y + b >= h) continue; const j = i + b * w + a; if (mask[j]) touch.add(l); else if (g[j] === FREE) live[l] = 1; } }
  for (let i = 0; i < N; i++) { if (mask[i]) g[i] = seal && at[i] ? WALL : OUT; else if (lab[i] >= 0 && !live[lab[i]] && touch.has(lab[i])) g[i] = OUT; }
}
/** 건물 벽이 아닌데 떠 있는 벽 조각: 바닥 한가운데나 바깥에 홀로 있고 len(m)보다 짧은 것 */
export function pieces(g, w, h, res, len) {
  const m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = g[i] === WALL ? 1 : 0; const { lab, list } = components(m, w, h), K = list.length, fr = new Uint32Array(K), ou = new Uint32Array(K);
  for (let i = 0; i < m.length; i++) { const l = lab[i]; if (l < 0) continue; const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < m.length) { if (g[j] === FREE) fr[l]++; else if (g[j] === OUT) ou[l]++; } }
  const kill = list.map((c, l) => { const L = Math.max(c.x1 - c.x0, c.y1 - c.y0) + 1, e = ou[l] / Math.max(1, ou[l] + fr[l]); return L * res <= len + 1e-6 && (e < 0.12 || e > 0.97 || L * res < 0.16); });
  let n = 0; for (const k of kill) n += k ? 1 : 0; const o = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) if (lab[i] >= 0 && kill[lab[i]]) o[i] = 1; return { mask: o, n };
}
/** 벽 없이 바깥과 맞닿은 바닥 가장자리에 th(칸) 두께의 벽 자리를 찾는다 */
export function openEdges(g, w, h, th) {
  const o = new Uint8Array(w * h); let front = []; const A = [1, -1, w, -w], B = [...A, w + 1, w - 1, -w + 1, -w - 1];
  const spread = (i, D) => { const x = i % w; for (const d of D) { const j = i + d; if (j < 0 || j >= g.length || Math.abs(j % w - x) > 1) continue; if (g[j] === OUT && !o[j]) { o[j] = 1; nx.push(j); } } }; let nx = [];
  for (let i = 0; i < g.length; i++) if (g[i] === FREE) spread(i, A); front = nx; for (let k = 1; k < th; k++) { nx = []; for (const i of front) spread(i, B); front = nx; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x < th || y < th || x >= w - th || y >= h - th) && g[y * w + x] === FREE) o[y * w + x] = 1; return o; // 지도 끝에 닿은 바닥은 바깥에 벽을 둘 자리가 없어 안쪽을 쓴다
}
/** 건물이 지도에서 얼마나 비스듬히 놓였는지(rad, -45°~45°). 0.2°보다 작으면 0 */
export function tilt(g, w, h, res) { const P = []; for (let i = 0; i < g.length; i++) if (g[i] === WALL) P.push((i % w) * res, ((i / w) | 0) * res, 0); if (P.length < 300) return 0; const a = alignAngle(P, () => true); return Math.abs(a) < 0.0035 ? 0 : a; }
/** 들쭉날쭉한 테두리를 가로·세로로 반듯하게 편다. 넓이가 변하지 않는 자리에 선을 놓고, jog(칸)보다 얕은 턱은 없앤다. 긴 빗변은 그대로 둔다 */
export function squareUp(P, tol, jog, diag) {
  const n = P.length; if (n < 4) return P;
  let far = 0, fd = 0; for (let i = 1; i < n; i++) { const d = (P[i][0] - P[0][0]) ** 2 + (P[i][1] - P[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const at = i => P[i % n], K = [0, far], st = [[0, far], [far, n]]; while (st.length) { const [a, b] = st.pop(), A = at(a), B = at(b), dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; let m = tol, k = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((P[i][0] - A[0]) * dy - (P[i][1] - A[1]) * dx) / l; if (d > m) { m = d; k = i; } } if (k >= 0) { K.push(k); st.push([a, k], [k, b]); } } K.sort((a, b) => a - b);
  let E = K.map((a, q) => {
    const b = q + 1 < K.length ? K[q + 1] : n + K[0], A = at(a), B = at(b), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy), far = 1.4 * jog, t = Math.abs(dy) <= Math.min(0.45 * Math.abs(dx), far) ? 0 : Math.abs(dx) <= Math.min(0.45 * Math.abs(dy), far) ? 1 : 2; if (t === 2) return { t, A, B, L };
    let s = 0; for (let i = a; i < b; i++) { const p = at(i), r = at(i + 1); s += (r[t] - p[t]) * (p[1 - t] + r[1 - t]) / 2; } const D = t ? dy : dx; return { t, A, B, L: Math.abs(D), d: Math.sign(D), c: s / D };
  }).filter(e => e.t < 2 || e.L >= diag);
  const join = (p, q) => ({ t: p.t, d: p.d, A: p.A, B: q.B, L: p.L + q.L, c: (p.c * p.L + q.c * q.L) / (p.L + q.L) });
  for (let go = true, it = 0; go && it < 4000 && E.length > 2; it++) { go = false;
    for (let i = 0; i < E.length; i++) { const j = (i + 1) % E.length, p = E[i], q = E[j]; if (p.t === 2 || p.t !== q.t) continue;
      if (p.d === q.d && Math.abs(p.c - q.c) < jog) { E[i] = join(p, q); E.splice(j, 1); } else { const t = 1 - p.t, c = (p.B[p.t] + q.A[p.t]) / 2; E.splice(i + 1, 0, { t, A: p.B, B: q.A, L: Math.abs(p.c - q.c), d: Math.sign(q.c - p.c) || 1, c }); } go = true; break; }
    if (go) continue; let b = -1, bl = jog; for (let i = 0; i < E.length; i++) { const p = E[(i + E.length - 1) % E.length], e = E[i], q = E[(i + 1) % E.length]; if (e.t === 2 || p.t !== 1 - e.t || q.t !== p.t || p === q || p.d !== q.d) continue; const l = Math.abs(p.c - q.c); if (l < bl) { bl = l; b = i; } }
    if (b >= 0 && E.length > 4) { const N = E.length, a = (b + N - 1) % N, c = (b + 1) % N; E[a] = join(E[a], E[c]); E = E.filter((_, k) => k !== b && k !== c); go = true; } }
  if (E.length < 3) return null;
  const V = E.flatMap((e, i) => { const q = E[(i + 1) % E.length]; if (e.t === 2 && q.t === 2) return [e.B];
    const on = (d, o, s) => { const k = (o.c - d.A[1 - o.t]) / (d.B[1 - o.t] - d.A[1 - o.t]), v = d.A[o.t] + k * (d.B[o.t] - d.A[o.t]), w = o.t ? [o.c, v] : [v, o.c], f = o.t ? [o.c, s[1]] : [s[0], o.c]; return Number.isFinite(v) && Math.hypot(w[0] - s[0], w[1] - s[1]) < 1.5 * jog ? [w] : d === e ? [s, f] : [f, s]; }; // 거의 나란한 두 선은 만나는 점이 멀리 있으므로 이음매에서 잇는다
    if (e.t === 2) return on(e, q, e.B); if (q.t === 2) return on(q, e, q.A); return [e.t ? [e.c, q.c] : [q.c, e.c]]; });
  const area = L => { let a = 0; for (let i = 0; i < L.length; i++) { const p = L[i], q = L[(i + 1) % L.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }, a0 = area(P), a1 = area(V); return Math.sign(a0) === Math.sign(a1) && Math.abs(a1 - a0) < 0.3 * Math.abs(a0) + jog * jog ? V : null;
}
/** 고른 네모 안의 벽을 반듯하게 편다. 바닥의 테두리를 펴고 그 둘레에 벽을 새로 두르므로 벽이 끊기지 않는다. 원래 벽이 없던 열린 곳은 열린 채로 둔다 */
export function straighten(g, w, h, res, s, thick, turn = 0) {
  const tc = Math.cos(turn), ts = Math.sin(turn), spin = (L, a) => turn ? L.map(([x, y]) => [x * tc + a * y * ts, y * tc - a * x * ts]) : L; // 건물이 비스듬히 놓인 지도는 돌려서 펴고 되돌린다
  const pad = Math.round(2 / res), X0 = Math.max(0, s.x0 - pad), Y0 = Math.max(0, s.y0 - pad), W = Math.min(w, s.x1 + pad) - X0, H = Math.min(h, s.y1 + pad) - Y0, N = W * H, f = new Uint8Array(N), m = new Uint8Array(N), o = g.slice(), th = Math.max(2, Math.round(thick / res)), gi = i => ((i / W | 0) + Y0) * w + i % W + X0;
  for (let i = 0; i < N; i++) { const v = g[gi(i)]; if (v === FREE) f[i] = 1; else if (v === WALL) m[i] = 1; }
  // 테두리를 펴서 다시 채운다
  const nf = new Uint8Array(N), tol = 0.22 / res, big = 0.5 / res, rows = Array.from({ length: H }, () => []); let n = 0;
  for (const L of outlines(f, W, H, 0)) { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [x, y] of L) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } const U = Math.max(b - a, d - c) >= big ? squareUp(spin(L, 1), tol, 0.3 / res, 1.4 / res) : null, V = U ? spin(U, -1) : L; if (U) n++;
    for (let i = 0; i < V.length; i++) { const p = V[i], q = V[(i + 1) % V.length]; if (p[1] === q[1]) continue; const lo = Math.max(0, Math.ceil(Math.min(p[1], q[1]) - 0.5)), hi = Math.min(H, Math.ceil(Math.max(p[1], q[1]) - 0.5)); for (let y = lo; y < hi; y++) rows[y].push(p[0] + (y + 0.5 - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); } }
  for (let y = 0; y < H; y++) { const R = rows[y].sort((a, b) => a - b); for (let k = 0; k + 1 < R.length; k += 2) for (let x = Math.max(0, Math.ceil(R[k] - 0.5)); x < Math.min(W, Math.ceil(R[k + 1] - 0.5)); x++) nf[y * W + x] = 1; }
  // 바닥 둘레 th칸 가운데 원래 벽이 가까이 있던 곳에 벽을 두른다
  const near = boxDilate(m, W, H, Math.round(0.35 / res)), ring = boxDilate(nf, W, H, th), t = new Uint8Array(N), hole = new Uint8Array(N); for (let i = 0; i < N; i++) hole[i] = nf[i] ? 0 : 1;
  const I = components(hole, W, H), isle = I.list.map(q => q.x0 > 0 && q.y0 > 0 && q.x1 < W - 1 && q.y1 < H - 1 && q.n * res * res < 6); // 기둥처럼 바닥에 둘러싸인 곳은 네 면을 모두 막는다
  for (let i = 0; i < N; i++) t[i] = nf[i] ? FREE : ring[i] && (near[i] || isle[I.lab[i]]) ? WALL : OUT;
  // 벽 속에 갇힌 빈틈은 벽으로 메운다
  const gap = new Uint8Array(N); for (let i = 0; i < N; i++) if (t[i] === OUT) gap[i] = 1; const c = components(gap, W, H), real = new Uint8Array(c.list.length); for (let i = 0; i < N; i++) { const l = c.lab[i]; if (l >= 0 && (g[gi(i)] === OUT && !near[i])) real[l] = 1; } c.list.forEach((q, l) => { if (!q.x0 || !q.y0 || q.x1 === W - 1 || q.y1 === H - 1 || q.n * res * res > 0.6) real[l] = 1; }); for (let i = 0; i < N; i++) if (gap[i] && !real[c.lab[i]]) t[i] = WALL;
  for (let i = 0; i < N; i++) { const x = i % W + X0, y = (i / W | 0) + Y0; if (x >= s.x0 && x < s.x1 && y >= s.y0 && y < s.y1) o[gi(i)] = t[i] === FREE && g[gi(i)] === WALL && (x < th || y < th || x >= w - th || y >= h - th) ? WALL : t[i]; } return { grid: o, n };
}

// ---- 그리기 ----
/** 두 점을 잇는 벽이 지나는 칸. 좌표와 두께는 칸 단위, 끝은 두께의 반만큼 나와서 모서리가 맞물린다 */
export function lineCells(w, h, x0, y0, x1, y1, th) {
  const out = [], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(th)), put = (ax, ay, bx, by) => { for (let y = Math.max(0, ay); y < Math.min(h, by); y++) for (let x = Math.max(0, ax); x < Math.min(w, bx); x++) out.push(y * w + x); };
  if (Math.abs(y1 - y0) < 0.01 || Math.abs(x1 - x0) < 0.01) { const lie = Math.abs(x1 - x0) >= Math.abs(y1 - y0), m = lie ? y0 : x0, s = Math.round(m - n / 2), a = Math.round(Math.min(lie ? x0 : y0, lie ? x1 : y1) - n / 2), b = Math.round(Math.max(lie ? x0 : y0, lie ? x1 : y1) + n / 2); lie ? put(a, s, b, s + n) : put(s, a, s + n, b); return out; }
  const ux = (x1 - x0) / L, uy = (y1 - y0) / L, r = th / 2, R = r + 1; for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - R)); y <= Math.min(h - 1, Math.ceil(Math.max(y0, y1) + R)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - R)); x <= Math.min(w - 1, Math.ceil(Math.max(x0, x1) + R)); x++) { const px = x + 0.5 - x0, py = y + 0.5 - y0, t = px * ux + py * uy, e = Math.abs(py * ux - px * uy); if (t >= -r && t <= L + r && e <= r + 0.01) out.push(y * w + x); } return out;
}
/** 둥근 붓이 (x0,y0)에서 (x1,y1)까지 지나간 칸 */
export function strokeCells(w, h, x0, y0, x1, y1, r) {
  const out = [], dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9, q = Math.max(0.5, r); for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - q)); y <= Math.min(h - 1, Math.floor(Math.max(y0, y1) + q)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - q)); x <= Math.min(w - 1, Math.floor(Math.max(x0, x1) + q)); x++) { const px = x + 0.5 - x0, py = y + 0.5 - y0, t = Math.max(0, Math.min(1, (px * dx + py * dy) / L2)); if (Math.hypot(px - t * dx, py - t * dy) <= q) out.push(y * w + x); } if (!out.length) { const x = Math.floor(x1), y = Math.floor(y1); if (x >= 0 && y >= 0 && x < w && y < h) out.push(y * w + x); } return out;
}

// ---- 고친 칸 저장: [값][길이 varint] 를 이어 쓴다 ----
export function packEdits(ov) { const o = []; for (let i = 0; i < ov.length;) { const v = ov[i]; let j = i + 1; while (j < ov.length && ov[j] === v) j++; let n = j - i; o.push(v); while (n > 127) { o.push(n & 127 | 128); n >>>= 7; } o.push(n); i = j; } let s = ''; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.slice(i, i + 8192)); return btoa(s); }
export function unpackEdits(s, N) { const b = atob(s), ov = new Uint8Array(N).fill(KEEP); let p = 0, i = 0; while (p < b.length && i < N) { const v = b.charCodeAt(p++); let n = 0, k = 0, c; do { c = b.charCodeAt(p++); n |= (c & 127) << k; k += 7; } while (c & 128); if (v !== KEEP) ov.fill(v, i, Math.min(N, i + n)); i += n; } return ov; }

// ---- 로봇 지도 파일(PGM + YAML) ----
const enc = new TextEncoder(), dec = new TextDecoder('latin1');
const YAML = (name, res, ox, oy, extra = '') => `${extra}image: ${name}.pgm\nmode: trinary\nresolution: ${res}\norigin: [${ox.toFixed(3)}, ${oy.toFixed(3)}, 0.0]\nnegate: 0\noccupied_thresh: 0.65\nfree_thresh: 0.19\n`;
/** 칸 지도 → PGM + YAML. 도면을 반듯하게 돌렸던 각도를 되돌려 원래 지도 좌표로 저장한다 */
export function gridPGM(g, { w, h, res, u0, v0, angle }, name, edited) {
  const b = bounds(g, w, h), c = Math.cos(angle), s = Math.sin(angle), P = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(([x, y]) => { const u = u0 + x * res, v = v0 + y * res; return [u * c - v * s, u * s + v * c]; });
  const ox = Math.floor(Math.min(...P.map(a => a[0])) - 1), oy = Math.floor(Math.min(...P.map(a => a[1])) - 1), W = Math.ceil((Math.max(...P.map(a => a[0])) + 1 - ox) / res), H = Math.ceil((Math.max(...P.map(a => a[1])) + 1 - oy) / res);
  const head = enc.encode(`P5\n# ${name} ${res} m/cell${edited ? ', edited by hand' : ''}\n${W} ${H}\n255\n`), out = new Uint8Array(head.length + W * H); out.set(head); out.fill(PIX[OUT], head.length);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const X = ox + (i + 0.5) * res, Y = oy + (j + 0.5) * res, x = Math.floor((X * c + Y * s - u0) / res), y = Math.floor((-X * s + Y * c - v0) / res); if (x < 0 || y < 0 || x >= w || y >= h) continue; const v = g[y * w + x]; if (v) out[head.length + (H - 1 - j) * W + i] = PIX[v]; }
  return { pgm: out, W, H, yaml: YAML(name, res, ox, oy, edited ? '# edited by hand, go2-3d-mapping\n' : '') };
}

/** PGM(P5, P2) 읽기 → { w, h, px }. px는 0~255, 위쪽 줄부터 */
export function readPGM(b) {
  let p = 0; const word = () => { for (;;) { while (p < b.length && b[p] <= 32) p++; if (b[p] !== 35) break; while (p < b.length && b[p] !== 10) p++; } const s = p; while (p < b.length && b[p] > 32) p++; return dec.decode(b.subarray(s, p)); };
  const k = word(); if (k !== 'P5' && k !== 'P2') throw Error('PGM 파일이 아닙니다. P5 또는 P2 형식만 열 수 있습니다.'); const w = +word(), h = +word(), mx = +word(), N = w * h; if (!(w > 0 && h > 0 && mx > 0)) throw Error('PGM 머리글을 읽지 못했습니다'); const px = new Uint8Array(N);
  if (k === 'P2') for (let i = 0; i < N; i++) px[i] = Math.round(+word() * 255 / mx); else { p++; const two = mx > 255; if (b.length - p < N * (two ? 2 : 1)) throw Error('PGM 파일이 중간에 끊겨 있습니다'); for (let i = 0; i < N; i++) { const v = two ? b[p + 2 * i] << 8 | b[p + 2 * i + 1] : b[p + i]; px[i] = mx === 255 ? v : Math.round(v * 255 / mx); } }
  return { w, h, px };
}
/** map_server용 YAML에서 필요한 값만 읽는다 */
export function readYAML(t) {
  const v = k => { const m = new RegExp(`^\\s*${k}\\s*:\\s*(.+?)\\s*(#.*)?$`, 'm').exec(t); return m ? m[1].replace(/^['"]|['"]$/g, '') : null; }, n = (k, d) => { const x = parseFloat(v(k)); return Number.isFinite(x) ? x : d; };
  let o = (v('origin') || '').replace(/[[\]]/g, '').split(',').map(Number); if (o.length < 2 || o.some(x => !Number.isFinite(x))) o = [...t.matchAll(/^\s*-\s*([-+.\deE]+)\s*$/gm)].map(m => +m[1]); if (o.length < 2) o = [0, 0, 0];
  return { res: n('resolution', 0.05), origin: o, negate: /^(1|true)$/i.test(v('negate') || '0'), occ: n('occupied_thresh', 0.65), free: n('free_thresh', 0.196), image: v('image'), text: t };
}
/** 읽은 그림 → 칸 지도. map_server와 같은 규칙이되, 205는 언제나 모르는 곳으로 본다 */
export function fromPixels({ w, h, px }, y) { const g = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = px[(h - 1 - j) * w + i], v = y.negate ? 255 - r : r, p = (255 - v) / 255; g[j * w + i] = v === 205 ? OUT : p > y.occ ? WALL : p < y.free ? FREE : OUT; } return g; }
/** 열었던 PGM에 고친 칸만 덮어써서 돌려준다. 크기와 원점, 건드리지 않은 칸의 값은 그대로 */
export function patchPGM(src, y, g0, g, name) {
  const { w, h, px } = src, head = enc.encode(`P5\n# ${name} ${y.res} m/cell, edited by hand\n${w} ${h}\n255\n`), out = new Uint8Array(head.length + w * h); out.set(head); let gray = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = (h - 1 - j) * w + i, k = j * w + i; let v = px[a]; if (g[k] !== g0[k]) v = y.negate ? 255 - PIX[g[k]] : PIX[g[k]]; if (v === (y.negate ? 50 : 205)) gray++; out[head.length + a] = v; }
  let t = y.text ? (/^\s*image\s*:/m.test(y.text) ? y.text.replace(/^(\s*image\s*:).*$/m, `$1 ${name}.pgm`) : `image: ${name}.pgm\n${y.text}`) : YAML(name, y.res, y.origin[0], y.origin[1]);
  // free_thresh가 0.196보다 크면 map_server가 205(모르는 곳)를 빈 바닥으로 읽는다
  if (gray && y.free > 0.1961) t = t.replace(/^(\s*free_thresh\s*:).*$/m, `$1 0.196  # was ${y.free}; keeps 205 (unknown) from being read as free`);
  return { pgm: out, W: w, H: h, yaml: t.endsWith('\n') ? t : t + '\n' };
}
