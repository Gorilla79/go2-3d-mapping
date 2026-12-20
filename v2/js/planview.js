// 2D 도면 화면: 끌어서 이동, 휠·두 손가락으로 확대, 두 점을 눌러 거리 재기
import { fitCanvas, clamp, polys } from './util.js';
import { PAPER } from './plan.js';
const toPath = P => { const p = new Path2D(); for (const l of P) { l.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); } return p; };

export class PlanView {
  constructor(canvas) {
    this.c = canvas; this.paper = 'white'; this.grid = true; this.ghost = false; this.s = 0; this.redraw = fitCanvas(canvas, (g, w, h, r) => this.draw(g, w, h, r)); this.pts = []; const P = new Map(); let moved = 0, pin = 0;
    const at = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); moved = 0; });
    canvas.addEventListener('pointermove', e => { const q = at(e); if (P.has(e.pointerId)) { const o = P.get(e.pointerId); if (P.size === 2) { const [a, b] = [...P.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); P.set(e.pointerId, q); const [c, d] = [...P.values()]; this.zoomAt((c[0] + d[0]) / 2, (c[1] + d[1]) / 2, Math.hypot(c[0] - d[0], c[1] - d[1]) / d0); moved = 99; } else { moved += Math.abs(q[0] - o[0]) + Math.abs(q[1] - o[1]); if (moved > 4) { this.x += q[0] - o[0]; this.y += q[1] - o[1]; } P.set(e.pointerId, q); } } this.hover = this.m(q); this.onhover?.(this.hover); this.redraw(); });
    const up = e => { if (P.has(e.pointerId) && moved < 5 && this.measure) { if (this.pts.length >= 2) this.pts = []; this.pts.push(this.m(at(e))); this.onmeasure?.(this.pts); this.redraw(); } P.delete(e.pointerId); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => P.delete(e.pointerId));
    canvas.addEventListener('pointerleave', () => { this.hover = null; this.onhover?.(null); this.redraw(); });
    canvas.addEventListener('wheel', e => { e.preventDefault(); const q = at(e); this.zoomAt(q[0], q[1], Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (k) { this.x += k[0]; this.y += k[1]; e.preventDefault(); this.redraw(); } if (e.key === '+' || e.key === '=') this.zoomAt(canvas.clientWidth / 2, canvas.clientHeight / 2, 1.25); if (e.key === '-') this.zoomAt(canvas.clientWidth / 2, canvas.clientHeight / 2, 0.8); });
  }
  set(shapes, raw, keep) { this.sh = shapes; this.walls = toPath(shapes.walls.concat(shapes.rest).map(l => l.map(([x, y]) => [x, shapes.H - y]))); this.room = toPath(shapes.room.map(l => l.map(([x, y]) => [x, shapes.H - y]))); if (raw) { const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height; c.getContext('2d').putImageData(raw, 0, 0); this.raw = c; } if (!keep || !this.s) { this.s = 0; this.pts = []; } this.redraw(); }
  fromMap(m) { this.set({ W: m.size[0], H: m.size[1], walls: polys(m.walls).map(l => l.map(([x, y]) => [x, m.size[1] - y])), rest: [], room: polys(m.room).map(l => l.map(([x, y]) => [x, m.size[1] - y])) }); }
  fit(w = this.c.clientWidth, h = this.c.clientHeight) { const { W, H } = this.sh; this.s = Math.min(w * 0.88 / W, h * 0.8 / H); this.x = (w - W * this.s) / 2; this.y = (h - H * this.s) / 2; }
  m([px, py]) { return [(px - this.x) / this.s, this.sh ? this.sh.H - (py - this.y) / this.s : 0]; }
  zoomAt(px, py, k) { const s = clamp(this.s * k, 2, 400); k = s / this.s; this.x = px - (px - this.x) * k; this.y = py - (py - this.y) * k; this.s = s; this.redraw(); }
  draw(g, w, h, r) {
    if (!this.sh) return; if (!this.s || this.ow !== w || this.oh !== h) { if (!this.s || this.ow === undefined) this.fit(w, h); else { this.x += (w - this.ow) / 2; this.y += (h - this.oh) / 2; } this.ow = w; this.oh = h; }
    const c = PAPER[this.paper], { W, H } = this.sh, s = this.s; g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = c.bg; g.fillRect(0, 0, w, h);
    g.setTransform(r * s, 0, 0, r * s, r * this.x, r * this.y); g.fillStyle = c.room; g.fill(this.room, 'evenodd');
    if (this.grid) { const st = s > 60 ? 1 : s > 5 ? 5 : 10, x0 = Math.floor(-this.x / s / st) * st, x1 = (w - this.x) / s, y0 = (h - this.y) / s; g.beginPath(); for (let x = x0; x <= x1; x += st) { g.moveTo(x, -this.y / s); g.lineTo(x, y0); } for (let y = Math.floor((H - y0) / st) * st; y <= H + this.y / s; y += st) { g.moveTo(-this.x / s, H - y); g.lineTo(x1, H - y); } g.lineWidth = 1 / s; g.strokeStyle = c.line; g.globalAlpha = 0.45; g.stroke(); g.globalAlpha = 1; }
    if (this.ghost && this.raw) { g.imageSmoothingEnabled = false; g.drawImage(this.raw, 0, 0, W, H); }
    g.fillStyle = g.strokeStyle = c.wall; g.fill(this.walls, 'evenodd'); g.lineWidth = Math.max(0, 1.5 / s); g.stroke(this.walls);
    g.setTransform(r, 0, 0, r, 0, 0); this.over?.(g, w, h);
    const px = ([x, y]) => [this.x + x * s, this.y + (H - y) * s];
    if (this.measure) { const p = this.pts.slice(); if (p.length === 1 && this.hover) p.push(this.hover); const q = p.map(px); g.strokeStyle = g.fillStyle = '#e6246b'; g.lineWidth = 2; if (q.length === 2) { g.beginPath(); g.moveTo(...q[0]); g.lineTo(...q[1]); g.stroke(); const t = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]).toFixed(2) + ' m', mx = (q[0][0] + q[1][0]) / 2, my = (q[0][1] + q[1][1]) / 2; g.font = '700 15px "Wanted Sans Variable",sans-serif'; const tw = g.measureText(t).width; g.beginPath(); g.roundRect(mx - tw / 2 - 10, my - 34, tw + 20, 26, 13); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(t, mx, my - 16); g.textAlign = 'left'; g.fillStyle = '#e6246b'; } for (const a of q) { g.beginPath(); g.arc(a[0], a[1], 5, 0, 7); g.fill(); } }
    const L = [1, 2, 5, 10, 20, 50].find(v => v * s > 70) || 100; g.fillStyle = g.strokeStyle = c.ink; g.fillRect(20, h - 26, L * s, 3); g.fillRect(20, h - 31, 1.5, 8); g.fillRect(20 + L * s - 1.5, h - 31, 1.5, 8); g.font = '600 13px "Wanted Sans Variable",sans-serif'; g.fillText(`${L} m`, 20, h - 38);
  }
}
