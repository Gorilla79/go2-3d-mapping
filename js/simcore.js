// 2차원 SLAM 시뮬레이션의 계산 부분 (화면 코드 없음)
//  발걸음만 : 발걸음(속도)과 회전 센서를 더해 가기만 한다
//  벽 맞추기: 예측한 위치에서 스캔을 지금까지의 지도에 맞춰 고친다 (FAST-LIO에서 착안한 반복 갱신)
//  되돌아보기: 키프레임 그래프를 두고, 지나온 곳을 알아보면 전체 경로를 다시 푼다 (LIO-SAM에서 착안한 그래프)
// 실제 FAST-LIO·LIO-SAM 코드가 아니라 원리를 보여 주는 교육용 모형입니다.

export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const mul = (a, b) => { const c = Math.cos(a[2]), s = Math.sin(a[2]); return [a[0] + c * b[0] - s * b[1], a[1] + s * b[0] + c * b[1], wrap(a[2] + b[2])]; };
export const between = (a, b) => { const c = Math.cos(a[2]), s = Math.sin(a[2]), x = b[0] - a[0], y = b[1] - a[1]; return [c * x + s * y, -s * x + c * y, wrap(b[2] - a[2])]; };

export function rng(seed) { let a = seed >>> 0; const u = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { u, n: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(6.283185307 * u()) }; }

/** 벽 격자 */
export class World {
  constructor(W, H, res = 0.05) { this.W = W; this.H = H; this.res = res; this.w = Math.ceil(W / res); this.h = Math.ceil(H / res); this.occ = new Uint8Array(this.w * this.h); this.slip = []; this.people = []; }
  solid(x, y) { const i = Math.floor(x / this.res), j = Math.floor(y / this.res); return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.occ[j * this.w + i]; }
  rect(x0, y0, x1, y1) { const r = this.res; for (let j = Math.max(0, Math.floor(y0 / r)); j < Math.min(this.h, Math.ceil(y1 / r)); j++) for (let i = Math.max(0, Math.floor(x0 / r)); i < Math.min(this.w, Math.ceil(x1 / r)); i++) this.occ[j * this.w + i] = 1; }
  /** 시각 t에 사람이 서 있는 곳: 두 점 사이를 오간다 */
  crowd(t) { return this.now = this.people.map(([x0, y0, x1, y1, v, o]) => { const L = Math.hypot(x1 - x0, y1 - y0), d = (t * v + o) % (2 * L), k = d < L ? d : 2 * L - d, s = d < L ? 1 : -1; return { x: x0 + (x1 - x0) * k / L, y: y0 + (y1 - y0) * k / L, a: Math.atan2((y1 - y0) * s, (x1 - x0) * s), d: t * v }; }); }
  ray(x, y, a, max) { const d = this.wall(x, y, a, max); if (!this.now?.length) return d; let b = d; const c = Math.cos(a), s = Math.sin(a); this.hitMan = false; for (const p of this.now) { const u = p.x - x, v = p.y - y, t = u * c + v * s, q = u * u + v * v - t * t; if (t > 0 && q < 0.0484) { const r = t - Math.sqrt(0.0484 - q); if (r < b && r < max) { b = r; this.hitMan = true; } } } return b; }
  wall(x, y, a, max) { // 격자 칸을 하나씩 지나가며 벽을 찾는다
    const r = this.res, dx = Math.cos(a), dy = Math.sin(a); let i = Math.floor(x / r), j = Math.floor(y / r); const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, ti = Math.abs(r / dx), tj = Math.abs(r / dy);
    let a1 = Math.abs(((dx > 0 ? i + 1 : i) * r - x) / dx), b1 = Math.abs(((dy > 0 ? j + 1 : j) * r - y) / dy), d = 0;
    while (d < max) { if (a1 < b1) { d = a1; a1 += ti; i += si; } else { d = b1; b1 += tj; j += sj; } if (i < 0 || j < 0 || i >= this.w || j >= this.h) return Infinity; if (this.occ[j * this.w + i]) return d < max ? d : Infinity; }
    return Infinity;
  }
  free(x, y, rad = 0.22) { for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; if (this.solid(x + rad * Math.cos(a), y + rad * Math.sin(a))) return false; } return true; }
  slipAt(x, y) { for (const z of this.slip) if (x > z[0] && y > z[1] && x < z[2] && y < z[3]) return z[4]; return 0; }
}

/** 점과 그 자리의 벽 방향(법선)을 담는 지도. 가장 가까운 점을 빨리 찾기 위해 0.4 m 칸에 나눠 둔다 */
class WallMap {
  constructor() { this.c = new Map(); this.fine = new Set(); }
  add(x, y, nx, ny) { const f = Math.round(x * 16) * 65536 + Math.round(y * 16); if (this.fine.has(f)) return; this.fine.add(f); const k = Math.floor(x / 0.4) * 65536 + Math.floor(y / 0.4), l = this.c.get(k); if (l) l.push(x, y, nx, ny); else this.c.set(k, [x, y, nx, ny]); }
  near(x, y, nx, ny, max) { const i = Math.floor(x / 0.4), j = Math.floor(y / 0.4); let b = max * max, o = null, at = 0; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const l = this.c.get((i + di) * 65536 + j + dj); if (!l) continue; for (let k = 0; k < l.length; k += 4) { if (l[k + 2] * nx + l[k + 3] * ny < 0.7) continue; const d = (l[k] - x) ** 2 + (l[k + 1] - y) ** 2; if (d < b) { b = d; o = l; at = k; } } } return o ? [o[at], o[at + 1], o[at + 2], o[at + 3]] : null; }
  addScan(S, T) { const c = Math.cos(T[2]), s = Math.sin(T[2]); for (let i = 0; i < S.length; i += 4) this.add(T[0] + c * S[i] - s * S[i + 1], T[1] + s * S[i] + c * S[i + 1], c * S[i + 2] - s * S[i + 3], s * S[i + 2] + c * S[i + 3]); }
}

/** 3×3 대칭 선형계 풀이 */
const solve3 = (H, b) => { const [a, c, d, e, f, g] = H, A = e * g - f * f, B = d * f - c * g, C = c * f - d * e, D = a * A + c * B + d * C; if (Math.abs(D) < 1e-12) return [0, 0, 0]; const E = a * g - d * d, F = c * d - a * f, G = a * e - c * c; return [(A * b[0] + B * b[1] + C * b[2]) / D, (B * b[0] + E * b[1] + F * b[2]) / D, (C * b[0] + F * b[1] + G * b[2]) / D]; };

/** 스캔을 지도에 맞춘다: 점–벽 거리를 줄이는 반복 최소제곱. prior는 예측을 얼마나 믿을지(위치 m, 각도 rad) */
export function align(S, map, T0, { prior = null, iters = 8, gate = 0.5, soft = 0.08 } = {}) {
  let T = T0.slice(), info = null;
  for (let it = 0; it < iters; it++) {
    const c = Math.cos(T[2]), s = Math.sin(T[2]), H = [0, 0, 0, 0, 0, 0], b = [0, 0, 0]; let n = 0, e2 = 0, tot = 0; const g = it < 3 ? gate : Math.max(0.15, gate * 0.5);
    for (let i = 0; i < S.length; i += 4) {
      const px = c * S[i] - s * S[i + 1], py = s * S[i] + c * S[i + 1], x = T[0] + px, y = T[1] + py; tot++;
      const q = map.near(x, y, c * S[i + 2] - s * S[i + 3], s * S[i + 2] + c * S[i + 3], g); if (!q) continue;
      const r = (x - q[0]) * q[2] + (y - q[1]) * q[3], w = 1 / (1 + (r / soft) ** 2), j = -py * q[2] + px * q[3];
      H[0] += w * q[2] * q[2]; H[1] += w * q[2] * q[3]; H[2] += w * q[2] * j; H[3] += w * q[3] * q[3]; H[4] += w * q[3] * j; H[5] += w * j * j; b[0] -= w * q[2] * r; b[1] -= w * q[3] * r; b[2] -= w * j * r; n++; e2 += r * r;
    }
    const tr = H[0] + H[3], dt = H[0] * H[3] - H[1] * H[1]; info = { n, ratio: n / Math.max(1, tot), rms: Math.sqrt(e2 / Math.max(1, n)), weak: (tr - Math.sqrt(Math.max(0, tr * tr - 4 * dt))) / 2 / Math.max(1, n) };
    if (n < 12) break;
    const s2 = 0.03 * 0.03; if (prior) { const d = [T[0] - T0[0], T[1] - T0[1], wrap(T[2] - T0[2])], a = s2 / prior[0] ** 2, q = s2 / prior[1] ** 2; H[0] += a; H[3] += a; H[5] += q; b[0] -= a * d[0]; b[1] -= a * d[1]; b[2] -= q * d[2]; } else { H[0] += 1e-3; H[3] += 1e-3; H[5] += 1e-3; }
    const d = solve3(H, b); T = [T[0] + d[0], T[1] + d[1], wrap(T[2] + d[2])]; if (Math.hypot(d[0], d[1]) < 5e-4 && Math.abs(d[2]) < 2e-4) break;
  }
  return { T, ...info };
}

/** 키프레임 그래프 최적화(가우스–뉴턴, 켤레기울기법). edges: {i, j, z, wx, wy, wr}
 *  wx 앞뒤, wy 옆, wr 방향의 믿음. 복도에서는 앞뒤가 가장 약하다 */
export function optimize(P, edges, rounds = 6) {
  const N = P.length; P = P.map(p => p.slice());
  for (let it = 0; it < rounds; it++) {
    const J = edges.map(({ i, j, z, wx, wy, wr }) => { const a = P[i], b = P[j], c = Math.cos(a[2]), s = Math.sin(a[2]), dx = b[0] - a[0], dy = b[1] - a[1], e = [c * dx + s * dy - z[0], -s * dx + c * dy - z[1], wrap(b[2] - a[2] - z[2])]; return { i, j, c, s, k0: -s * dx + c * dy, k1: -c * dx - s * dy, e, wx, wy, wr }; });
    const g = new Float64Array(3 * N), D = new Float64Array(3 * N).fill(1e-9);
    const At = (o, q, r0, r1, r2) => { const { i, j, c, s, k0, k1 } = q; o[3 * i] += -c * r0 + s * r1; o[3 * i + 1] += -s * r0 - c * r1; o[3 * i + 2] += k0 * r0 + k1 * r1 - r2; o[3 * j] += c * r0 - s * r1; o[3 * j + 1] += s * r0 + c * r1; o[3 * j + 2] += r2; };
    for (const q of J) { At(g, q, -q.wx * q.e[0], -q.wy * q.e[1], -q.wr * q.e[2]); const a = q.c * q.c * q.wx + q.s * q.s * q.wy, b = q.s * q.s * q.wx + q.c * q.c * q.wy; D[3 * q.i] += a; D[3 * q.i + 1] += b; D[3 * q.i + 2] += q.wx * q.k0 ** 2 + q.wy * q.k1 ** 2 + q.wr; D[3 * q.j] += a; D[3 * q.j + 1] += b; D[3 * q.j + 2] += q.wr; }
    g[0] = g[1] = g[2] = 0; const x = new Float64Array(3 * N), r = g.slice(), z = r.map((v, k) => v / D[k]), p = z.slice(); let rz = r.reduce((t, v, k) => t + v * z[k], 0); const r0 = rz;
    for (let k = 0; k < 3000 && rz > 1e-14 * r0; k++) {
      const Ap = new Float64Array(3 * N); for (const q of J) { const { i, j, c, s, k0, k1 } = q, ux = p[3 * j] - p[3 * i], uy = p[3 * j + 1] - p[3 * i + 1]; At(Ap, q, q.wx * (c * ux + s * uy + k0 * p[3 * i + 2]), q.wy * (-s * ux + c * uy + k1 * p[3 * i + 2]), q.wr * (p[3 * j + 2] - p[3 * i + 2])); }
      Ap[0] = Ap[1] = Ap[2] = 0; let pa = 0; for (let m = 0; m < 3 * N; m++) pa += p[m] * Ap[m]; if (pa <= 0) break; const al = rz / pa; let n = 0; for (let m = 0; m < 3 * N; m++) { x[m] += al * p[m]; r[m] -= al * Ap[m]; z[m] = r[m] / D[m]; n += r[m] * z[m]; } const be = n / rz; rz = n; for (let m = 0; m < 3 * N; m++) p[m] = z[m] + be * p[m];
    }
    let mx = 0; for (let i = 0; i < N; i++) { P[i][0] += x[3 * i]; P[i][1] += x[3 * i + 1]; P[i][2] = wrap(P[i][2] + x[3 * i + 2]); mx = Math.max(mx, Math.abs(x[3 * i]), Math.abs(x[3 * i + 1])); } if (mx < 1e-4) break;
  }
  return P;
}

/** 제자리에 머문 구간을 없애고 0.25 m 간격으로 고르게 다시 찍은 뒤 살짝 매끄럽게 한다 */
function resample(p, gap = 0.25) {
  const o = [p[0], p[1]]; let x = p[0], y = p[1];
  for (let i = 2; i < p.length; i += 2) { let d = Math.hypot(p[i] - x, p[i + 1] - y); while (d >= gap) { x += (p[i] - x) * gap / d; y += (p[i + 1] - y) * gap / d; o.push(x, y); d = Math.hypot(p[i] - x, p[i + 1] - y); } }
  for (let r = 0; r < 6; r++) for (let i = 2; i < o.length - 2; i++) o[i] = o[i] * 0.5 + (o[i - 2] + o[i + 2]) * 0.25;
  return o;
}

export const DEFAULTS = { beams: 180, range: 14, rangeNoise: 0.02, slip: 3, bias: 4, odoNoise: 2, gyroNoise: 0.23, hz: 5, match: true, loop: true, seed: 7 };

export class Sim {
  constructor(world, path, opt = {}) { this.world = world; this.path = resample(path); this.opt = { ...DEFAULTS, ...opt }; this.reset(); }
  reset() {
    const p = this.path, a = Math.atan2(p[7] - p[1], p[6] - p[0]); this.r = rng(this.opt.seed); this.t = 0; this.dist = 0; this.seg = 0; this.done = false; this.v = 0; this.om = 0;
    this.truth = [p[0], p[1], a]; this.D = this.truth.slice(); this.F = this.truth.slice(); this.G = this.truth.slice(); this.odo = [0, 0, 0];
    this.keys = []; this.edges = []; this.loops = []; this.fmap = new WallMap(); this.err = []; this.trail = { truth: [...this.truth], D: [...this.D], F: [...this.F] }; this.scan = null; this.acc = 0; this.events = []; this.sq = { D: 0, F: 0, G: 0, n: 0 }; this.ms = { D: 0, F: 0, G: 0 }; this.scans = 0; this.tries = []; this.seen = new Set();
    this.sense(); this.keyframe();
  }
  /** dt 초만큼 진행. drive가 있으면 사용자가 몰고(v, w), 없으면 정해진 길을 따라간다 */
  step(dt, drive = null) {
    if (this.done && !drive) return;
    let v, w; const T = this.truth;
    if (drive) { v = drive.v; w = drive.w; }
    else {
      const P = this.path, n = P.length / 2; let bd = Infinity, bi = this.seg; for (let i = this.seg; i < Math.min(n, this.seg + 40); i++) { const d = Math.hypot(P[2 * i] - T[0], P[2 * i + 1] - T[1]); if (d < bd) { bd = d; bi = i; } } this.seg = bi;
      let i = bi, L = 0; while (i < n - 1 && L < 0.8) { L += Math.hypot(P[2 * i + 2] - P[2 * i], P[2 * i + 3] - P[2 * i + 1]); i++; }
      if (bi >= n - 2) { this.done = true; return; }
      const e = wrap(Math.atan2(P[2 * i + 1] - T[1], P[2 * i] - T[0]) - T[2]); w = Math.max(-1.6, Math.min(1.6, 2.6 * e)); v = 0.95 * Math.max(0.08, Math.cos(Math.max(-1.5, Math.min(1.5, e))));
    }
    this.v += Math.max(-3 * dt, Math.min(3 * dt, v - this.v)); this.om = w;
    const a = T[2] + w * dt / 2, nx = T[0] + this.v * dt * Math.cos(a), ny = T[1] + this.v * dt * Math.sin(a); if (!drive || this.world.free(nx, ny)) { this.dist += Math.abs(this.v) * dt; T[0] = nx; T[1] = ny; } else this.v = 0; T[2] = wrap(T[2] + w * dt);
    // 로봇이 느끼는 값: 발이 미끄러져 실제보다 길게 세고, 회전 센서는 조금씩 치우친다
    const sl = this.opt.slip / 100 + this.world.slipAt(T[0], T[1]), vm = this.v * (1 + sl) + this.opt.odoNoise / 100 * Math.abs(this.v) * this.r.n() * Math.sqrt(0.05 / dt), wm = w + this.opt.bias * Math.PI / 180 / 60 + this.opt.gyroNoise * Math.PI / 180 * this.r.n() * Math.sqrt(0.05 / dt) * (Math.abs(this.v) > 0.02 || w ? 1 : 0.2);
    const still = Math.abs(this.v) < 1e-3 && !w; const d = still ? [0, 0, 0] : [vm * dt * Math.cos(wm * dt / 2), vm * dt * Math.sin(wm * dt / 2), wm * dt]; this.D = mul(this.D, d); this.odo = mul(this.odo, d);
    this.t += dt; this.acc += dt; if (this.acc >= 1 / this.opt.hz - 1e-6) { this.acc = 0; this.sense(); this.update(); }
  }
  sense() { // 한 바퀴 스캔: [x, y, 법선x, 법선y] 로봇 기준
    this.world.crowd(this.t); this.scans++;
    const { beams: N, range, rangeNoise } = this.opt, T = this.truth, d = new Float64Array(N), hit = [], S = [];
    for (let i = 0; i < N; i++) { const r = this.world.ray(T[0], T[1], T[2] + i * 2 * Math.PI / N, range); d[i] = r === Infinity ? Infinity : r + rangeNoise * this.r.n(); }
    const X = i => d[i] * Math.cos(i * 2 * Math.PI / N), Y = i => d[i] * Math.sin(i * 2 * Math.PI / N);
    for (let i = 0; i < N; i++) { if (d[i] === Infinity) continue; hit.push(X(i), Y(i)); let sx = 0, sy = 0, n = 0; const x = X(i), y = Y(i), lim = 0.25 + d[i] * 0.22, pts = [[x, y]]; for (let k = -3; k <= 3; k++) { if (!k) continue; const j = (i + k + N) % N; if (d[j] === Infinity) continue; const a = X(j), b = Y(j); if (Math.hypot(a - x, b - y) < lim * Math.abs(k)) pts.push([a, b]); } if (pts.length < 4) continue;
      for (const [a, b] of pts) { sx += a; sy += b; n++; } sx /= n; sy /= n; let xx = 0, xy = 0, yy = 0; for (const [a, b] of pts) { xx += (a - sx) ** 2; yy += (b - sy) ** 2; xy += (a - sx) * (b - sy); } const th = 0.5 * Math.atan2(2 * xy, xx - yy); let nx = -Math.sin(th), ny = Math.cos(th); const res = nx * nx * xx + 2 * nx * ny * xy + ny * ny * yy; if (res / n > 0.004) continue; if (nx * x + ny * y > 0) { nx = -nx; ny = -ny; } S.push(x, y, nx, ny); }
    this.scan = { S: Float32Array.from(S), hit: Float32Array.from(hit) };
  }
  update() {
    const o = this.odo; this.odo = [0, 0, 0]; const { S } = this.scan, pr = [0.02 + 0.06 * Math.hypot(o[0], o[1]), 0.006 + 0.05 * Math.abs(o[2])];
    this.F = mul(this.F, o); this.G = mul(this.G, o);
    if (this.opt.match) {
      const t0 = performance.now(); this.F = align(S, this.fmap, this.F, { prior: pr }).T; const t1 = performance.now();
      this.G = align(S, this.local(), this.G, { prior: pr }).T; const t2 = performance.now(); this.ms.F += (t1 - t0 - this.ms.F) * 0.1; this.ms.G += (t2 - t1 - this.ms.G) * 0.1;
    }
    const k = this.keys.at(-1), m = between(k.G, this.G); if (Math.hypot(m[0], m[1]) > 1 || Math.abs(m[2]) > 0.5) this.keyframe();
    for (const n of ['truth', 'D', 'F']) this.trail[n].push(...this[n]);
    const E = p => Math.hypot(p[0] - this.truth[0], p[1] - this.truth[1]); this.err.push(this.t, E(this.D), E(this.F), E(this.G)); for (const k of ['D', 'F', 'G']) this.sq[k] += E(this[k]) ** 2; this.sq.n++; const H = this.scan.hit, c = Math.cos(this.truth[2]), s = Math.sin(this.truth[2]); for (let i = 0; i < H.length; i += 6) { const x = c * H[i] - s * H[i + 1], y = s * H[i] + c * H[i + 1], L = Math.hypot(x, y); for (let d = 0; d < L; d += 0.4) this.seen.add(Math.round((this.truth[0] + x * d / L) * 2.5) * 4096 + Math.round((this.truth[1] + y * d / L) * 2.5)); }
  }
  local() { // 최근 키프레임 12장, 그리고 되돌아온 뒤에는 근처의 옛 키프레임까지 써서 맞춘다
    if (this.lmAt === this.keys.length && this.lm) return this.lm; const m = new WallMap(), n = this.keys.length, j = this.loops.length ? this.loops.at(-1).i + 12 : 0;
    for (let i = 0; i < n; i++) { const k = this.keys[i]; if (i >= n - 12 || (i < j && Math.hypot(k.G[0] - this.G[0], k.G[1] - this.G[1]) < 8)) m.addScan(k.S, k.G); } this.lm = m; this.lmAt = this.keys.length; return m;
  }
  keyframe() {
    const i = this.keys.length, K = { S: this.scan.S, hit: this.scan.hit, t: this.t, truth: this.truth.slice(), D: this.D.slice(), F: this.F.slice(), G: this.G.slice() };
    if (i) this.edges.push({ i: i - 1, j: i, z: between(this.keys[i - 1].G, K.G), wx: 400, wy: 10000, wr: 1e6 }); this.keys.push(K); this.fmap.addScan(K.S, K.F);
    if (this.opt.loop && this.opt.match && i > 25) this.tryLoop(i);
  }
  tryLoop(i) {
    const K = this.keys[i]; if (this.loops.length && i - this.loops.at(-1).j < 8) return; let b = -1, bd = 7; for (let k = 0; k < i - 25; k++) { const d = Math.hypot(this.keys[k].G[0] - K.G[0], this.keys[k].G[1] - K.G[1]); if (d < bd) { bd = d; b = k; } } if (b < 0) return;
    const t0 = performance.now(), note = why => { const q = this.tries.at(-1); if (why !== 'ok' && q?.why === why && this.t - q.t < 6) return; this.tries.push({ t: this.t, why }); };
    const A = this.keys[b].G, m = new WallMap(); for (let k = Math.max(0, b - 6); k <= Math.min(i - 20, b + 6); k++) m.addScan(this.keys[k].S, this.keys[k].G);
    // 여러 출발점에서 맞춰 보고 가장 잘 맞는 결과를 고른다
    let best = null; const few = K.S.filter((_, q) => ((q / 4) | 0) % 3 === 0);
    for (const dx of [0, -1, 1, -2, 2, -3, 3]) for (const dy of [0, -1, 1, -2, 2, -3, 3]) for (const a of [0, -0.12, 0.12]) { const r = align(few, m, [K.G[0] + dx, K.G[1] + dy, K.G[2] + a], { iters: 10, gate: 0.6 }); if (r.n < 20) continue; const sc = r.ratio - r.rms * 2; if (!best || sc > best.sc) best = { ...r, sc }; }
    if (!best) return note('few'); const r = align(K.S, m, best.T, { iters: 12, gate: 0.3 }); if (r.ratio < 0.72) return note('few'); if (r.rms > 0.05) return note('poor'); if (r.weak < 0.06) return note('weak'); note('ok');
    const jump = Math.hypot(r.T[0] - K.G[0], r.T[1] - K.G[1]); this.edges.push({ i: b, j: i, z: between(A, r.T), wx: 20000, wy: 20000, wr: 1e6 });
    const P = optimize(this.keys.map(k => k.G), this.edges); const last = P[i], rel = between(K.G, this.G); this.keys.forEach((k, q) => { k.G0 = k.G; k.G = P[q]; }); this.G = mul(last, rel); this.lm = null; this.loops.push({ i: b, j: i, jump, t: this.t }); this.events.push({ type: 'loop', jump, t: this.t });
  }
}

/** 한 바퀴 도는 연습용 복도. 한쪽 변에는 바닥이 미끄러운 구간이 있다 */
export function ringWorld() {
  const W = 46, H = 30, w = new World(W, H), x0 = 3, y0 = 3, x1 = 43, y1 = 27, c = 2.8, t = 0.2, R = [];
  const add = (a, b, d, e) => { R.push([a, b, d, e]); w.rect(a, b, d, e); };
  add(x0 - t, y0 - t, x1 + t, y0); add(x0 - t, y1, x1 + t, y1 + t); add(x0 - t, y0, x0, y1); add(x1, y0, x1 + t, y1);
  const a = x0 + c, b = y0 + c, d = x1 - c, e = y1 - c; add(a, b, d, b + t); add(a, e - t, d, e); add(a, b, a + t, e); add(d - t, b, d, e);
  // 문틀, 기둥, 소화전: 위치를 맞추는 단서
  for (const [x, y, p, q] of [[10, y0, 10.9, y0 + 0.28], [18.5, b - 0.22, 19.7, b], [31, y0, 31.5, y0 + 0.5], [x1 - 0.35, 9, x1, 10.4], [d, 17, d + 0.25, 18], [36, y1 - 0.3, 37.2, y1], [12, e, 13, e + 0.25], [x0, 21, x0 + 0.4, 22], [a - 0.25, 12, a, 13.2], [x0, 7.5, x0 + 0.25, 8.4]]) add(x, y, p, q);
  w.slip = [[12, y1 - c, 34, y1, 0.09]];
  const m = c / 2, P = [], cor = [[x0 + m, y0 + m], [x1 - m, y0 + m], [x1 - m, y1 - m], [x0 + m, y1 - m]], pts = [[9, y0 + m], cor[1], cor[2], cor[3], cor[0], [27, y0 + m]];
  for (let i = 0; i < pts.length - 1; i++) { const [p, q] = [pts[i], pts[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(L / 0.3); for (let k = 0; k < n; k++) P.push(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n); }
  return { world: w, rects: R, path: P, W, H };
}

/** ㄱ자 복도. 끝까지 갔다가 같은 길로 돌아온다 */
export function cornerWorld() {
  const W = 34, H = 25, w = new World(W, H), R = [], add = (a, b, d, e) => { R.push([a, b, d, e]); w.rect(a, b, d, e); }, t = 0.2; add(3 - t, 3 - t, 30 + t, 3); add(3 - t, 3, 3, 5.8); add(3 - t, 5.8, 27.2, 5.8 + t); add(27.2 - t, 5.8, 27.2, 22); add(30, 3, 30 + t, 22); add(27.2 - t, 22, 30 + t, 22 + t);
  for (const [x, y, p, q] of [[8, 3, 8.9, 3.28], [13.5, 5.5, 14.8, 5.8], [20, 3, 20.5, 3.45], [29.7, 10, 30, 11.4], [27.2, 15, 27.45, 16], [3, 4.2, 3.3, 5]]) add(x, y, p, q);
  const P = [], pts = [[5, 4.4], [28.6, 4.4], [28.6, 20.4], [28.6, 4.4], [6, 4.4]]; for (let i = 0; i < pts.length - 1; i++) { const [p, q] = [pts[i], pts[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(L / 0.3); for (let k = 0; k < n; k++) P.push(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n); }
  return { world: w, rects: R, path: P, W, H };
}
/** 사람이 걷는 복도 */
export function peopleWorld() {
  const W = 34, H = 9.4, w = new World(W, H), R = [], add = (a, b, d, e) => { R.push([a, b, d, e]); w.rect(a, b, d, e); }, t = 0.2; add(3 - t, 3 - t, 31 + t, 3); add(3 - t, 6.4, 31 + t, 6.4 + t); add(3 - t, 3, 3, 6.4); add(31, 3, 31 + t, 6.4);
  for (const [x, y, p, q] of [[5.5, 6.1, 6.5, 6.4], [8, 3, 9, 3.3], [10.5, 6.05, 11, 6.4], [13, 3, 13.5, 3.5], [15.5, 6.1, 16.6, 6.4], [18, 3, 18.5, 3.45], [20.5, 3, 21.5, 3.28], [22, 6, 22.5, 6.4], [25, 6.1, 26, 6.4], [27, 3, 28.2, 3.3], [30.7, 5, 31, 6]]) add(x, y, p, q);
  w.people = [[9, 5.6, 29, 5.5, 0.9, 4], [27, 3.9, 7, 3.75, 0.7, 11]]; const P = []; for (const [a, b] of [[5, 29], [29, 6]]) { const n = 80; for (let k = 0; k < n; k++) P.push(a + (b - a) * k / n, 4.7); }
  return { world: w, rects: R, path: P, W, H };
}

/** 실제 층 도면으로 만든 세계 */
export function floorWorld(m, rasterize) { const w = new World(m.size[0], m.size[1]); rasterize(w); return { world: w, path: m.path, W: m.size[0], H: m.size[1] }; }
