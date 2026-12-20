// 3D 점 지도 → 2D 도면 변환
// 브라우저와 Node에서 똑같이 동작하는 순수 계산 모듈입니다. 화면 코드는 들어 있지 않습니다.
//
//  1) alignAngle    벽이 가로·세로로 놓이도록 건물 방향을 찾는다
//  2) floorSurface  바닥 높이를 2 m 타일마다 따라가며 추정한다 (긴 복도에서 생긴 기울기 보정)
//  3) buildColumns  바닥에서 잰 높이를 10 cm 층으로 나눠, 칸마다 32비트로 기록한다
//  4) makePlan      높이 구간을 잘라 벽 칸을 고르고, 잡음을 지우고, 실내 영역과 벽 선분을 만든다

export const SLAB = 0.1;      // 높이 한 층의 두께(m)
export const SLAB0 = -0.2;    // 0번 층의 시작 높이(바닥 기준, m)

const popcount = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

/** 벽이 가장 많이 겹쳐 보이는 방향을 찾는다. 반환값(rad)만큼 -회전하면 벽이 축에 맞는다. */
export function alignAngle(p, inBand) {
  const pick = [];
  const n = p.length / 3, step = Math.max(1, Math.floor(n / 400000));
  for (let i = 0; i < n; i += step) if (inBand(i)) pick.push(p[3 * i], p[3 * i + 1]);
  const m = Math.min(pick.length / 2, 60000), s2 = Math.max(1, Math.floor(pick.length / 2 / m));
  const B = 4096, hu = new Float64Array(B), hv = new Float64Array(B);
  const score = a => {
    hu.fill(0); hv.fill(0);
    const c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < pick.length / 2; i += s2) {
      const x = pick[2 * i], y = pick[2 * i + 1];
      hu[((x * c + y * s) / 0.12 + 1e4 * B) % B | 0]++;
      hv[((-x * s + y * c) / 0.12 + 1e4 * B) % B | 0]++;
    }
    let t = 0; for (let i = 0; i < B; i++) t += hu[i] * hu[i] + hv[i] * hv[i];
    return t;
  };
  let best = 0, bs = -1;
  for (let d = -45; d < 45; d += 1) { const v = score(d * Math.PI / 180); if (v > bs) { bs = v; best = d; } }
  for (const st of [0.25, 0.05]) { const c = best; for (let k = -5; k <= 5; k++) { const d = c + k * st, v = score(d * Math.PI / 180); if (v > bs) { bs = v; best = d; } } }
  return best * Math.PI / 180;
}

/** 높이 5 cm마다 "그 높이에서 점이 차지하는 넓이"를 센다. 바닥·천장은 넓고 벽은 좁아서, 점 개수보다 바닥을 훨씬 잘 구별한다. */
function coverage(p, zlo, NB, tile) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const n = p.length / 3, c = 0.25, bin = 0.05;
  for (let i = 0; i < n; i++) { const x = p[3 * i], y = p[3 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const k = Math.round(tile / c), W = Math.floor((x1 - x0) / tile) + 1, H = Math.floor((y1 - y0) / tile) + 1, w = W * k, words = Math.ceil(NB / 32);
  const seen = new Uint32Array(w * H * k * words), hist = new Uint16Array(W * H * NB), all = new Float64Array(NB);
  for (let i = 0; i < n; i++) {
    const b = Math.floor((p[3 * i + 2] - zlo) / bin); if (b < 0 || b >= NB) continue;
    const x = Math.min(w - 1, Math.floor((p[3 * i] - x0) / c)), y = Math.min(H * k - 1, Math.floor((p[3 * i + 1] - y0) / c)), q = (y * w + x) * words + (b >> 5), bit = 1 << (b & 31);
    if (seen[q] & bit) continue; seen[q] |= bit; hist[(((y / k) | 0) * W + ((x / k) | 0)) * NB + b]++; all[b]++;
  }
  return { x0, y0, W, H, hist, all };
}

/** 전체 바닥 높이: 넓이가 넓은 층 가운데 가장 낮은 것 */
export function globalFloor(p) {
  const n = p.length / 3, step = Math.max(1, Math.floor(n / 300000)), z = []; for (let i = 0; i < n; i += step) z.push(p[3 * i + 2]);
  const s = Float32Array.from(z).sort(), lo = s[(s.length * 0.002) | 0] - 0.1, hi = s[(s.length * 0.998) | 0], N = Math.min(640, Math.ceil((hi - lo) / 0.05) + 3);
  const h = coverage(p, lo, N, 2).all, g = h.map((_, i) => ((h[i - 1] || 0) + h[i] * 2 + (h[i + 1] || 0)) / 4), mx = Math.max(...g);
  for (let i = 1; i < N - 1; i++) if (g[i] >= 0.4 * mx && g[i] >= g[i - 1] && g[i] >= g[i + 1]) return lo + (i + 0.5) * 0.05;
  return lo;
}

/** 바닥 면: 확실한 타일에서 시작해 이웃 타일로 번지며 20 cm 이내로 이어지는 바닥만 따라간다(계단·가구는 무시) */
export function floorSurface(p, f0, tile = 2) {
  const NB = 80, bin = 0.05, zlo = f0 - 2.2, { x0, y0, W, H, hist } = coverage(p, zlo, NB, tile);
  const near = (c, z, r = 4) => { // 이웃 높이 근처에서 가장 넓은 층
    const m = Math.floor((z - zlo) / bin); let bv = 0, bi = -1;
    for (let k = Math.max(1, m - r); k <= Math.min(NB - 2, m + r); k++) { const v = hist[c * NB + k - 1] + 2 * hist[c * NB + k] + hist[c * NB + k + 1]; if (v > bv) { bv = v; bi = k; } }
    if (bi < 0) return null; const a = hist[c * NB + bi - 1], b = hist[c * NB + bi], d = hist[c * NB + bi + 1]; return { z: zlo + (bi + 0.5 + (d - a) / Math.max(1, a + b + d)) * bin, v: bv };
  };
  const F = new Float32Array(W * H).fill(NaN), sure = new Uint8Array(W * H), seeds = [];
  for (let c = 0; c < W * H; c++) { const r = near(c, f0, 3); if (r) seeds.push([r.v, c, r.z]); }
  seeds.sort((a, b) => b[0] - a[0]);
  if (!seeds.length) { F.fill(f0); return { x0, y0, W, H, tile, F }; }
  // 넓이가 큰(믿을 만한) 타일부터 번지게 하는 우선순위 탐색
  const heap = []; const push = e => { heap.push(e); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] >= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let a = 2 * i + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] > heap[a][0]) a++; if (heap[i][0] >= heap[a][0]) break; [heap[i], heap[a]] = [heap[a], heap[i]]; i = a; } } return t; };
  push([1e9, seeds[0][1], seeds[0][2], 1]);
  while (heap.length) {
    const [, c, z, ok] = pop(); if (!Number.isNaN(F[c])) continue; F[c] = z; sure[c] = ok;
    const cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const d = y * W + x; if (!Number.isNaN(F[d])) continue; const r = near(d, z); push(r && r.v >= 24 ? [r.v, d, r.z, 1] : [(r?.v || 0) * 0.01, d, z, 0]); }
  }
  const G = F.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = x + i, b = y + j; if (a >= 0 && b >= 0 && a < W && b < H && Math.abs(F[b * W + a] - F[y * W + x]) < 0.25) { const w = (i || j ? 1 : 3) * (sure[b * W + a] ? 1 : 0.05); s += F[b * W + a] * w; k += w; } } G[y * W + x] = s / k; }
  return { x0, y0, W, H, tile, F: G };
}
export function floorAt(f, x, y) { // 타일 사이를 매끄럽게 보간
  const u = (x - f.x0) / f.tile - 0.5, v = (y - f.y0) / f.tile - 0.5;
  const cl = (a, m) => a < 0 ? 0 : a > m ? m : a;
  const a = cl(Math.floor(u), f.W - 1), b = cl(Math.floor(v), f.H - 1), a1 = cl(a + 1, f.W - 1), b1 = cl(b + 1, f.H - 1), s = cl(u - a, 1), t = cl(v - b, 1);
  return (f.F[b * f.W + a] * (1 - s) + f.F[b * f.W + a1] * s) * (1 - t) + (f.F[b1 * f.W + a] * (1 - s) + f.F[b1 * f.W + a1] * s) * t;
}

/** 점 배열(x,y,z 반복, m) → 칸마다 높이 층 32비트. angle만큼 돌려 건물을 가로로 눕힌다. */
export function buildColumns(p, { res = 0.05, angle = null, flatFloor = null } = {}) {
  // flatFloor: 바닥이 거의 안 찍힌 지도에서 바닥 높이를 직접 줄 때 사용(m)
  const n = p.length / 3, f0 = flatFloor ?? globalFloor(p), floor = flatFloor === null ? floorSurface(p, f0) : null, h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = p[3 * i + 2] - (floor ? floorAt(floor, p[3 * i], p[3 * i + 1]) : f0);
  if (angle === null) {
    angle = alignAngle(p, i => h[i] > 0.6 && h[i] < 1.8);
  }
  const ext = a => { const c = Math.cos(a), s = Math.sin(a), U = [], V = []; const st = Math.max(1, (n / 200000) | 0); for (let i = 0; i < n; i += st) if (h[i] > 0.3 && h[i] < 2) { U.push(p[3 * i] * c + p[3 * i + 1] * s); V.push(-p[3 * i] * s + p[3 * i + 1] * c); } const q = (A, t) => { A.sort((x, y) => x - y); return A[(A.length * t) | 0]; }; return [q(U, 0.002) - 1, q(U, 0.998) + 1, q(V, 0.002) - 1, q(V, 0.998) + 1]; };
  let e = ext(angle); if (e[3] - e[2] > e[1] - e[0]) { angle += Math.PI / 2; e = ext(angle); }
  const c = Math.cos(angle), s = Math.sin(angle), u0 = e[0], v0 = e[2], w = Math.ceil((e[1] - u0) / res), hh = Math.ceil((e[3] - v0) / res);
  const mask = new Uint32Array(w * hh);
  for (let i = 0; i < n; i++) {
    const k = Math.floor((h[i] - SLAB0) / SLAB); if (k < 0 || k > 31) continue;
    const x = ((p[3 * i] * c + p[3 * i + 1] * s - u0) / res) | 0, y = ((-p[3 * i] * s + p[3 * i + 1] * c - v0) / res) | 0;
    if (x < 0 || y < 0 || x >= w || y >= hh) continue;
    mask[y * w + x] = (mask[y * w + x] | (1 << k)) >>> 0;
  }
  return { w, h: hh, res, u0, v0, angle, floor: f0, mask };
}

// ---- 칸 그림 도구 ----
function boxDilate(m, w, h, r) { // 정사각형 팽창, 누적합으로 O(N)
  const t = new Uint8Array(w * h), o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let c = 0; const b = y * w; for (let x = 0; x < Math.min(r, w); x++) c += m[b + x]; for (let x = 0; x < w; x++) { if (x + r < w) c += m[b + x + r]; if (x - r - 1 >= 0) c -= m[b + x - r - 1]; t[b + x] = c > 0 ? 1 : 0; } }
  for (let x = 0; x < w; x++) { let c = 0; for (let y = 0; y < Math.min(r, h); y++) c += t[y * w + x]; for (let y = 0; y < h; y++) { if (y + r < h) c += t[(y + r) * w + x]; if (y - r - 1 >= 0) c -= t[(y - r - 1) * w + x]; o[y * w + x] = c > 0 ? 1 : 0; } }
  return o;
}
const inv = m => { const o = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) o[i] = m[i] ? 0 : 1; return o; };
const erode = (m, w, h, r) => inv(boxDilate(inv(m), w, h, r));
const close = (m, w, h, r) => erode(boxDilate(m, w, h, r), w, h, r);
const open = (m, w, h, r) => boxDilate(erode(m, w, h, r), w, h, r);

export function components(m, w, h) {
  const lab = new Int32Array(w * h).fill(-1), list = [], st = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (!m[s] || lab[s] >= 0) continue;
    const id = list.length, c = { n: 0, x0: w, y0: h, x1: 0, y1: 0 }; let t = 0; st[t++] = s; lab[s] = id;
    while (t) { const i = st[--t], x = i % w, y = (i / w) | 0; c.n++; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= w || b >= h) continue; const j = b * w + a; if (m[j] && lab[j] < 0) { lab[j] = id; st[t++] = j; } } }
    list.push(c);
  }
  return { lab, list };
}

const bandMask = (lo, hi) => { let b = 0; for (let k = 0; k < 32; k++) { const a = SLAB0 + k * SLAB; if (a >= lo - 1e-6 && a + SLAB <= hi + 1e-6) b |= 1 << k; } return b >>> 0; };

/** 가로·세로로 곧은 벽을 긴 것부터 하나씩 뽑는다. 남은 칸은 그대로 돌려준다. */
export function straightWalls(m, w, h, res, minLen = 0.8, gap = 0.35) {
  const left = m.slice(), out = [], L = Math.round(minLen / res), G = Math.round(gap / res), maxT = Math.round(0.45 / res);
  const run = (horiz) => {
    const N = horiz ? h : w, M = horiz ? w : h, at = (a, b) => horiz ? a * w + b : b * w + a; // a: 줄 번호, b: 줄을 따라가는 위치
    const hit = (a, b) => left[at(a, b)] || (a > 0 && left[at(a - 1, b)]) || (a < N - 1 && left[at(a + 1, b)]);
    const best = a => { let s = -1, last = -1, cnt = 0, r = null; for (let b = 0; b <= M; b++) { const v = b < M && hit(a, b); if (v) { if (s < 0) { s = b; cnt = 0; } last = b; cnt++; } else if (s >= 0 && (b === M || b - last > G)) { const len = last - s + 1; if (len >= L && cnt >= 0.6 * len && (!r || cnt > r.cnt)) r = { a, s, e: last, cnt }; s = -1; } } return r; };
    return { N, at, best, rows: Array.from({ length: N }, (_, a) => best(a)) };
  };
  const D = [run(true), run(false)];
  for (let it = 0; it < 4000; it++) {
    let b = null, d = 0; for (let k = 0; k < 2; k++) for (const r of D[k].rows) if (r && (!b || r.cnt > b.cnt)) { b = r; d = k; }
    if (!b) break;
    const { N, at } = D[d]; let a0 = b.a, a1 = b.a, sw = 0, sa = 0; const len = b.e - b.s + 1;
    const cnt = a => { let c = 0; for (let t = b.s; t <= b.e; t++) c += left[at(a, t)]; return c; };
    const core = Math.max(cnt(b.a), b.a > 0 ? cnt(b.a - 1) : 0, b.a < N - 1 ? cnt(b.a + 1) : 0);
    while (a0 > 0 && b.a - a0 < maxT && cnt(a0 - 1) > 0.3 * core) a0--; while (a1 < N - 1 && a1 - b.a < maxT && cnt(a1 + 1) > 0.3 * core) a1++;
    for (let a = a0; a <= a1; a++) { const c = cnt(a); sw += c; sa += c * (a + 0.5); }
    const mid = sw ? sa / sw : b.a + 0.5, th = Math.min(a1 - a0 + 1, maxT);
    out.push(d === 0 ? { dir: 'h', x0: b.s, x1: b.e + 1, y0: mid - th / 2, y1: mid + th / 2 } : { dir: 'v', y0: b.s, y1: b.e + 1, x0: mid - th / 2, x1: mid + th / 2 });
    const pa = Math.max(0, a0 - 2), pb = Math.min(N - 1, a1 + 2);
    for (let a = pa; a <= pb; a++) for (let t = b.s; t <= b.e; t++) left[at(a, t)] = 0;
    for (let a = Math.max(0, pa - 1); a <= Math.min(N - 1, pb + 1); a++) D[d].rows[a] = D[d].best(a);
    const O = D[1 - d]; for (let t = b.s; t <= b.e; t++) { const r = O.rows[t]; if (!r || (r.s <= pb + 1 && r.e >= pa - 1)) O.rows[t] = O.best(t); }
    for (const t of [b.s - 1, b.e + 1]) if (t >= 0 && t < O.N) O.rows[t] = O.best(t);
  }
  return { walls: out, rest: left };
}

/** 실내와 맞닿은 작은 빈칸만 실내로 메운다 */
function fillHoles(room, wall, w, h, lim) {
  const N = w * h, hol = inv(room); for (let i = 0; i < N; i++) if (wall[i]) hol[i] = 0;
  const c = components(hol, w, h), near = boxDilate(room, w, h, 1), touch = new Uint8Array(c.list.length), o = room.slice();
  for (let i = 0; i < N; i++) if (hol[i] && near[i]) touch[c.lab[i]] = 1;
  for (let i = 0; i < N; i++) if (hol[i] && touch[c.lab[i]] && c.list[c.lab[i]].n < lim) o[i] = 1;
  return o;
}

/** 벽 선분 다듬기: 실내 쪽 면을 기준으로 두께를 맞추고, 겹친 벽을 합치고, 모서리를 이어 붙인다 */
export function tidyWalls(walls, room, w, h, res, thick = 0.16) {
  const T = thick / res, at = (x, y) => x >= 0 && y >= 0 && x < w && y < h ? room[(y | 0) * w + (x | 0)] : 0;
  const S = walls.map(r => {
    const hz = r.dir === 'h', s = hz ? r.x0 : r.y0, e = hz ? r.x1 : r.y1, a = hz ? r.y0 : r.x0, b = hz ? r.y1 : r.x1; let lo = 0, hi = 0;
    for (let t = s + 1; t < e - 1; t += 2) for (const k of [2, 4, 6]) { lo += hz ? at(t, a - k) : at(a - k, t); hi += hz ? at(t, b + k) : at(b + k, t); }
    const tot = Math.max(1, ((e - s) / 2) * 3), th = Math.min(T, Math.max(b - a, 2)), mid = (a + b) / 2, L = lo / tot > 0.25, H = hi / tot > 0.25;
    const [p, q] = L && !H ? [a, a + th] : H && !L ? [b - th, b] : [mid - th / 2, mid + th / 2];
    return { hz, s, e, p, q, side: L && H ? 2 : L ? -1 : H ? 1 : 0 };
  });
  // 같은 방향으로 나란히 겹친 벽은 긴 쪽만 남긴다
  S.sort((a, b) => (b.e - b.s) - (a.e - a.s)); const K = [];
  for (const r of S) { const c = (r.p + r.q) / 2; if (!K.some(k => k.hz === r.hz && Math.abs((k.p + k.q) / 2 - c) < 0.4 / res && Math.min(k.e, r.e) - Math.max(k.s, r.s) > 0.7 * (r.e - r.s))) K.push(r); }
  // 직각으로 만나는 벽 끝을 모서리까지 늘이거나 줄인다
  const J = 0.5 / res; for (const r of K) for (const o of K) { if (o.hz === r.hz || r.q < o.s - J || r.p > o.e + J) continue; if (Math.abs(r.s - o.p) < J || Math.abs(r.s - o.q) < J) r.s = Math.min(o.p, r.s > o.q ? o.p : Math.max(r.s, o.p)); if (Math.abs(r.e - o.q) < J || Math.abs(r.e - o.p) < J) r.e = Math.max(o.q, r.e < o.p ? o.q : Math.min(r.e, o.q)); }
  return K.map(r => r.hz ? { x0: r.s, x1: r.e, y0: r.p, y1: r.q } : { x0: r.p, x1: r.q, y0: r.s, y1: r.e });
}

/**
 * 도면 만들기
 * lo, hi    바닥 기준 높이 구간(m)
 * fill      그 구간에서 세로로 얼마나 채워져야 벽으로 볼지(0~1)
 * speck     이보다 짧은 조각은 지운다(m)
 * inside    실내 바닥과 맞닿은 벽만 남길지
 * loose     방 한가운데 떠 있는 엉성한 조각(지나간 사람, 가구)을 지울지
 * straight  벽을 곧은 선분으로 정리할지
 */
export function makePlan(col, { lo = 0.5, hi = 1.8, fill = 0.4, speck = 0.6, inside = true, loose = true, straight = true } = {}) {
  const { w, h, res, mask } = col, N = w * h, band = bandMask(lo, hi), nb = Math.max(1, popcount(band)), need = Math.max(1, Math.ceil(fill * nb - 1e-9));
  const r = cm => Math.max(1, Math.round(cm / 100 / res));
  // 이웃 칸(3×3)까지 묶어 점 사이의 틈을 메운 다음, 세로로 몇 층이 찼는지 센다
  const raw = new Uint8Array(N), wall0 = new Uint8Array(N), flo = new Uint8Array(N), score = new Uint8Array(N), fb = bandMask(-0.2, 0.2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, m0 = mask[i]; if (m0 & fb) flo[i] = 1; if (m0 & band) raw[i] = 1; else continue;
    let m = m0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < w && b < h) m |= mask[b * w + a]; }
    score[i] = popcount((m & band) >>> 0); if (score[i] >= need) wall0[i] = 1;
  }
  const wall = close(wall0, w, h, r(8));
  // 실내: 바닥이 보인 칸을 이어 붙인 뒤, 가장 큰 덩어리와 그 바로 옆 방만 남긴다
  let room = close(flo, w, h, r(50)); for (let i = 0; i < N; i++) if (wall[i]) room[i] = 0;
  room = open(room, w, h, r(25));
  { const c = components(room, w, h); let b = -1, bn = 0; c.list.forEach((q, k) => { if (q.n > bn) { bn = q.n; b = k; } });
    const main = new Uint8Array(N); for (let i = 0; i < N; i++) main[i] = room[i] && c.lab[i] === b ? 1 : 0;
    const halo = boxDilate(main, w, h, r(90)), ok = new Uint8Array(c.list.length); for (let i = 0; i < N; i++) if (room[i] && halo[i] && c.list[c.lab[i]].n * res * res > 12) ok[c.lab[i]] = 1;
    for (let i = 0; i < N; i++) room[i] = room[i] && ok[c.lab[i]] ? 1 : 0; }
  room = fillHoles(room, wall, w, h, 4 / (res * res));
  if (inside) { const nr = boxDilate(room, w, h, r(35)); for (let i = 0; i < N; i++) if (!nr[i]) wall[i] = 0; }
  if (speck > 0 || loose) {
    const c = components(boxDilate(wall, w, h, 1), w, h), s = speck / res, K = c.list.length, sum = new Float64Array(K), cnt = new Float64Array(K), rim = new Float64Array(K), rin = new Float64Array(K);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x, l = c.lab[i]; if (l < 0) continue; if (wall[i]) { sum[l] += score[i] / nb; cnt[l]++; } for (const d of [2, -2, 2 * w, -2 * w]) if (c.lab[i + d] < 0) { rim[l]++; if (room[i + d]) rin[l]++; } }
    for (let i = 0; i < N; i++) if (wall[i]) { const l = c.lab[i], q = c.list[l], L = Math.max(q.x1 - q.x0, q.y1 - q.y0) - 1;
      if (L < s) wall[i] = 0; else if (loose && rin[l] > 0.85 * rim[l] && (sum[l] / cnt[l] < 0.8 || L * res > 2.5)) wall[i] = 0; }
    for (let i = 0; i < N; i++) if (wall0[i] && !wall[i]) room[i] = room[i] || 0;
  }
  let walls = [], rest = wall;
  if (straight) { const t = straightWalls(wall, w, h, res); walls = tidyWalls(t.walls, room, w, h, res); rest = t.rest; const c = components(rest, w, h), s = Math.max(0.3, speck * 0.7) / res; for (let i = 0; i < N; i++) if (rest[i]) { const q = c.list[c.lab[i]]; if (Math.max(q.x1 - q.x0, q.y1 - q.y0) + 1 < s) rest[i] = 0; } }
  // 지운 조각이 있던 자리는 다시 실내로 메운다
  room = fillHoles(room, wall, w, h, 4 / (res * res));
  let a = 0; for (let i = 0; i < N; i++) a += room[i];
  let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (wall[y * w + x] || room[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) { x0 = y0 = 0; x1 = w - 1; y1 = h - 1; }
  return { ...col, raw, wall, room, walls, rest, area: a * res * res, box: { x0, y0, x1: x1 + 1, y1: y1 + 1 }, opts: { lo, hi, fill, speck, inside, loose, straight } };
}

/** 칸 덩어리의 테두리를 따라가 다각형으로 만든다(직선 구간은 합치고 tol(칸)만큼 단순화) */
export function outlines(m, w, h, tol = 0.9) {
  const next = new Map(), key = (x, y) => y * (w + 1) + x, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x];
  const add = (a, b) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) {
    if (!on(x, y - 1)) add(key(x, y), key(x + 1, y)); if (!on(x + 1, y)) add(key(x + 1, y), key(x + 1, y + 1));
    if (!on(x, y + 1)) add(key(x + 1, y + 1), key(x, y + 1)); if (!on(x - 1, y)) add(key(x, y + 1), key(x, y));
  }
  const W = w + 1, loops = [];
  for (const [s] of next) { while (next.get(s)?.length) {
    const L = [s]; let c = next.get(s).pop(), prev = s;
    while (c !== s) { L.push(c); const o = next.get(c); if (!o || !o.length) break; let k = 0; if (o.length > 1) { const d = c - prev; const turn = e => { const a = [1, W, -1, -W], i = a.indexOf(d), j = a.indexOf(e); return (j - i + 4) % 4; }; k = o.findIndex(q => turn(q - c) === 1); if (k < 0) k = 0; } prev = c; c = o.splice(k, 1)[0]; }
    loops.push(simplify(L.map(k => [k % W, (k / W) | 0]), tol));
  } }
  return loops.filter(l => l.length >= 3);
}
function simplify(P, tol) {
  if (P.length < 4) return P;
  const keep = new Uint8Array(P.length); let far = 0, fd = 0; for (let i = 1; i < P.length; i++) { const d = (P[i][0] - P[0][0]) ** 2 + (P[i][1] - P[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  keep[0] = keep[far] = 1; const st = [[0, far], [far, P.length]], at = i => P[i % P.length];
  while (st.length) { const [a, b] = st.pop(), A = at(a), B = at(b), dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((P[i][0] - A[0]) * dy - (P[i][1] - A[1]) * dx) / l; if (d > m) { m = d; k = i; } } if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); } }
  return P.filter((_, i) => keep[i]);
}

// ---- 칸 지도 저장 형식(.col): 빈칸은 건너뛰고 [간격 varint][32비트] 를 이어 쓴다 ----
export function packColumns(c) {
  const o = []; let last = -1;
  for (let i = 0; i < c.mask.length; i++) { const m = c.mask[i]; if (!m) continue; let d = i - last; last = i; while (d > 127) { o.push(d & 127 | 128); d >>>= 7; } o.push(d, m & 255, m >>> 8 & 255, m >>> 16 & 255, m >>> 24); }
  return Uint8Array.from(o);
}
export function unpackColumns(bytes, meta) {
  const mask = new Uint32Array(meta.w * meta.h); let i = -1, p = 0;
  while (p < bytes.length) { let d = 0, s = 0, b; do { b = bytes[p++]; d |= (b & 127) << s; s += 7; } while (b & 128); i += d; mask[i] = (bytes[p] | bytes[p + 1] << 8 | bytes[p + 2] << 16 | bytes[p + 3] << 24) >>> 0; p += 4; }
  return { ...meta, mask };
}

// ---- 도면을 선으로: 벽과 실내를 도면 좌표(m, 왼쪽 아래가 0,0)의 다각형으로 ----
export function shapes(q) {
  const { res, box, w, h } = q, X = x => +((x - box.x0) * res).toFixed(3), Y = y => +((y - box.y0) * res).toFixed(3);
  const walls = q.walls.map(r => [[X(r.x0), Y(r.y0)], [X(r.x1), Y(r.y0)], [X(r.x1), Y(r.y1)], [X(r.x0), Y(r.y1)]]);
  const rest = outlines(q.rest, w, h, q.walls.length ? 1.2 : 0.6).map(l => l.map(([x, y]) => [X(x), Y(y)]));
  const room = outlines(q.room, w, h, 1.5).map(l => l.map(([x, y]) => [X(x), Y(y)]));
  return { W: +((box.x1 - box.x0) * res).toFixed(2), H: +((box.y1 - box.y0) * res).toFixed(2), walls, rest, room };
}
export const pathOf = (polys, H) => polys.map(l => 'M' + l.map(([x, y]) => `${+x.toFixed(2)} ${+(H - y).toFixed(2)}`).join('L') + 'Z').join('');

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const PAPER = { white: { bg: '#ffffff', room: '#e1ecee', wall: '#12343f', line: '#b9cbd0', ink: '#12343f' }, blue: { bg: '#12476b', room: '#1b5780', wall: '#ffffff', line: '#5f93b5', ink: '#e8f3fa' }, plain: { bg: '#ffffff', room: '#ffffff', wall: '#000000', line: '#cccccc', ink: '#000000' } };

/** 축척자와 제목이 들어간 SVG 도면. 1 단위 = 1 m */
export function toSVG(s, { title = '', note = '', paper = 'white', grid = true, pxPerM = 20 } = {}) {
  const c = PAPER[paper], m = 3, top = title ? 5.2 : m, bot = 5.4, W = Math.max(s.W + 2 * m, 34), H = s.H + top + bot, ox = (W - s.W) / 2, f = "font-family=\"'Wanted Sans Variable','Wanted Sans',Pretendard,'Noto Sans KR',sans-serif\"";
  let g = ''; if (grid) { for (let x = 0; x <= s.W + 0.01; x += 5) g += `M${x} 0V${s.H}`; for (let y = 0; y <= s.H + 0.01; y += 5) g += `M0 ${+(s.H - y).toFixed(2)}H${s.W}`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}" width="${Math.round(W * pxPerM)}" height="${Math.round(H * pxPerM)}"><title>${esc(title)}</title><rect width="100%" height="100%" fill="${c.bg}"/>` +
    (title ? `<text x="${m}" y="3" ${f} font-size="1.9" font-weight="700" fill="${c.ink}">${esc(title)}</text>` : '') +
    `<g transform="translate(${ox.toFixed(2)} ${top})"><path d="${pathOf(s.room, s.H)}" fill="${c.room}" fill-rule="evenodd"/><path d="${g}" stroke="${c.line}" stroke-width=".03" fill="none" opacity=".7"/><path d="${pathOf(s.rest, s.H)}" fill="${c.wall}" fill-rule="evenodd"/><path d="${pathOf(s.walls, s.H)}" fill="${c.wall}"/></g>` +
    `<g transform="translate(${m} ${(H - 2.4).toFixed(2)})" fill="${c.ink}"><rect width="5" height=".3"/><path d="M5 .03H10V.27H5Z" fill="none" stroke="${c.ink}" stroke-width=".06"/><text y="-.5" ${f} font-size=".9">0</text><text x="5" y="-.5" text-anchor="middle" ${f} font-size=".9">5</text><text x="10" y="-.5" text-anchor="middle" ${f} font-size=".9">10 m</text><text y="1.6" ${f} font-size=".75" opacity=".8">${esc(note)}</text></g></svg>`;
}

/** CAD용 DXF(R12). 단위는 미터, 벽은 WALL, 실내 경계는 ROOM 레이어 */
export function toDXF(s) {
  const pl = (l, layer) => `0\nPOLYLINE\n8\n${layer}\n66\n1\n70\n1\n` + l.map(([x, y]) => `0\nVERTEX\n8\n${layer}\n10\n${x}\n20\n${y}\n`).join('') + `0\nSEQEND\n8\n${layer}\n`;
  return `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n6\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n2\n0\nLAYER\n2\nWALL\n70\n0\n62\n7\n6\nCONTINUOUS\n0\nLAYER\n2\nROOM\n70\n0\n62\n4\n6\nCONTINUOUS\n0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n` + s.walls.concat(s.rest).map(l => pl(l, 'WALL')).join('') + s.room.map(l => pl(l, 'ROOM')).join('') + '0\nENDSEC\n0\nEOF\n';
}

/** ROS 2 Nav2용 PGM + YAML. 원래 지도 좌표계(회전 전)로 되돌려 저장하므로 기존 궤적·위치 추정 좌표와 맞는다. */
export function toPGM(q, name) {
  const { res, angle, u0, v0, w, h, box, wall, room } = q, c = Math.cos(angle), s = Math.sin(angle);
  const P = [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]].map(([x, y]) => { const u = u0 + x * res, v = v0 + y * res; return [u * c - v * s, u * s + v * c]; });
  const ox = Math.floor(Math.min(...P.map(a => a[0])) - 1), oy = Math.floor(Math.min(...P.map(a => a[1])) - 1), W = Math.ceil((Math.max(...P.map(a => a[0])) + 1 - ox) / res), H = Math.ceil((Math.max(...P.map(a => a[1])) + 1 - oy) / res);
  const head = new TextEncoder().encode(`P5\n# ${name} ${res} m/cell\n${W} ${H}\n255\n`), out = new Uint8Array(head.length + W * H); out.set(head); out.fill(205, head.length);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const X = ox + (i + 0.5) * res, Y = oy + (j + 0.5) * res, x = Math.floor((X * c + Y * s - u0) / res), y = Math.floor((-X * s + Y * c - v0) / res);
    if (x < 0 || y < 0 || x >= w || y >= h) continue; const k = y * w + x; if (wall[k]) out[head.length + (H - 1 - j) * W + i] = 0; else if (room[k]) out[head.length + (H - 1 - j) * W + i] = 254;
  }
  return { pgm: out, W, H, yaml: `image: ${name}.pgm\nmode: trinary\nresolution: ${res}\norigin: [${ox.toFixed(3)}, ${oy.toFixed(3)}, 0.0]\nnegate: 0\noccupied_thresh: 0.65\nfree_thresh: 0.19\n` };
}
