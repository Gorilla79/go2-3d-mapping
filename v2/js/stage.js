// 3D 점 지도 화면. morph(0=입체, 1=도면) 값 하나로 점들이 바닥에 눕고 카메라가 위로 올라간다.
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { calm, clamp, mix, ease, polys, stream } from './util.js';

THREE.ColorManagement.enabled = false; // 색을 적은 그대로 화면에 낸다
const NIGHT = new THREE.Color('#0d2a33'), PAPER = new THREE.Color('#ffffff');
export const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

const vert = `
attribute vec3 a; attribute vec2 b;
uniform vec3 uBox; uniform float uZ, uT, uCut, uSize, uScale, uMode, uMax;
varying vec3 vC; varying float vA;
float rnd(float n){ return fract(sin(n*12.9898)*43758.5453); }
vec3 ramp(float h){
  vec3 c = mix(vec3(.075,.235,.28), vec3(.13,.50,.53), smoothstep(-.1,.35,h));
  c = mix(c, vec3(.50,.82,.77), smoothstep(.4,1.25,h));
  return mix(c, vec3(1.,.96,.84), smoothstep(1.2,2.1,h)); }
vec3 spectrum(float t){ t=clamp(t,0.,1.); return clamp(vec3(abs(t*6.-3.)-1., 2.-abs(t*6.-2.5), 2.-abs(t*6.-4.6)),0.,1.)*.85+.1; }
void main(){
  float h = b.x*255.*.0216-1., wall = step(.9,b.y);
  vec3 p = vec3(a.x*uBox.x, a.y*uBox.y, (a.z*uBox.z+uZ)*(1.-uT));
  vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
  gl_PointSize = clamp(uSize*uScale/-mv.z, 1., 14.);
  vec3 c = uMode<.5 ? ramp(h) : uMode<1.5 ? spectrum((h+.1)/2.6) : vec3(.80,.90,.90);
  vC = mix(c, vec3(.07,.2,.25), smoothstep(.35,.8,uT));
  float keep = mix(1., wall*step(h,1.8)*step(.3,h), smoothstep(.1,.75,uT)) * (1.-smoothstep(.8,1.,uT));
  vA = (h>uCut || rnd(float(gl_VertexID%65521))>=keep*1.0001) ? 0. : 1.;
  if(vA<.5) gl_Position = vec4(2.,2.,2.,1.);
}`;
const frag = `varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-.5; if(dot(d,d)>.27) discard; gl_FragColor=vec4(vC,1.); }`;

export class Stage {
  constructor(canvas, { orbit = false } = {}) {
    this.canvas = canvas; this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, 0.5, 2000); this.cam.up.set(0, 0, 1);
    this.u = { uBox: { value: new THREE.Vector3(1, 1, 10) }, uZ: { value: -3 }, uT: { value: 0 }, uCut: { value: 1.9 }, uSize: { value: 0.075 }, uScale: { value: 1 }, uMode: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag });
    this.morph = 0; this.az = -Math.PI / 2 - 0.5; this.azTop = -Math.PI / 2; this.tilt = 1.0; this.pad = [0.06, 0.1, 0.06, 0.1]; this.dirty = true;
    if (orbit) { this.ctl = new OrbitControls(this.cam, canvas); this.ctl.enableDamping = !calm; this.ctl.dampingFactor = 0.12; this.ctl.maxPolarAngle = 1.5; this.ctl.minDistance = 3; this.ctl.maxDistance = 1500; this.ctl.zoomToCursor = true; this.ctl.addEventListener('change', () => { this.dirty = true; }); }
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas.parentElement); this.resize();
    this.vis = true; new IntersectionObserver(e => { this.vis = e[0].isIntersecting; }).observe(canvas);
    const loop = t => { requestAnimationFrame(loop); if (!this.vis || canvas.hidden || !canvas.clientWidth) return; this.ctl?.enabled && this.ctl.update(); this.tick?.(t); if (this.dirty) { this.dirty = false; this.gl.render(this.scene, this.cam); } }; requestAnimationFrame(loop);
  }
  resize() { const p = this.canvas.parentElement, w = p.clientWidth, h = p.clientHeight; if (!w || !h) return; const r = Math.min(2, devicePixelRatio || 1); this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.pose(); }
  clear() { for (const o of ['points', 'sheet', 'ribbon', 'dot']) if (this[o]) { this.scene.remove(this[o]); this[o].geometry.dispose(); this[o].material.map?.dispose(); if (o !== 'points') this[o].material.dispose(); this[o] = null; } }
  /** 좌표는 도면 좌표(왼쪽 아래 0,0, m)로 맞춘다 */
  setMap(m) {
    this.abort?.abort(); this.clear(); this.map = m; this.size = m.size; const q = m.pts, res = m.col.res, ox = m.col.u0 + m.box.x0 * res, oy = m.col.v0 + m.box.y0 * res;
    this.u.uBox.value.set(q.W, q.H, q.D); this.u.uZ.value = -3; this.shift = [q.x0 - ox, q.y0 - oy]; this.paint(polys(m.walls), polys(m.room), m.size); if (m.path) this.road(m.path); this.pose();
  }
  cloud(a, b, n) { const g = new THREE.BufferGeometry(); g.setAttribute('a', new THREE.BufferAttribute(a, 3, true)); g.setAttribute('b', new THREE.BufferAttribute(b, 2, true)); g.setDrawRange(0, n); this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.position.set(this.shift[0], this.shift[1], 0); this.scene.add(this.points); this.dirty = true; }
  /** 점을 받는 대로 그린다. 순서가 섞여 있어서 앞부분만 와도 전체 모양이 보인다 */
  async load(m, { max = Infinity, on } = {}) {
    this.setMap(m); const ac = this.abort = new AbortController(), N = Math.min(m.points, max), a = new Uint16Array(N * 3), b = new Uint8Array(N * 2); this.cloud(a, b, 0); const G = this.points.geometry; let done = 0;
    const put = (buf, got, total) => { const k = Math.floor(got / 8); if (ac.signal.aborted || k <= done) return; const s = new DataView(buf.buffer, buf.byteOffset); for (let i = done; i < k; i++) { const o = i * 8; a[3 * i] = s.getUint16(o, true); a[3 * i + 1] = s.getUint16(o + 2, true); a[3 * i + 2] = s.getUint16(o + 4, true); b[2 * i] = buf[o + 6]; b[2 * i + 1] = buf[o + 7]; } for (const [A, n] of [[G.attributes.a, 3], [G.attributes.b, 2]]) { A.addUpdateRange(done * n, (k - done) * n); A.needsUpdate = true; } done = k; G.setDrawRange(0, k); this.dirty = true; on?.(got / total); };
    await stream(`maps/${m.id}.pts.bin`, m.points * 8, put, ac.signal, N * 8); this.data = { a, b, n: done }; return done;
  }
  /** 도면 그림(벽·실내)을 바닥에 깐다 */
  paint(walls, room, [W, H]) {
    const k = Math.min(40, 4096 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.ceil(W * k); c.height = Math.ceil(H * k); const g = c.getContext('2d'); g.scale(k, k);
    const path = P => { const p = new Path2D(); for (const l of P) { l.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); } return p; };
    g.fillStyle = '#e6eff1'; g.fill(path(room), 'evenodd'); g.fillStyle = '#12343f'; g.fill(path(walls), 'evenodd');
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false })); m.position.set(W / 2, H / 2, -0.05); m.renderOrder = 2; if (this.sheet) this.scene.remove(this.sheet); this.sheet = m; this.scene.add(m);
  }
  road(P) { // 로봇이 걸은 길을 얇은 띠로
    const n = P.length / 2, v = new Float32Array(n * 6), ix = []; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), dx = P[2 * b] - P[2 * a], dy = P[2 * b + 1] - P[2 * a + 1], l = Math.hypot(dx, dy) || 1, w = 0.085; v.set([P[2 * i] - dy / l * w, P[2 * i + 1] + dx / l * w, 0.25, P[2 * i] + dy / l * w, P[2 * i + 1] - dx / l * w, 0.25], i * 6); if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(ix); this.ribbon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff4f8b', side: THREE.DoubleSide, transparent: true })); this.ribbon.renderOrder = 3; this.scene.add(this.ribbon);
  }
  grow(f) { if (this.ribbon) { const g = this.ribbon.geometry; g.setDrawRange(0, Math.floor(g.index.count * clamp(f, 0, 1) / 6) * 6); this.dirty = true; } }
  showRoad(on) { if (this.ribbon) { this.ribbon.visible = on; this.dirty = true; } }
  setMorph(t) { this.morph = t; this.pose(); }
  /** 화면에 건물이 꽉 차도록 카메라를 놓는다. t에 따라 비스듬한 시점 → 바로 위 */
  pose() {
    if (!this.map && !this.size) return; const t = this.morph, e = ease(t), [W, H] = this.size, [pl, pt, pr, pb] = this.pad.map((v, i) => mix(v, (this.padTop || this.pad)[i], e)); this.u.uT.value = e; const asp = this.cam.aspect;
    if (!this.ctl || this.ctl.enabled === false || t > 0 || !this.placed) {
      const phi = mix(this.tilt, 0.0001, e), fov = mix(30, 5, e), fx = 1 - pl - pr, fy = 1 - pt - pb, half = Math.tan(fov * Math.PI / 360);
      // 기울어진 바닥 사각형의 네 모서리가 모두 들어오는 거리를 찾는다
      const az = mix(this.az, this.azTop, e), c = Math.cos(az), s = Math.sin(az), dir = [Math.sin(phi) * c, Math.sin(phi) * s, Math.cos(phi)], rt = [-s, c, 0], up = [-Math.cos(phi) * c, -Math.cos(phi) * s, Math.sin(phi)]; let D = 1;
      for (const [x, y] of [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]]) { const a = Math.abs(x * rt[0] + y * rt[1]), b = Math.abs(x * up[0] + y * up[1]), d = x * dir[0] + y * dir[1]; D = Math.max(D, a / (half * asp * fx) + d, b / (half * fy) + d); }
      if (this.zoom) D /= mix(this.zoom, 1, e); const vw = 2 * half * D * asp, vh = 2 * half * D, sx = (pr - pl) / 2 * vw, sy = (pt - pb) / 2 * vh;
      const cx = W / 2 + rt[0] * sx + up[0] * sy, cy = H / 2 + rt[1] * sx + up[1] * sy; this.cam.fov = fov; this.cam.near = Math.max(0.2, D * 0.05); this.cam.far = D * 4 + 200; this.cam.position.set(cx + dir[0] * D, cy + dir[1] * D, dir[2] * D + up[2] * sy); this.cam.up.set(0, 0, 1);
      if (this.ctl) { this.ctl.target.set(cx, cy, up[2] * sy); this.placed = true; } const m = new THREE.Matrix4().set(rt[0], up[0], dir[0], 0, rt[1], up[1], dir[1], 0, rt[2], up[2], dir[2], 0, 0, 0, 0, 1); this.cam.quaternion.setFromRotationMatrix(m); this.cam.updateProjectionMatrix();
    }
    this.u.uScale.value = this.gl.domElement.height / (2 * Math.tan(this.cam.fov * Math.PI / 360)); this.scene.background = NIGHT.clone().lerp(PAPER, THREE.MathUtils.smoothstep(e, 0.3, 0.9)); if (this.sheet) this.sheet.material.opacity = THREE.MathUtils.smoothstep(e, 0.62, 1); if (this.ribbon) this.ribbon.material.opacity = 1; this.dirty = true;
  }
  reset() { this.placed = false; this.pose(); }
  look(kind) { this.placed = false; const h = [this.tilt, this.az], k = { tilt: h, top: [0.0001, -Math.PI / 2], low: [1.34, -Math.PI / 2 - 0.35], end: [1.1, -Math.PI / 2 - 1.25] }[kind]; [this.tilt, this.az] = k; this.pose(); [this.tilt, this.az] = h; }
  animate(to, ms = 1500, on) { cancelAnimationFrame(this.af); if (calm) { this.setMorph(to); on?.(to); return Promise.resolve(); } const a = this.morph, t0 = performance.now(), T = ms * Math.abs(to - a); return new Promise(ok => { const f = n => { const k = T ? clamp((n - t0) / T, 0, 1) : 1; this.setMorph(mix(a, to, k)); on?.(this.morph); k < 1 ? this.af = requestAnimationFrame(f) : ok(); }; this.af = requestAnimationFrame(f); }); }
  stop() { cancelAnimationFrame(this.af); }
}
export { THREE };
