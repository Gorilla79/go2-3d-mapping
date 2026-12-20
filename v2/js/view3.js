// 3D 화면의 바탕: 사실적인 빛 계산, 깊이 음영, 이름표, 돌려 보기.
// 장면은 선형 색으로 그린 뒤 마지막에 한 번만 화면 색으로 바꾼다. 그래서 점 지도 색은 적은 그대로 나오고, 물체에는 빛이 자연스럽게 얹힌다.
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { calm, clamp, mix, ease, el } from './util.js';

THREE.ColorManagement.enabled = false;
export { THREE };
export const lin = c => new THREE.Color(c).convertSRGBToLinear();
export const NIGHT = lin('#0a1f27'), PAPER = lin('#ffffff');
export const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

const post = `
precision highp float; varying vec2 uv2; uniform sampler2D tC, tD, tB; uniform vec2 px; uniform float near, far, str, vig, rad, tone, expo, glow, fade; uniform vec3 fb;
float L(vec2 p){ float d=texture2D(tD,p).x; return d>=1. ? 0. : log2(2.*near*far/(far+near-(2.*d-1.)*(far-near))); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 oetf(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,vec3(0.)),vec3(.41666))-.055, step(.0031308,c)); }
void main(){ vec4 c=texture2D(tC,uv2); float z=L(uv2), s=0.;
  if(z!=0. && str>0.){ for(int i=0;i<8;i++){ float k=float(i)*.7854+.39; vec2 o=vec2(cos(k),sin(k))*px*(i%2==0?rad:rad*2.2); float n=L(uv2+o); if(n!=0.) s+=max(0.,z-n); else s+=.004; } c.rgb*=max(.1,exp(-s*str)); }
  if(glow>0.) c.rgb+=texture2D(tB,uv2).rgb*glow;
  if(tone>0.) c.rgb=mix(c.rgb,aces(c.rgb*expo),tone);
  vec2 q=uv2-.5; vec3 o=oetf(clamp(c.rgb,0.,1.)); if(tone>0.){ float l=dot(o,vec3(.3,.59,.11)); o=mix(vec3(l),o,1.14); o=mix(o,o*o*(3.-2.*o),.22); } o=mix(fb,o,fade); o*=1.-vig*dot(q,q)*1.5; o+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; gl_FragColor=vec4(o,1.); }`;
const blurF = `precision highp float; varying vec2 uv2; uniform sampler2D tC; uniform vec2 d; uniform float th;
void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-4;i<=4;i++){ float k=exp(-float(i*i)/9.); vec3 c=texture2D(tC,uv2+d*float(i)).rgb; if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*1.8,l); c=min(c,vec3(3.)); } s+=c*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`;
const vs = 'varying vec2 uv2; void main(){ uv2=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

/** 은은한 실내 조명 환경(반사용). 화면마다 한 번만 만든다 */
function studio(gl) {
  const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 10), new THREE.MeshBasicMaterial({ color: lin('#2b4a54'), side: THREE.BackSide })); s.add(box); const p = (c, k, w, h, x, y, z, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  p('#ffffff', 9, 12, 2.2, 0, 3, 4.8); p('#ffffff', 7, 12, 1.6, 0, -4, 4.8); p('#ffe9cf', 5, 5, 4, -9, 0, 1.5, 0, Math.PI / 2); p('#bfe6ee', 3.5, 5, 4, 9, 2, 0.5, 0, Math.PI / 2); p('#0c1c22', 1, 20, 20, 0, 0, -4.9);
  const g = new THREE.PMREMGenerator(gl), t = g.fromScene(s, 0.03).texture; g.dispose(); return t;
}

export class View3 {
  constructor(canvas, { orbit = false, lit = true, shadow = false, glow = 0, tone = 1 } = {}) {
    this.canvas = canvas; const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.toneMapping = THREE.NoToneMapping;
    this.half = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float'); if (shadow) { gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; }
    this.scene = new THREE.Scene(); if (lit) this.scene.environment = studio(gl); this.cam = new THREE.PerspectiveCamera(30, 1, 0.5, 2000); this.cam.up.set(0, 0, 1); this.bg = lit && tone ? lin('#17404d') : NIGHT.clone(); this.shade = lit ? 0 : 1; this.vig = 0.75; this.glow = glow; this.dirty = true;
    const v = x => ({ value: x }); this.p = { tC: v(null), tD: v(null), tB: v(null), px: v(new THREE.Vector2()), near: v(1), far: v(10), str: v(1), vig: v(0.6), rad: v(1.4), tone: v(tone), expo: v(0.5), glow: v(glow), fade: v(1), fb: v(new THREE.Vector3(10 / 255, 31 / 255, 39 / 255)) };
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const quad = (fragmentShader, uniforms) => { const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader, depthTest: false, depthWrite: false })), s = new THREE.Scene(); m.frustumCulled = false; s.add(m); return s; };
    this.quad = quad(post, this.p); this.qc = new THREE.Camera(); if (glow) { this.bu = { tC: v(null), d: v(new THREE.Vector2()), th: v(0) }; this.bq = quad(blurF, this.bu); }
    if (orbit) { const c = this.ctl = new OrbitControls(this.cam, canvas); c.enableDamping = !calm; c.dampingFactor = 0.1; c.maxPolarAngle = 1.5; c.addEventListener('change', () => { this.dirty = true; }); }
    this.labels = []; this.box = canvas.parentElement; this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.box);
    this.q = 1; this.vis = true; this.io = new IntersectionObserver(e => { this.vis = e[0].isIntersecting; this.dirty = true; }); this.io.observe(canvas);
    // 그래픽 장치가 끊기면 기다렸다가 다시 만든다
    canvas.addEventListener('webglcontextlost', e => { if (this.dead) return; e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { if (this.dead) return; this.lost = false; if (lit) this.scene.environment = studio(gl); this.rt = null; this.resize(); });
    // 느린 기기에서는 움직이는 동안 해상도를 낮춘다
    let last = 0, busy = false, slow = 0; const loop = t => { if (this.dead) return; requestAnimationFrame(loop); if (this.lost || !this.vis || !canvas.clientWidth) { last = t; busy = false; return; } const gap = t - last; if (busy && this.dirty && gap < 600) { slow = gap > 42 ? slow + 1 : Math.max(0, slow - 2); if (slow > 22 && this.q > 0.65 && clamp(devicePixelRatio || 1, 1, 2) * this.q > 0.85) { this.q -= 0.2; slow = 0; this.resize(); } } busy = this.dirty; const dt = Math.min(0.1, (t - last) / 1000 || 0.016); last = t; if (this.ctl?.enabled) this.ctl.update(); if (this.fly) this.flyStep(dt); this.tick?.(t, dt); if (this.dirty) { this.dirty = false; this.render(); this.place(); this.after?.(); } }; requestAnimationFrame(loop);
  }
  dispose() { this.dead = true; this.ro.disconnect(); this.io.disconnect(); this.ctl?.dispose(); this.scene.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } }); this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.b1?.dispose(); this.b2?.dispose(); this.gl.dispose(); this.gl.forceContextLoss(); }
  resize() {
    if (!this.p) return; const w = this.box.clientWidth, h = this.canvas.clientHeight || this.box.clientHeight; if (!w || !h) return; const r = clamp(devicePixelRatio || 1, 1, 2) * this.q; this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const W = Math.round(w * r), H = Math.round(h * r); if (!this.rt || this.rt.width !== W || this.rt.height !== H) {
      this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: this.half ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: r < 1.6 ? 4 : 2, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.p.tC.value = this.rt.texture; this.p.tD.value = this.rt.depthTexture; this.p.px.value.set(1 / W, 1 / H); this.p.rad.value = 1.05 * r;
      if (this.glow) { this.b1?.dispose(); this.b2?.dispose(); const o = { type: this.half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false }; this.b1 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, o); this.b2 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, o); this.p.tB.value = this.b1.texture; }
    } this.dpr = r; this.sized?.(w, h); this.dirty = true;
  }
  render() {
    if (!this.rt) return this.resize(); const c = this.cam, g = this.gl; g.setClearColor(this.bg, 1); this.p.near.value = c.near; this.p.far.value = c.far; this.p.str.value = this.shade * 30 * clamp(c.fov / 30, 0.2, 1.4); this.p.vig.value = this.vig; this.p.glow.value = this.glow; this.before?.(); g.setRenderTarget(this.rt); g.render(this.scene, c);
    if (this.glow) { const { tC, d, th } = this.bu, pass = (from, to, x, y, t) => { tC.value = from; d.value.set(x, y); th.value = t; g.setRenderTarget(to); g.render(this.bq, this.qc); }, x = 1 / this.b1.width, y = 1 / this.b1.height; pass(this.rt.texture, this.b2, x, 0, 0.9); pass(this.b2.texture, this.b1, 0, y, 0); pass(this.b1.texture, this.b2, x * 2.4, 0, 0); pass(this.b2.texture, this.b1, 0, y * 2.4, 0); }
    g.setRenderTarget(null); g.render(this.quad, this.qc);
  }
  /** 장면의 한 점을 따라다니는 이름표 */
  label(text, pos, cls = '') { const n = el('span', { class: 'lb3 ' + cls }); n.append(...[].concat(text)); this.box.append(n); const L = { n, pos: Array.isArray(pos) ? new THREE.Vector3(...pos) : pos, on: true, set: t => { if (n.textContent !== t) n.textContent = t; }, show: b => { L.on = b; this.dirty = true; } }; this.labels.push(L); this.dirty = true; return L; }
  place() { const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new THREE.Vector3(); for (const L of this.labels) { v.copy(L.pos).project(this.cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h, ok = L.on && v.z < 1 && x > -30 && x < w + 30 && y > 26 && y < h + 6; L.n.style.visibility = ok ? 'visible' : 'hidden'; if (ok) { const b = L.n.offsetWidth, c = L.n.classList.contains('c'), l = c ? b / 2 + 6 : -4, r = c ? w - b / 2 - 6 : w - b - 16; L.n.style.transform = `translate(${Math.max(l, Math.min(r, x)).toFixed(1)}px, ${y.toFixed(1)}px)`; } } }
  toScreen([x, y, z]) { const v = new THREE.Vector3(x, y, z).project(this.cam); return v.z > 1 ? null : [(v.x + 1) / 2 * this.canvas.clientWidth, (1 - v.y) / 2 * this.canvas.clientHeight]; }
  /** 카메라를 at에서 거리 d, 방위 az, 높이각 elv에 둔다. 화면이 좁으면 조금 물러선다 */
  view(at, d, az, elv, fov = 32) { const a = this.box.clientWidth / (this.canvas.clientHeight || 1), k = a < 1.35 ? Math.min(2, 1.35 / a) ** 0.85 : 1, D = d * k, c = Math.cos(elv); return { at: new THREE.Vector3(...at), pos: new THREE.Vector3(at[0] + D * c * Math.cos(az), at[1] + D * c * Math.sin(az), at[2] + D * Math.sin(elv)), fov }; }
  set(v) { const c = this.cam; c.position.copy(v.pos); c.fov = v.fov; c.near = Math.max(0.05, v.pos.distanceTo(v.at) * 0.03); c.far = v.pos.distanceTo(v.at) * 8 + 120; c.lookAt(v.at); c.updateProjectionMatrix(); if (this.ctl) this.ctl.target.copy(v.at); this.cur = v; this.dirty = true; }
  go(v, s = 1.4) { if (calm || !this.cur) return this.set(v); this.fly = { a: { at: (this.ctl?.target || this.cur.at).clone(), pos: this.cam.position.clone(), fov: this.cam.fov }, b: v, t: 0, s }; }
  flyStep(dt) { const f = this.fly; f.t = Math.min(1, f.t + dt / f.s); const e = ease(f.t); this.set({ at: f.a.at.clone().lerp(f.b.at, e), pos: f.a.pos.clone().lerp(f.b.pos, e), fov: mix(f.a.fov, f.b.fov, e) }); if (f.t >= 1) this.fly = null; }
}
