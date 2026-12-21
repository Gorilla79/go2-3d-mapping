// 첫 화면에서 쓰는 정보관 4층만: 점마다 로봇이 처음 볼 수 있었던 순간(0–255), 9 m 안이고 벽에 가리지 않을 때
//   node tools/build-when.mjs      (maps/index.json과 maps/info-4f-liosam.pts.bin을 읽는다)
import fs from 'fs';
import { fileURLToPath } from 'url';
import { World } from '../js/simcore.js';
const at = p => fileURLToPath(new URL('../' + p, import.meta.url)), M = JSON.parse(fs.readFileSync(at('maps/index.json')));
// 4층의 점마다 로봇이 처음 볼 수 있었던 순간(0–255): 9 m 안이고 벽에 가리지 않을 때
for (const m of M.filter(m => m.id === 'info-4f-liosam')) {
  const q = m.pts, res = m.col.res, sx = q.x0 - (m.col.u0 + m.box.x0 * res), sy = q.y0 - (m.col.v0 + m.box.y0 * res), W = new World(...m.size, 0.1), H = m.size[1], walls = m.walls.split('Z').filter(Boolean).map(p => p.slice(1).split('L').map(q => q.split(' ').map(Number)));
  const { rasterize } = await import('../js/plan2world.js'); rasterize(W, walls, H); const A = m.path, n = A.length / 2, len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(A[2 * i] - A[2 * i - 2], A[2 * i + 1] - A[2 * i - 1])); const tot = len[n - 1], S = []; for (let d = 0, i = 0; d <= tot; d += 1) { while (len[i + 1] < d) i++; S.push([A[2 * i], A[2 * i + 1], d / tot]); }
  const b = fs.readFileSync(at(`maps/${m.id}.pts.bin`)), N = b.length / 8, out = new Uint8Array(N), memo = new Map();
  for (let i = 0; i < N; i++) { const x = b.readUInt16LE(i * 8) / 65535 * q.W + sx, y = b.readUInt16LE(i * 8 + 2) / 65535 * q.H + sy, key = Math.round(x * 5) * 4096 + Math.round(y * 5); let t = memo.get(key); if (t === undefined) { let bd = 1e9, bt = 1; t = -1; for (const s of S) { const dx = x - s[0], dy = y - s[1], d = Math.hypot(dx, dy); if (d < bd) { bd = d; bt = s[2]; } if (d < 9 && !(W.ray(s[0], s[1], Math.atan2(dy, dx), Math.max(0.1, d - 0.35)) < d - 0.35)) { t = s[2]; break; } } if (t < 0) t = bt; memo.set(key, t); } out[i] = Math.round(t * 255); }
  fs.writeFileSync(at(`maps/${m.id}.when.bin`), out); console.log(m.id, N);
}
