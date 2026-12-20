// 2D 도면 고치기: 벽 긋기, 지우기, 칠하기, 구역 지우기, 한 번에 정리하기, 되돌리기
// 계산은 grid.js가 하고, 여기서는 손가락·마우스와 그림만 다룬다. 지도 화면(map.js)이 저장과 내보내기를 맡는다.
import { $, $$, el, T, clamp, num, choose, toast } from './util.js';
import { PAPER } from './plan.js';
import { OUT, FREE, WALL, KEEP, TODO, settle, zones, dropZone, pieces, openEdges, straighten, tilt, lineCells, strokeCells } from './grid.js';

const HINT = {
  hand: ['이동', '끌면 움직이고, 휠이나 두 손가락으로 확대합니다. 다른 도구를 쓰다가도 스페이스를 누른 채 끌면 움직입니다.'],
  line: ['벽 긋기', '시작점에서 끝점까지 끄세요. 가로나 세로에 가까우면 반듯하게 맞춰지고, 끝이 벽에 가까우면 이어 붙습니다. Shift를 누르면 맞추지 않습니다.'],
  erase: ['벽 지우개', '문질러서 벽을 지웁니다. 지운 자리는 둘레와 같은 칸이 됩니다.'],
  brush: ['칠하기', '고른 칸으로 칠합니다. PGM에는 벽 0, 빈 바닥 254, 바깥 205로 저장됩니다.'],
  box: ['네모로 고르기', '고칠 곳을 네모로 끌어 고른 다음, 지도 아래쪽에서 할 일을 누르세요.'],
  zone: ['구역 지우기와 채우기', '새어 나간 바닥을 누르면 그 구역만 지우고 틈을 벽으로 막습니다. 벽에 둘러싸인 바깥을 누르면 빈 바닥이 됩니다.'],
};
const KEY = { v: 'hand', l: 'line', e: 'erase', b: 'brush', r: 'box', g: 'zone' };
const rgb = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };

export class Editor {
  constructor(pv, on) {
    this.pv = pv; this.call = on; this.on = false; this.g = null; this.t = 'hand'; this.val = { th: 0.15, er: 0.5, br: 0.4, paint: FREE, gap: 0.8 }; this.auto = { zones: 0.5, bits: 0.8 }; this.cv = document.createElement('canvas'); this.hi = document.createElement('canvas'); this.hist = []; this.at = 0;
    for (const b of $$('#etools [data-t]')) b.addEventListener('click', () => this.tool(b.dataset.t)); $('#eUndo').addEventListener('click', () => this.undo()); $('#eRedo').addEventListener('click', () => this.redo());
    const R = (id, k, f, then) => { const i = $('#' + id), o = $(`#${id}Out`), w = () => { this.val[k] = +i.value; o.textContent = f(+i.value); then?.(); pv.redraw(); }; i.addEventListener('input', w); o.textContent = f(+i.value); this.val[k] = +i.value; }, cm = v => v < 1 ? `${Math.round(v * 100)} cm` : `${v.toFixed(1)} m`;
    R('eTh', 'th', cm); R('eEr', 'er', cm); R('eBr', 'br', cm); R('eGap', 'gap', cm, () => { this.Z = this.Zo = null; this.hot = -1; this.hiOn = false; }); choose($('#ePaint'), v => { this.val.paint = +v; });
    for (const b of $$('#autos button')) b.addEventListener('click', () => this.pre?.a === b.dataset.a ? this.drop() : this.tidy(b.dataset.a)); for (const [id, k] of [['aZone', 'zones'], ['aBits', 'bits']]) { const i = $('#' + id), o = $(`#${id}Out`); o.textContent = cm(+i.value); this.auto[k] = +i.value; i.addEventListener('input', () => { o.textContent = cm(+i.value); this.auto[k] = +i.value; if (this.pre?.a === k) { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.tidy(k)); } }); }
    $('#eBar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.act(b.dataset.x); }); addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => { if (e.key === ' ') { pv.space = false; this.cursor(); } });
  }
  // ---- 지도 싣기 ----
  /** base: 변환이 만든 칸 지도. ov: 예전에 고친 칸(KEEP이면 그대로) */
  load(base, meta, ov) { this.g0 = base; this.g = base.slice(); Object.assign(this, { w: meta.w, h: meta.h, res: meta.res, meta, hist: [], at: 0, turn: null, Z: null, Zo: null, sel: null, pre: null, k: 0, hiOn: false, hot: -1 }); if (ov) for (let i = 0; i < ov.length; i++) if (ov[i] !== KEEP) this.g[i] = ov[i]; this.tally(); }
  clear() { this.g = this.g0 = null; this.count = 0; this.hist = []; this.at = 0; }
  edits() { const o = new Uint8Array(this.g.length).fill(KEEP); for (let i = 0; i < o.length; i++) if (this.g[i] !== this.g0[i]) o[i] = this.g[i]; return o; }
  tally() { let n = 0; for (let i = 0; i < this.g.length; i++) if (this.g[i] !== this.g0[i]) n++; this.count = n; this.state(); }
  state() { $('#eUndo').disabled = !this.at; $('#eRedo').disabled = this.at >= this.hist.length; $('#eCount').textContent = this.count ? T`고친 칸 ${num(this.count)}개, ${(this.count * this.res * this.res).toFixed(1)} m²` : T('아직 고친 곳이 없습니다'); $('#eReset').disabled = !this.count; }
  start() { this.on = true; this.pv.roomFor(76); this.pv.tool = this; this.pv.layer = (g, s, c) => this.draw(g, s, c); this.pv.over = g => this.marks(g); this.k = 0; this.tool(this.t); this.state(); }
  stop() { this.cancel(); this.drop(); this.on = false; this.pv.tool = this.pv.layer = this.pv.over = null; this.pv.space = false; this.cursor(); }

  // ---- 고친 내용 기록 ----
  /** before에서 지금까지 달라진 네모만 기록한다 */
  commit(before) {
    const { w, h, g } = this; let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (g[i] !== before[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    if (x1 < 0) return false; const W = x1 - x0 + 1, H = y1 - y0 + 1, a = new Uint8Array(W * H), b = new Uint8Array(W * H); for (let y = 0; y < H; y++) { const s = (y + y0) * w + x0; a.set(before.subarray(s, s + W), y * W); b.set(g.subarray(s, s + W), y * W); }
    this.hist.length = this.at; this.hist.push({ x0, y0, W, H, a, b }); this.at++; let sum = 0; for (let i = this.hist.length - 1; i >= 0; i--) { sum += 2 * this.hist[i].W * this.hist[i].H; if (sum > 12e7 || this.hist.length - i > 200) { this.hist.splice(0, i + 1); this.at = this.hist.length; break; } } this.changed(x0, y0, x1 + 1, y1 + 1); return true;
  }
  changed(x0, y0, x1, y1) { this.Z = this.Zo = null; this.hot = -1; this.hiOn = false; this.paint(x0, y0, x1, y1); this.tally(); this.call.change?.(); this.pv.redraw(); }
  put(o, d) { for (let y = 0; y < o.H; y++) this.g.set(d.subarray(y * o.W, (y + 1) * o.W), (y + o.y0) * this.w + o.x0); this.changed(o.x0, o.y0, o.x0 + o.W, o.y0 + o.H); }
  undo() { this.cancel(); if (this.pre) return this.drop(); if (!this.at) return; const o = this.hist[--this.at]; this.put(o, o.a); }
  redo() { this.drop(); if (this.at >= this.hist.length) return; const o = this.hist[this.at++]; this.put(o, o.b); }
  reset() { const b = this.g; this.g = this.g0.slice(); this.drop(); this.commit(b); }

  // ---- 그림 ----
  /** 멀리서 볼 때는 여러 칸을 한 점으로 묶되, 벽이 하나라도 있으면 벽으로 그려서 얇은 벽이 사라지지 않게 한다 */
  paint(x0, y0, x1, y1, c = this.cv, pick) {
    const { w, h, k } = this, g = this.pre ? this.pre.grid : this.g; if (!k) return; const X0 = Math.floor(x0 / k), X1 = Math.min(c.width, Math.ceil(x1 / k)), Y0 = Math.floor((h - y1) / k), Y1 = Math.min(c.height, Math.ceil((h - y0) / k)), W = X1 - X0, H = Y1 - Y0; if (W <= 0 || H <= 0) return; const im = new ImageData(W, H), d = new Uint32Array(im.data.buffer), P = this.pal;
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { let v; if (k === 1) { const i = (h - 1 - Y - Y0) * w + X + X0; v = pick ? pick(i) : g[i]; } else { let f = 0, n = 0; v = 0; const a = (X + X0) * k, b = (Y + Y0) * k; for (let q = b; q < b + k && q < h && v !== 2; q++) for (let p = a; p < a + k && p < w; p++) { const i = (h - 1 - q) * w + p, u = pick ? pick(i) : g[i]; if (u === 2) { v = 2; break; } if (u === 1) f++; n++; } if (v !== 2) v = f && (pick || f * 2 >= n) ? 1 : 0; } d[Y * W + X] = pick ? HI[v] : P[v]; }
    c.getContext('2d').putImageData(im, X0, Y0);
  }
  draw(ctx, s, paper) {
    const px = s * this.res, k = clamp(Math.floor(1 / px + 0.25), 1, 8), { w, h, res } = this, B = this.pv.box; if (k !== this.k || paper !== this.paper) { this.k = k; this.paper = paper; const u = c => { const [r, g, b] = rgb(c); return (255 << 24 | b << 16 | g << 8 | r) >>> 0; }; this.pal = [u(paper.bg), u(paper.room), u(paper.wall)]; for (const c of [this.cv, this.hi]) { c.width = Math.ceil(w / k); c.height = Math.ceil(h / k); } this.paint(0, 0, w, h); if (this.hiOn) this.light(this.hiOn); }
    const x = -B.x0 * res, y = this.pv.sh.H - (h - B.y0) * res, W = this.cv.width * k * res, H = this.cv.height * k * res; ctx.imageSmoothingEnabled = px * k < 1.6; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(this.cv, x, y, W, H); if (this.hiOn) ctx.drawImage(this.hi, x, y, W, H); ctx.imageSmoothingEnabled = true;
  }
  light(f) { this.hiOn = f; if (this.k) this.paint(0, 0, this.w, this.h, this.hi, f); this.pv.redraw(); }
  marks(g) {
    const pv = this.pv, s = pv.s, S = (x, y) => [pv.x + (x - pv.box.x0) * this.res * s, pv.y + (pv.sh.H - (y - pv.box.y0) * this.res) * s], p = this.p; g.save(); { const [a, b] = S(0, this.h), [c, d] = S(this.w, 0); g.beginPath(); g.rect(0, 0, pv.c.clientWidth, pv.c.clientHeight); g.rect(a, b, c - a, d - b); g.fillStyle = 'rgb(12 34 42 / .07)'; g.fill('evenodd'); } // 지도 파일의 끝
    if (this.res * s >= 11) { const a = this.cell([0, pv.c.clientHeight]), b = this.cell([pv.c.clientWidth, 0]); g.beginPath(); for (let x = Math.floor(a[0]); x <= b[0]; x++) { const q = S(x, 0)[0]; g.moveTo(q, 0); g.lineTo(q, pv.c.clientHeight); } for (let y = Math.floor(a[1]); y <= b[1]; y++) { const q = S(0, y)[1]; g.moveTo(0, q); g.lineTo(pv.c.clientWidth, q); } g.strokeStyle = 'rgb(120 140 148 / .28)'; g.lineWidth = 1; g.stroke(); }
    g.lineWidth = 2; g.strokeStyle = g.fillStyle = '#e6246b'; if (this.sel) { const [x0, y1] = S(this.sel.x0, this.sel.y0), [x1, y0] = S(this.sel.x1, this.sel.y1); g.globalAlpha = 0.07; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.globalAlpha = 1; g.setLineDash([7, 5]); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]); if (this.down && this.t === 'box') this.tag(g, (x0 + x1) / 2, y0 - 8, `${((this.sel.x1 - this.sel.x0) * this.res).toFixed(1)} × ${((this.sel.y1 - this.sel.y0) * this.res).toFixed(1)} m`); }
    if (this.L) { const { a, b } = this.L, n = Math.max(1, Math.round(this.val.th / this.res)), A = S(...a), B = S(...b); g.globalAlpha = 0.85; g.lineWidth = Math.max(2, n * this.res * s); g.lineCap = 'square'; g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.stroke(); g.globalAlpha = 1; this.tag(g, (A[0] + B[0]) / 2, Math.min(A[1], B[1]) - 14, `${(Math.hypot(b[0] - a[0], b[1] - a[1]) * this.res).toFixed(2)} m`); }
    if (p && !pv.space && !pv.measure && !this.pre && (this.t === 'erase' || this.t === 'brush')) { const [x, y] = S(...p), r = Math.max(2, (this.t === 'erase' ? this.val.er : this.val.br) / 2 * s); for (const [c, l] of [['#fff', 3.5], ['#e6246b', 1.6]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); } }
    g.restore();
  }
  tag(g, x, y, t) { g.font = '700 14px "Wanted Sans Variable",sans-serif'; const w = g.measureText(t).width; x = clamp(x, w / 2 + 14, this.pv.c.clientWidth - w / 2 - 14); y = Math.max(34, y); g.fillStyle = '#e6246b'; g.beginPath(); g.roundRect(x - w / 2 - 10, y - 24, w + 20, 25, 12.5); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(t, x, y - 6.5); g.textAlign = 'left'; }
  cell([px, py]) { const p = this.pv, m = p.m([px, py]); return [m[0] / this.res + p.box.x0, m[1] / this.res + p.box.y0]; }
  cursor() { const c = this.pv.c; c.classList.toggle('draw', this.on && this.t !== 'hand' && !this.pv.space); c.classList.toggle('tap', this.on && this.t === 'zone' && !this.pv.space); }

  // ---- 도구 ----
  tool(t) { this.cancel(); this.t = t; if (t !== 'box') this.sel = null; this.light(null); this.hot = -1; this.call.tool?.(t); for (const b of $$('#etools [data-t]')) b.setAttribute('aria-pressed', b.dataset.t === t); for (const d of $$('#editPane [data-for]')) d.hidden = d.dataset.for !== t; $('#eName').textContent = T(HINT[t][0]); $('#eHint').textContent = T(HINT[t][1]); this.cursor(); this.bar(); }
  get pans() { return this.t === 'hand' || !!this.pre; }
  press(q, e) {
    if (!this.g) return; const p = this.p = this.cell(q); this.down = { p, q, old: this.t === 'erase' || this.t === 'brush' ? this.g.slice() : null, all: [] };
    if (this.down.old) this.rub(p, p); if (this.t === 'line') { this.down.a = this.catch(p); this.L = { a: this.down.a, b: this.down.a }; } if (this.t === 'box') this.sel = null, this.bar(); if (this.t === 'zone') this.point(p); this.pv.redraw();
  }
  drag(q, e) {
    const p = this.cell(q), d = this.down; if (!d) return; if (d.old) this.rub(this.p, p); this.p = p;
    if (this.t === 'line') { let b = [...p], a = d.a; if (!e.shiftKey) for (const t of new Set([0, this.axis()])) { const c = Math.cos(t), s = Math.sin(t), u = (b[0] - a[0]) * c + (b[1] - a[1]) * s, v = (b[1] - a[1]) * c - (b[0] - a[0]) * s, lim = t ? 0.1 : this.axis() ? 0.03 : 0.16; if (Math.abs(v) < Math.abs(u) * lim) { b = [a[0] + u * c, a[1] + u * s]; break; } if (Math.abs(u) < Math.abs(v) * lim) { b = [a[0] - v * s, a[1] + v * c]; break; } } this.L = { a, b }; }
    if (this.t === 'box') { const c = (v, m) => clamp(v, 0, m); this.sel = { x0: Math.floor(c(Math.min(d.p[0], p[0]), this.w)), y0: Math.floor(c(Math.min(d.p[1], p[1]), this.h)), x1: Math.ceil(c(Math.max(d.p[0], p[0]), this.w)), y1: Math.ceil(c(Math.max(d.p[1], p[1]), this.h)) }; } if (this.t === 'zone') this.point(p); this.pv.redraw();
  }
  release(q, e) {
    const d = this.down; if (!d) return; this.down = null; if (d.old) { if (this.t === 'erase' && d.all.length) { for (const i of d.all) this.g[i] = TODO; settle(this.g, this.w, this.h, d.all); } this.commit(d.old); }
    if (this.t === 'line') { const { a, b } = this.L; this.L = null; if (Math.hypot(b[0] - a[0], b[1] - a[1]) * this.res >= 0.1) this.wall(a, b); } if (this.t === 'box' && this.sel && (this.sel.x1 - this.sel.x0 < 3 || this.sel.y1 - this.sel.y0 < 3)) this.sel = null; if (this.t === 'box') this.bar();
    if (this.t === 'zone') { if (Math.hypot(q[0] - d.q[0], q[1] - d.q[1]) < 12 && this.hot >= 0) { const l = this.hot, Z = this.hotIn, fill = Z === this.Zo, big = !fill && l === Z.main, m = new Uint8Array(this.g.length), o = this.g.slice(); for (let i = 0; i < m.length; i++) if (Z.lab[i] === l) m[i] = 1; if (fill) { for (let i = 0; i < m.length; i++) if (m[i]) o[i] = FREE; } else dropZone(o, this.w, this.h, m, this.seal()); if (big) this.show('zone', o, () => T('가장 넓은 구역입니다. 정말 지울까요?')); else { const b = this.g; this.g = o; this.commit(b); } } if (e.pointerType === 'touch' && !this.pre) { this.hot = -1; this.light(null); } } if (e?.pointerType === 'touch') this.p = null; this.pv.redraw();
  }
  cancel() { const d = this.down; this.down = null; this.L = null; if (!d) return; if (d.old) { this.g = d.old; this.paint(0, 0, this.w, this.h); } if (this.t === 'box') { this.sel = null; this.bar(); } if (this.t === 'zone') { this.hot = -1; this.light(null); } this.pv.redraw(); }
  hover(q) { this.p = q ? this.cell(q) : null; if (this.t === 'zone' && !this.pre && !this.down) q ? this.point(this.p) : (this.hot = -1, this.light(null)); }
  /** 벽이 놓인 방향. 우리 지도는 이미 반듯하고, 직접 연 PGM만 비스듬할 수 있다 */
  axis() { return this.turn ??= this.meta.angle ? 0 : tilt(this.g0, this.w, this.h, this.res); }
  seal() { return Math.max(2, Math.round(this.val.th / this.res)); }
  rub(a, b) { // 붓과 지우개: 지나간 칸을 바로 바꾼다
    const r = (this.t === 'erase' ? this.val.er : this.val.br) / 2 / this.res, C = strokeCells(this.w, this.h, ...a, ...b, r), g = this.g, L = []; for (const i of C) { if (this.t === 'erase') { if (g[i] === WALL) { g[i] = TODO; L.push(i); this.down.all.push(i); } } else g[i] = this.val.paint; } if (L.length) settle(g, this.w, this.h, L);
    this.paint(Math.max(0, Math.floor(Math.min(a[0], b[0]) - r - 2)), Math.max(0, Math.floor(Math.min(a[1], b[1]) - r - 2)), Math.min(this.w, Math.ceil(Math.max(a[0], b[0]) + r + 2)), Math.min(this.h, Math.ceil(Math.max(a[1], b[1]) + r + 2)));
  }
  isWall(x, y) { x = Math.floor(x); y = Math.floor(y); return x >= 0 && y >= 0 && x < this.w && y < this.h && this.g[y * this.w + x] === WALL; }
  catch(p) { // 시작점이 벽에서 20 cm 안이면 벽에 붙인다
    if (this.isWall(...p)) return p; const R = Math.round(0.2 / this.res); let b = null, bd = R + 0.5; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = Math.hypot(x, y); if (d < bd && this.isWall(p[0] + x, p[1] + y)) { bd = d; b = [p[0] + x, p[1] + y]; } } return b || p;
  }
  wall(a, b) { // 끝에서 25 cm 안에 벽이 있으면 거기까지 잇는다
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], far = (p, s) => { if (this.isWall(...p)) return p; for (let t = 1; t <= Math.round(0.25 / this.res); t++) { const q = [p[0] + s * u[0] * t, p[1] + s * u[1] * t]; if (this.isWall(...q)) return q; } return p; }; a = far(a, -1); b = far(b, 1); const o = this.g.slice(); const C = lineCells(this.w, this.h, ...a, ...b, this.val.th / this.res); if (!C.length) return toast(T('어둡게 보이는 지도 밖에는 그릴 수 없습니다')); for (const i of C) this.g[i] = WALL; this.commit(o);
  }
  point(p) { // 손끝이 가리키는 구역을 분홍으로 보여 준다. 바닥이면 지울 구역, 벽에 둘러싸인 바깥이면 채울 구역
    const { w, h, g } = this, x = Math.floor(p[0]), y = Math.floor(p[1]), i = x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1; let Z = this.hotIn, l = -1;
    if (i >= 0 && g[i] === FREE) { Z = this.Z ||= zones(g, w, h, this.res, this.val.gap); l = Z.lab[i]; } else if (i >= 0 && g[i] === OUT) { if (!this.Zo) { const f = new Uint8Array(g.length); for (let k = 0; k < f.length; k++) f[k] = g[k] === OUT ? FREE : WALL; this.Zo = zones(f, w, h, this.res, this.val.gap); } Z = this.Zo; l = Z.lab[i]; const b = Z.list[l]; if (!b.x0 || !b.y0 || b.x1 === w - 1 || b.y1 === h - 1) l = -1; }
    if (l === this.hot && Z === this.hotIn) return; this.hot = l; this.hotIn = Z; if (l < 0) return this.light(null); const lab = Z.lab; this.light(k => lab[k] === l ? 1 : 0);
  }

  // ---- 네모로 고른 곳, 한 번에 정리 ----
  bar() {
    const b = $('#eBar'), B = (x, t, c = '') => el('button', { 'data-x': x, class: c, text: T(t) }); if (this.pre) { b.replaceChildren(el('p', { text: this.pre.say }), ...(this.pre.n ? [B('cancel', '취소'), B('apply', '적용', 'on')] : [B('cancel', '닫기', 'on')])); b.hidden = false; } else if (this.sel && !this.down) { b.replaceChildren(B('square', '벽 곧게 펴기', 'on'), B('wipe', '벽 지우기'), B('free', '빈 바닥으로'), B('out', '바깥으로'), B('wall', '벽으로 채우기')); b.hidden = false; } else b.hidden = true;
    for (const x of $$('#autos button')) x.setAttribute('aria-pressed', this.pre?.a === x.dataset.a); for (const f of $$('#autos [data-of]')) f.hidden = this.pre?.a !== f.dataset.of;
  }
  act(x) {
    if (x === 'cancel') return this.drop(); if (x === 'apply') { const o = this.g; this.g = this.pre.grid; this.pre = null; this.light(null); this.commit(o); this.bar(); return; }
    const s = this.sel; if (!s) return; if (x === 'square') { const r = straighten(this.g, this.w, this.h, this.res, s, this.val.th, this.axis()); return this.show('box', r.grid, n => n ? T('고른 곳의 벽을 이렇게 폅니다. 진한 분홍이 새 벽입니다.') : T('펼 벽이 없습니다')); }
    const o = this.g.slice(), L = []; for (let y = s.y0; y < s.y1; y++) for (let q = s.x0; q < s.x1; q++) { const i = y * this.w + q; if (x === 'wipe') { if (this.g[i] === WALL) { this.g[i] = TODO; L.push(i); } } else this.g[i] = x === 'free' ? FREE : x === 'out' ? OUT : WALL; } if (L.length) settle(this.g, this.w, this.h, L); this.sel = null; if (!this.commit(o)) this.pv.redraw(); this.bar();
  }
  /** 바꾼 결과를 미리 보여 준다. 진한 분홍은 새 벽, 옅은 분홍은 사라지는 칸 */
  show(a, grid, say) { const g = this.g; let n = 0; for (let i = 0; i < g.length; i++) if (g[i] !== grid[i]) n++; this.pre = { a, grid, n, say: say(n) }; this.paint(0, 0, this.w, this.h); this.light(i => g[i] === grid[i] ? 0 : grid[i] === WALL ? 2 : 1); this.bar(); }
  drop() { if (!this.pre) { if (this.sel) { this.sel = null; this.bar(); this.pv.redraw(); } return; } const box = this.pre.a === 'box'; this.pre = null; if (!box) this.sel = null; this.paint(0, 0, this.w, this.h); this.light(null); this.bar(); }
  tidy(a) {
    this.cancel(); this.sel = null; const { w, h, res } = this, g = this.g.slice(), th = this.seal(), A = a === 'all', m2 = n => (n * res * res).toFixed(1), S = []; let bits = 0, area = 0, edge = 0;
    if (A || a === 'zones') { const z = zones(g, w, h, res, this.auto.zones), m = new Uint8Array(g.length); for (let i = 0; i < m.length; i++) if (z.lab[i] >= 0 && z.lab[i] !== z.main) { m[i] = 1; area++; } if (area) dropZone(g, w, h, m, th); }
    if (A || a === 'bits') { const p = pieces(g, w, h, res, this.auto.bits), L = []; bits = p.n; for (let i = 0; i < g.length; i++) if (p.mask[i]) { g[i] = TODO; L.push(i); } settle(g, w, h, L); }
    if (A || a === 'edges') { const e = openEdges(g, w, h, th); for (let i = 0; i < g.length; i++) if (e[i]) { g[i] = WALL; edge++; } }
    let r = g; if (A || a === 'square') r = straighten(g, w, h, res, { x0: 0, y0: 0, x1: w, y1: h }, this.val.th, this.axis()).grid;
    this.show(a, r, n => !n ? T('고칠 곳이 없습니다') : a === 'zones' ? T`${m2(area)} m²를 지우고 틈을 막습니다` : a === 'bits' ? T`조각 ${num(bits)}개를 지웁니다` : a === 'edges' ? T`열린 가장자리 ${(edge / th * res).toFixed(1)} m에 벽을 세웁니다` : a === 'square' ? T('벽을 모두 반듯하게 폅니다. 진한 분홍이 새 벽입니다.') : T`못 가는 구역 ${m2(area)} m²와 조각 ${num(bits)}개를 지우고 벽을 폅니다. 진한 분홍이 새 벽입니다.`);
  }

  // ---- 단축키 ----
  key(e) {
    if (!this.on || $('#v-map').hidden || $('#find').open || e.target.matches?.('textarea,select,input:not([type=range]):not([type=checkbox]):not([type=file])')) return; const k = e.key.toLowerCase(), m = e.ctrlKey || e.metaKey;
    if (m && k === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); } else if (m && k === 'y') { e.preventDefault(); this.redo(); } else if (m && k === 'a' && this.t === 'box') { e.preventDefault(); this.sel = { x0: 0, y0: 0, x1: this.w, y1: this.h }; this.bar(); this.pv.redraw(); } else if (m || e.altKey) return;
    else if (KEY[k]) this.tool(KEY[k]); else if (k === 'escape') { if (this.down) this.cancel(); else this.drop(); } else if (k === 'enter' && this.pre?.n && !e.target.closest('button')) this.act('apply'); else if ((k === 'delete' || k === 'backspace') && this.sel && !this.pre) { e.preventDefault(); this.act('wipe'); }
    else if (k === ' ' && !e.target.closest('button,summary,a,input')) { e.preventDefault(); this.pv.space = true; this.cursor(); this.pv.redraw(); } else if (k === '[' || k === ']') { const i = { line: '#eTh', erase: '#eEr', brush: '#eBr', zone: '#eGap' }[this.t]; if (i) { const n = $(i); k === '[' ? n.stepDown() : n.stepUp(); n.dispatchEvent(new Event('input')); } }
  }
}
const HI = [0, (84 << 24 | 107 << 16 | 36 << 8 | 230) >>> 0, (255 << 24 | 107 << 16 | 36 << 8 | 230) >>> 0];
