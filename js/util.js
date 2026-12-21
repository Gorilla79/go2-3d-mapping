// 여러 화면이 함께 쓰는 작은 도구들
import { T, lang } from './i18n.js';
export { T, lang };
export const $ = (s, e = document) => e.querySelector(s);
export const $$ = (s, e = document) => [...e.querySelectorAll(s)];
export const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter(k => k != null)); return n; };
export const svg = (s) => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstChild; };
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
export const bytes = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n >= 1e8 ? Math.round(n / 1e6) : (n / 1e6).toFixed(1)) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
export const num = n => n.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR');
/** 이 사이트 폴더 바깥(저장소 뿌리)에 있는 웹용 원본 파일 */
export const ROOT = 'v1/'; // 이전 사이트(v1)의 파일: FAST-LIO 지도의 낮음·높음 밀도 파일 등

const cache = new Map();
export const json = u => { if (!cache.has(u)) cache.set(u, fetch(u).then(r => { if (!r.ok) throw Error(`${u}: ${r.status}`); return r.json(); }).catch(e => { cache.delete(u); throw e; })); return cache.get(u); };
export const maps = () => json('maps/index.json');
export const floorName = m => lang === 'en' ? m.floor : m.floor.replace('F', '층');
export const bldName = m => T(m.buildingName);
export const mapName = m => `${bldName(m)} ${floorName(m)}`;
export const content = f => `content/${lang}/${f}`;
export const text = u => { const k = 't:' + u; if (!cache.has(k)) cache.set(k, fetch(u).then(r => { if (!r.ok) throw Error(`${u}: ${r.status}`); return r.text(); }).catch(e => { cache.delete(k); throw e; })); return cache.get(k); };

/** 지도 데이터 형식. 보통은 bin, 이진 파일을 올릴 수 없는 곳에서는 json(안에 base64) */
export const FORMAT = document.querySelector('meta[name=map-format]')?.content || 'bin';

/** 파일을 조각조각 읽으며 진행 상황을 알린다. until 바이트에 닿으면 그만 받는다 */
export async function stream(url, total, on, signal, until = Infinity) {
  if (FORMAT === 'json') return streamText(url.replace(/bin$/, 'json'), total, on, signal, until);
  const r = await fetch(url, { signal }); if (!r.ok) throw Error(`${url}: ${r.status}`);
  const buf = new Uint8Array(Math.min(total, until)); let n = 0; const rd = r.body.getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) break; const take = Math.min(value.length, buf.length - n); buf.set(value.subarray(0, take), n); n += take; on?.(buf, n, buf.length); if (n >= buf.length) { rd.cancel().catch(() => {}); break; } }
  return buf.subarray(0, n);
}

async function streamText(url, total, on, signal, until) { // {"base64":"…"} 를 받는 대로 푼다
  const r = await fetch(url, { signal }); if (!r.ok) throw Error(`${url}: ${r.status}`);
  const buf = new Uint8Array(Math.min(total, until)), rd = r.body.getReader(), T = new TextDecoder('latin1'); let n = 0, rest = '', skip = 11;
  for (;;) { const { done, value } = await rd.read(); let s = rest + (value ? T.decode(value) : ''); if (skip) { if (s.length < skip && !done) { rest = s; continue; } s = s.slice(skip); skip = 0; } const q = s.indexOf('"'); if (q >= 0) s = s.slice(0, q); const k = done || q >= 0 ? s.length : s.length & ~3, b = atob(s.slice(0, k)); rest = s.slice(k); for (let i = 0; i < b.length && n < buf.length; i++) buf[n++] = b.charCodeAt(i); on?.(buf, n, buf.length); if (done || q >= 0 || n >= buf.length) { rd.cancel().catch(() => {}); break; } }
  return buf.subarray(0, n);
}

let toastT; export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3600); }

/** 만든 파일 저장. 보통은 브라우저 내려받기, 클로드 미리보기 안에서는 그쪽 저장 기능을 쓴다 */
export async function save(name, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (window.claude?.use) { const d = await window.claude.use('downloads').catch(() => null); if (d) { try { await d.save({ filename: name, data: blob }); toast(T`${name} 저장됨`); } catch { toast(T('저장을 취소했습니다')); } return; } toast(T('이 미리보기에서는 파일을 저장할 수 없습니다')); return; }
  const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(T`${name} 저장됨`);
}

/** 압축하지 않는 ZIP. 파일 두세 개를 묶을 때만 쓴다 */
export function zip(files) {
  const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; }), crc = b => { let c = -1; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const E = new TextEncoder(), out = [], dir = []; let at = 0;
  for (const [name, d] of files) { const b = typeof d === 'string' ? E.encode(d) : d, n = E.encode(name), c = crc(b), h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint32(14, c, true); h.setUint32(18, b.length, true); h.setUint32(22, b.length, true); h.setUint16(26, n.length, true); const g = new DataView(new ArrayBuffer(46)); g.setUint32(0, 0x02014b50, true); g.setUint16(4, 20, true); g.setUint16(6, 20, true); g.setUint16(8, 0x800, true); g.setUint32(16, c, true); g.setUint32(20, b.length, true); g.setUint32(24, b.length, true); g.setUint16(28, n.length, true); g.setUint32(42, at, true); out.push(h.buffer, n, b); dir.push(g.buffer, n); at += 30 + n.length + b.length; }
  const dl = dir.reduce((s, b) => s + (b.byteLength ?? b.length), 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, e.buffer], { type: 'application/zip' });
}

/** ZIP 풀기 → [[이름, 내용], …]. 우리가 저장한 묶음과 보통 압축(deflate)을 읽는다 */
export async function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length), out = []; let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw Error('ZIP 파일을 읽지 못했습니다'); let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) { const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)), s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), d = b.subarray(s, s + size); p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); if (name.endsWith('/') || /(^|\/)(__MACOSX|\._)/.test(name)) continue; out.push([name, how ? new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : d]); } return out;
}

/** 화면 크기와 선명도에 맞춰 캔버스를 준비한다 */
export function fitCanvas(c, draw) { const ro = new ResizeObserver(() => { const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; c.width = Math.round(w * r); c.height = Math.round(h * r); draw(c.getContext('2d'), w, h, r); }); ro.observe(c); return () => { const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (w && h) { if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } draw(c.getContext('2d'), w, h, r); } }; }

/** SVG 경로 문자열 → [[x,y],...] 다각형들 */
export const polys = d => d.split('Z').filter(Boolean).map(p => p.slice(1).split('L').map(q => q.split(' ').map(Number)));

/** 하나만 고르는 단추 묶음. 누르면 on(값) */
export function choose(box, on, key = 'v') { const b = $$('[role=radio]', box), set = v => b.forEach(x => { const t = x.dataset[key] === String(v); x.setAttribute('aria-checked', t); x.tabIndex = t ? 0 : -1; }); box.addEventListener('click', e => { const x = e.target.closest('[role=radio]'); if (!x || x.disabled) return; set(x.dataset[key]); on(x.dataset[key]); }); set(b.find(x => x.getAttribute('aria-checked') === 'true')?.dataset[key]); return set; }
/** 작은 도면 그림 */
export const planPic = m => `<svg class="planpic" viewBox="0 0 ${m.size[0]} ${m.size[1]}" aria-hidden="true"><path class="r" fill-rule="evenodd" d="${m.room}"/><path class="w" fill-rule="evenodd" d="${m.walls}"/></svg>`;
export const METHOD = { D: { get name() { return T('걸음만 세기'); }, color: '#b06c00' }, F: { get name() { return T('벽에 맞추기'); }, color: '#008f88' }, G: { get name() { return T('돌아온 곳 알아보기'); }, color: '#3a57c9' } };
export const FONT = '"Wanted Sans Variable",sans-serif';
/** 이진 파일 하나를 통째로 읽는다 */
export async function bin(u) { if (FORMAT === 'json') { const b = atob((await json(u.replace(/bin$/, 'json'))).base64), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new DataView(a.buffer); } const r = await fetch(u); if (!r.ok) throw Error(`${u}: ${r.status}`); return new DataView(await r.arrayBuffer()); }
