// 3D 점 지도 화면. morph(0=입체, 1=도면) 값 하나로 점들이 바닥에 눕고 카메라가 위로 올라간다.
// 점에는 빛이 없으므로, 이웃 화소와의 깊이 차이로 그늘을 넣어(eye-dome lighting) 벽과 문틀이 입체로 보이게 한다.
import { View3, THREE, lin, NIGHT, PAPER, hasGL } from './view3.js';
import { calm, clamp, mix, ease, polys, stream } from './util.js';
export { THREE, hasGL, NIGHT };

const vert = `
attribute vec3 a; attribute vec2 b; attribute float w;
uniform vec3 uBox; uniform float uZ, uT, uCut, uSize, uScale, uMode, uMin, uNow, uLit, uGlow, uRad; uniform vec2 uBot, uOff;
varying vec3 vC;
float rnd(float n){ return fract(sin(n*12.9898)*43758.5453); }
vec3 ramp(float h){
  vec3 c = mix(vec3(.085,.21,.25), vec3(.15,.40,.45), smoothstep(-.1,.4,h));
  c = mix(c, vec3(.46,.72,.71), smoothstep(.45,1.3,h));
  return mix(c, vec3(.98,.95,.87), smoothstep(1.25,2.15,h)); }
vec3 spectrum(float t){ t=clamp(t,0.,1.); return clamp(vec3(abs(t*6.-3.)-1., 2.-abs(t*6.-2.5), 2.-abs(t*6.-4.6)),0.,1.)*.82+.1; }
void main(){
  float h = b.x*255.*.0216-1., wall = step(.9,b.y);
  vec3 p = vec3(a.x*uBox.x, a.y*uBox.y, (a.z*uBox.z+uZ)*(1.-uT));
  vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
  gl_PointSize = clamp(uSize*uScale/-mv.z, uMin, 26.);
  vec3 c = uMode<.5 ? ramp(h) : uMode<1.5 ? spectrum((h+.1)/2.6) : vec3(.80,.87,.88);
  if(uLit>0.){ // 로봇이 본 적 있는 점만 밝아진다
    float age = uNow-w, seen = smoothstep(0.,.004,age);
    vec3 dim = mix(vec3(.05,.135,.165), c, .13);
    c = mix(c, mix(dim, c, seen), uLit);
    c += vec3(1.,.55,.66)*exp(-max(age,0.)*90.)*seen*.35*uLit;
  }
  if(uGlow>0.){ float d = distance(p.xy+uOff, uBot); c += (vec3(.30,.16,.18)+c*.5)*exp(-d*d/26.)*uGlow; }
  vC = pow(clamp(mix(c, vec3(.06,.18,.22), smoothstep(.35,.8,uT)),0.,1.6), vec3(2.2));
  float keep = mix(1., wall*step(h,1.8)*step(.3,h), smoothstep(.1,.75,uT)) * (1.-smoothstep(.8,1.,uT));
  float rr=distance(p.xy+uOff,uBot); if(uRad<900.) vC+=vec3(1.1,.1,.34)*exp(-(uRad-rr)*(uRad-rr)*5.); if(rr>uRad) { gl_Position=vec4(2.,2.,2.,1.); return; }
  if(h>uCut || rnd(float(gl_VertexID%65521))>=keep*1.0001) gl_Position = vec4(2.,2.,2.,1.);
}`;
const frag = `varying vec3 vC; void main(){ vec2 d=gl_PointCoord-.5; if(dot(d,d)>.26) discard; gl_FragColor=vec4(vC,1.); }`;

export class Stage extends View3 {
  constructor(canvas, { orbit = false, lit = false, glow = 0 } = {}) {
    super(canvas, { orbit, lit, tone: 0, glow }); const v = x => ({ value: x });
    this.u = { uBox: v(new THREE.Vector3(1, 1, 10)), uZ: v(-3), uT: v(0), uCut: v(1.9), uSize: v(0.075), uScale: v(1), uMode: v(0), uMin: v(1.4), uNow: v(1), uLit: v(0), uGlow: v(0), uRad: v(1e3), uBot: v(new THREE.Vector2()), uOff: v(new THREE.Vector2()) };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag }); this.edl = 1; this.v0 = 0.75;
    this.morph = 0; this.az = -Math.PI / 2 - 0.5; this.azTop = -Math.PI / 2; this.tilt = 1.0; this.pad = [0.06, 0.1, 0.06, 0.1]; if (this.ctl) { this.ctl.minDistance = 2; this.ctl.maxDistance = 1500; this.ctl.zoomToCursor = true; } this.resize();
  }
  sized() { this.u.uMin.value = 1.25 * this.dpr; this.pose(); }
  before() { const f = clamp((this.morph - 0.35) / 0.4, 0, 1); this.u.uScale.value = this.rt.height / (2 * Math.tan(this.cam.fov * Math.PI / 360)); this.p.str.value = this.edl * 30 * (1 - f) * clamp(this.cam.fov / 30, 0.2, 1.4); this.p.vig.value = this.v0 * (1 - f); }
  clear() { for (const o of ['points', 'sheet', 'ribbon', 'dot']) if (this[o]) { this.scene.remove(this[o]); this[o].geometry.dispose(); this[o].material.map?.dispose(); if (o !== 'points') this[o].material.dispose(); this[o] = null; } }
  /** 좌표는 도면 좌표(왼쪽 아래 0,0, m)로 맞춘다 */
  setMap(m) {
    this.abort?.abort(); this.clear(); this.map = m; this.size = m.size; const q = m.pts, res = m.col.res, ox = m.col.u0 + m.box.x0 * res, oy = m.col.v0 + m.box.y0 * res;
    this.u.uBox.value.set(q.W, q.H, q.D); this.u.uZ.value = -3; this.shift = [q.x0 - ox, q.y0 - oy]; this.u.uOff.value.set(...this.shift); this.paint(polys(m.walls), polys(m.room), m.size); if (m.path) this.road(m.path); this.pose();
  }
  cloud(a, b, n, w) { const g = new THREE.BufferGeometry(); g.setAttribute('a', new THREE.BufferAttribute(a, 3, true)); g.setAttribute('b', new THREE.BufferAttribute(b, 2, true)); if (w) g.setAttribute('w', new THREE.BufferAttribute(w, 1, true)); g.setDrawRange(0, n); if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); } this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.position.set(this.shift[0], this.shift[1], 0); this.scene.add(this.points); this.dirty = true; }
  /** 점을 받는 대로 그린다. 순서가 섞여 있어서 앞부분만 와도 전체 모양이 보인다 */
  async load(m, { max = Infinity, on, when } = {}) {
    this.setMap(m); const ac = this.abort = new AbortController(), N = Math.min(m.points, max), a = new Uint16Array(N * 3), b = new Uint8Array(N * 2); this.cloud(a, b, 0, when?.subarray(0, N)); const G = this.points.geometry; let done = 0;
    const put = (buf, got, total) => { const k = Math.floor(got / 8); if (ac.signal.aborted || k <= done) return; const s = new DataView(buf.buffer, buf.byteOffset); for (let i = done; i < k; i++) { const o = i * 8; a[3 * i] = s.getUint16(o, true); a[3 * i + 1] = s.getUint16(o + 2, true); a[3 * i + 2] = s.getUint16(o + 4, true); b[2 * i] = buf[o + 6]; b[2 * i + 1] = buf[o + 7]; } for (const [A, n] of [[G.attributes.a, 3], [G.attributes.b, 2]]) { A.addUpdateRange(done * n, (k - done) * n); A.needsUpdate = true; } done = k; G.setDrawRange(0, k); this.dirty = true; on?.(got / total); };
    await stream(`maps/${m.id}.pts.bin`, m.points * 8, put, ac.signal, N * 8); this.data = { a, b, n: done }; return done;
  }
  /** 밀도가 다른 웹용 원본(float32 x y z, 원래 지도 좌표)을 받아 그린다 */
  async raw(m, url, N, on) {
    const ac = this.abort = new AbortController(), a = new Uint16Array(N * 3), b = new Uint8Array(N * 2), q = m.pts, c = Math.cos(m.col.angle), s = Math.sin(m.col.angle), fl = q.z0 + 3, r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw Error(`${url}: ${r.status}`); const rd = r.body.getReader(), buf = new Uint8Array(N * 12), V = new DataView(buf.buffer); let got = 0, k = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; buf.set(value.subarray(0, buf.length - got), got); got = Math.min(buf.length, got + value.length); const e = Math.floor(got / 12); for (; k < e; k++) { const x = V.getFloat32(k * 12, true), y = V.getFloat32(k * 12 + 4, true), z = V.getFloat32(k * 12 + 8, true), X = (x * c + y * s - q.x0) / q.W, Y = (-x * s + y * c - q.y0) / q.H, Z = (z - q.z0) / q.D, h = z - fl; if (X < 0 || Y < 0 || Z < 0 || X > 1 || Y > 1 || Z > 1) { b[2 * k] = 255; continue; } a[3 * k] = X * 65535; a[3 * k + 1] = Y * 65535; a[3 * k + 2] = Z * 65535; b[2 * k] = clamp((h + 1) / 0.0216, 0, 254); b[2 * k + 1] = h > 0.3 && h < 1.8 ? 255 : 0; } on?.(got / (N * 12)); }
    if (ac.signal.aborted) return 0; this.cloud(a, b, k); this.data = { a, b, n: k }; return k;
  }
  /** 도면 그림(벽·실내)을 바닥에 깐다 */
  paint(walls, room, [W, H]) {
    const k = Math.min(40, 4096 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.ceil(W * k); c.height = Math.ceil(H * k); const g = c.getContext('2d'); g.scale(k, k);
    const path = P => { const p = new Path2D(); for (const l of P) { l.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); } return p; };
    g.fillStyle = '#e9f0f1'; g.fill(path(room), 'evenodd'); g.fillStyle = '#0f2f39'; g.fill(path(walls), 'evenodd');
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false })); m.position.set(W / 2, H / 2, -0.05); m.renderOrder = 2; if (this.sheet) this.scene.remove(this.sheet); this.sheet = m; this.scene.add(m);
  }
  road(P) { // 로봇이 걸은 길을 얇은 띠로
    const n = P.length / 2, v = new Float32Array(n * 6), ix = []; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), dx = P[2 * b] - P[2 * a], dy = P[2 * b + 1] - P[2 * a + 1], l = Math.hypot(dx, dy) || 1, w = 0.07; v.set([P[2 * i] - dy / l * w, P[2 * i + 1] + dx / l * w, 0.25, P[2 * i] + dy / l * w, P[2 * i + 1] - dx / l * w, 0.25], i * 6); if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(ix); this.ribbon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: lin('#ff4f8b'), side: THREE.DoubleSide, transparent: true })); this.ribbon.frustumCulled = false; this.ribbon.renderOrder = 3; this.scene.add(this.ribbon);
  }
  grow(f) { if (this.ribbon) { const g = this.ribbon.geometry; g.setDrawRange(0, Math.floor(g.index.count * clamp(f, 0, 1) / 6) * 6); this.dirty = true; } }
  showRoad(on) { if (this.ribbon) { this.ribbon.visible = on; this.dirty = true; } }
  setMorph(t) { this.morph = t; this.pose(); }
  /** t에 따라 바닥에 눕히고 종이 색으로 바꾼다 */
  melt(e) { this.u.uT.value = e; this.bg = NIGHT.clone().lerp(PAPER, THREE.MathUtils.smoothstep(e, 0.34, 0.64)); if (this.sheet) this.sheet.material.opacity = THREE.MathUtils.smoothstep(e, 0.62, 1); this.dirty = true; }
  /** 건물이 화면에 꽉 차는 카메라 자리. phi 기울기, az 방위, fov, pad 여백(왼·위·오·아래) */
  fit(phi, az, fov, [pl, pt, pr, pb], zoom = 1) {
    const [W, H] = this.size, asp = this.cam.aspect, fx = 1 - pl - pr, fy = 1 - pt - pb, half = Math.tan(fov * Math.PI / 360), c = Math.cos(az), s = Math.sin(az), dir = [Math.sin(phi) * c, Math.sin(phi) * s, Math.cos(phi)], rt = [-s, c, 0], up = [-Math.cos(phi) * c, -Math.cos(phi) * s, Math.sin(phi)]; let D = 1;
    for (const [x, y] of [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]]) { const a = Math.abs(x * rt[0] + y * rt[1]), b = Math.abs(x * up[0] + y * up[1]), d = x * dir[0] + y * dir[1]; D = Math.max(D, a / (half * asp * fx) + d, b / (half * fy) + d); } // 네 모서리가 모두 들어오는 거리
    D /= zoom; const sx = (pr - pl) / 2 * 2 * half * D * asp, sy = (pt - pb) / 2 * 2 * half * D, at = new THREE.Vector3(W / 2 + rt[0] * sx + up[0] * sy, H / 2 + rt[1] * sx + up[1] * sy, up[2] * sy), pos = new THREE.Vector3(...dir).multiplyScalar(D).add(at);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(rt[0], up[0], dir[0], 0, rt[1], up[1], dir[1], 0, rt[2], up[2], dir[2], 0, 0, 0, 0, 1)); return { pos, at, q, fov, D };
  }
  use({ pos, q, fov, D }) { const c = this.cam; c.position.copy(pos); c.quaternion.copy(q); c.fov = fov; c.near = Math.max(0.15, D * 0.04); c.far = D * 4 + 200; c.updateProjectionMatrix(); this.dirty = true; }
  pose() {
    if (!this.size) return; const t = this.morph, e = ease(t); if (this.free) { this.dirty = true; return; } this.melt(e);
    if (!this.ctl || this.ctl.enabled === false || t > 0 || !this.placed) { const pad = this.pad.map((v, i) => mix(v, (this.padTop || this.pad)[i], e)), f = this.fit(mix(this.tilt, 0.0001, e), mix(this.az, this.azTop, e), mix(30, 5, e), pad); this.use(f); if (this.ctl) { this.ctl.target.copy(f.at); this.placed = true; } }
  }
  reset() { this.placed = false; this.pose(); }
  look(kind) { this.placed = false; const h = [this.tilt, this.az], k = { tilt: h, top: [0.0001, -Math.PI / 2], low: [1.34, -Math.PI / 2 - 0.35], end: [1.1, -Math.PI / 2 - 1.25] }[kind]; [this.tilt, this.az] = k; this.pose(); [this.tilt, this.az] = h; }
  animate(to, ms = 1500, on) { cancelAnimationFrame(this.af); if (calm) { this.setMorph(to); on?.(to); return Promise.resolve(); } const a = this.morph, t0 = performance.now(), T = ms * Math.abs(to - a); return new Promise(ok => { const f = n => { const k = T ? clamp((n - t0) / T, 0, 1) : 1; this.setMorph(mix(a, to, k)); on?.(this.morph); k < 1 ? this.af = requestAnimationFrame(f) : ok(); }; this.af = requestAnimationFrame(f); }); }
  stop() { cancelAnimationFrame(this.af); }
  /** 화면 위 한 점 아래에 있는 지도 점을 찾는다 → [x, y, z] (도면 좌표, 바닥 0) */
  pick(mx, my, tol = 9) {
    const d = this.data, m = this.map; if (!d || !m) return null; const q = m.pts, M = new THREE.Matrix4().multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse).elements, w = this.canvas.clientWidth, h = this.canvas.clientHeight, cut = this.u.uCut.value; let best = null, bs = Infinity; const N = Math.min(d.n, this.points.geometry.drawRange.count);
    for (let i = 0; i < N; i++) { if (d.b[2 * i] * 0.0216 - 1 > cut) continue; const x = d.a[3 * i] / 65535 * q.W + this.shift[0], y = d.a[3 * i + 1] / 65535 * q.H + this.shift[1], z = d.a[3 * i + 2] / 65535 * q.D - 3, W = M[3] * x + M[7] * y + M[11] * z + M[15]; if (W <= 0) continue; const X = ((M[0] * x + M[4] * y + M[8] * z + M[12]) / W + 1) / 2 * w - mx, Y = (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / W) / 2 * h - my, r = X * X + Y * Y; if (r > tol * tol) continue; const s = W * (1 + r / (tol * tol) * 0.02); if (s < bs) { bs = s; best = [x, y, z]; } } return best;
  }
}
