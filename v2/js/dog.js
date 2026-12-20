// Unitree Go2 모형. 모양은 공개된 공식 모델(BSD 3-Clause, models/go2-LICENSE.txt)을 웹용으로 줄인 것이고, 등 위의 센서와 받침은 구성 이미지를 보고 만들었다.
// 걸음은 디딘 발이 바닥에서 미끄러지지 않도록 걸은 거리에서 발 위치를 정하고 관절 각도를 거꾸로 계산한다.
import { THREE, lin } from './view3.js';
import { bin } from './util.js';

let parts = null; const load = () => parts ??= bin('models/go2.bin').then(b => {
  const n = b.getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b.buffer, b.byteOffset + 4, n))); let o = b.byteOffset + 4 + n; const G = {}, pad = x => (x + 3) & ~3;
  for (const h of H) { const p = new Uint16Array(b.buffer.slice(o, o + h.v * 6)); o += pad(h.v * 6); const nn = new Int8Array(b.buffer.slice(o, o + h.v * 4)); o += h.v * 4; const f = new Uint16Array(b.buffer.slice(o, o + h.f * 6)); o += pad(h.f * 6); const P = new Float32Array(h.v * 3); for (let i = 0; i < P.length; i++) P[i] = h.lo[i % 3] + p[i] / 65535 * (h.hi[i % 3] - h.lo[i % 3]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setIndex(new THREE.BufferAttribute(f, 1)); G[h.n] = { g, m: h.m }; } return G;
});
const L = 0.213, STAND = 0.305, STRIDE = 0.26; export const SENSOR = [0.145, 0, STAND + 0.11 + 0.022]; // 센서 중심(바닥 기준)

/** ghost: 반투명한 자취용 */
export async function dog({ ghost = null, shadow = true } = {}) {
  const G = await load(), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const gm = ghost && new THREE.MeshStandardMaterial({ color: lin(ghost), roughness: 0.6, transparent: true, opacity: 0.32, depthWrite: false }), std = (c, r, m, e = 1) => gm || new THREE.MeshStandardMaterial({ color: lin(c), roughness: r, metalness: m, envMapIntensity: e });
  const M = { gray: std('#7d909f', 0.38, 0.2, 0.9), metal: std('#c4cbcd', 0.3, 0.45), black: std('#10161a', 0.38, 0.1), white: std('#f3f6f7', 0.5, 0), glass: std('#05080a', 0.08, 0.2, 1.6), steel: std('#cfd6da', 0.22, 0.85), dock: std('#93a5b2', 0.45, 0.2) };
  const put = (n, o, f) => { const k = new THREE.Mesh(G[n].g, M[G[n].m]); f?.(k); k.castShadow = shadow && !ghost; k.receiveShadow = !ghost; o.add(k); return k; }, add = (geo, m, p, o = body, r) => { const k = new THREE.Mesh(geo, m); k.position.set(...p); if (r) k.rotation.set(...r); k.castShadow = shadow && !ghost; o.add(k); return k; };
  for (const n of ['base_0', 'base_1', 'base_2', 'base_3', 'base_4']) put(n, body);
  const X = Math.PI / 2, cyl = (a, b, h, s = 40) => new THREE.CylinderGeometry(a, b, h, s), rod = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), 40, r, 10);
  // 받침(Dock)과 XT16: 중심은 몸통 기준 앞 0.145 m, 위 0.11 m
  add(new THREE.BoxGeometry(0.2, 0.11, 0.022), M.dock, [0.02, 0, 0.092]); for (const y of [-0.035, 0, 0.035]) add(new THREE.BoxGeometry(0.19, 0.008, 0.006), M.dock, [0.02, y, 0.105]); add(cyl(0.062, 0.062, 0.008), M.steel, [0.145, 0, 0.0865], body, [X, 0, 0]);
  const S = new THREE.Group(); S.position.set(0.145, 0, 0.1325); body.add(S); add(cyl(0.0505, 0.0515, 0.02), M.dock, [0, 0, -0.032], S, [X, 0, 0]); add(cyl(0.0488, 0.0488, 0.042), M.glass, [0, 0, -0.001], S, [X, 0, 0]); add(cyl(0.048, 0.0505, 0.014), M.steel, [0, 0, 0.027], S, [X, 0, 0]);
  add(rod([[-0.062, -0.056, -0.045], [-0.062, -0.058, 0.02], [-0.055, -0.056, 0.043], [0.0, -0.06, 0.047], [0.048, -0.036, 0.047], [0.062, 0, 0.047], [0.048, 0.036, 0.047], [0.0, 0.06, 0.047], [-0.055, 0.056, 0.043], [-0.062, 0.058, 0.02], [-0.062, 0.056, -0.045]], 0.0045), M.steel, [0, 0, 0], S);
  const ring = gm ? null : add(cyl(0.0492, 0.0492, 0.004, 48), new THREE.MeshBasicMaterial({ color: lin('#ff4f8b').multiplyScalar(2.2) }), [0, 0, 0.004], S, [X, 0, 0]);
  const legs = [[1, 1, [0, 0, 0], 0], [1, -1, [X * 2, 0, 0], 0.5], [-1, 1, [0, X * 2, 0], 0.5], [-1, -1, [0, 0, X * 2], 0]].map(([sx, sy, r, ph]) => {
    const hip = new THREE.Group(); hip.position.set(0.1934 * sx, 0.0465 * sy, 0); body.add(hip); for (const n of ['hip_0', 'hip_1']) put(n, hip, k => k.rotation.set(...r)); const th = new THREE.Group(); th.position.y = 0.0955 * sy; hip.add(th); for (const n of ['thigh_0', 'thigh_1']) put(n, th, k => { k.scale.y = sy; });
    const ca = new THREE.Group(); ca.position.z = -L; th.add(ca); for (const n of ['calf_0', 'calf_1']) put(n, ca, k => { k.scale.y = sy; }); put('foot', ca, k => { k.position.z = -L; }); return { th, ca, ph };
  });
  if (!gm) { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const q = c.getContext('2d'); for (const [x, y, rx, ry, a] of [[64, 32, 52, 24, 0.55], [26, 18, 12, 9, 0.4], [26, 46, 12, 9, 0.4], [102, 18, 12, 9, 0.4], [102, 46, 12, 9, 0.4]]) { q.save(); q.translate(x, y); q.scale(1, ry / rx); const r = q.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, `rgba(2,12,16,${a})`); r.addColorStop(1, 'rgba(2,12,16,0)'); q.fillStyle = r; q.fillRect(-rx, -rx, rx * 2, rx * 2); q.restore(); } const t = new THREE.CanvasTexture(c), k = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.46), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); k.position.z = 0.004; k.renderOrder = 1; g.add(k); }
  const D = { g, body, ring, sensor: S, M, walk(d, v = 1) { // d: 걸은 거리(m), v: 속도(0이면 선다)
    const m = Math.min(1, Math.abs(v) * 3), c = d / (2 * STRIDE), bob = 0.004 * Math.cos(c * 4 * Math.PI) * m, h = STAND + bob; body.position.z = h; body.rotation.x = 0.012 * Math.sin(c * 2 * Math.PI) * m; body.rotation.y = 0.008 * Math.sin(c * 4 * Math.PI) * m;
    for (const { th, ca, ph } of legs) { const p = ((c + ph) % 1 + 1) % 1; let x, z = -h + 0.021; if (p < 0.5) x = STRIDE / 2 * (1 - 4 * p); else { const q = (p - 0.5) * 2; x = -STRIDE / 2 * Math.cos(q * Math.PI); z += 0.065 * Math.sin(q * Math.PI) * m; } x = x * m * 0.98 - 0.012; const r = Math.min(2 * L - 1e-4, Math.hypot(x, z)), k = -2 * Math.acos(r / 2 / L); th.rotation.y = Math.atan2(-x, -z) - k / 2; ca.rotation.y = k; } } };
  D.walk(0, 0); return D;
}
