// 화면 글은 한국어로 적고, 영어는 한국어 문장을 열쇠로 찾는다. 찾지 못하면 한국어 그대로 보여 준다.
const q = new URLSearchParams(location.search).get('lang'), keep = v => { try { return v ? localStorage.setItem('go2-lang', v) : localStorage.getItem('go2-lang'); } catch { return null; } };
export const lang = q === 'en' || q === 'ko' ? q : keep() === 'en' ? 'en' : 'ko';
let D = null; export const missing = new Set();
export async function ready() { document.documentElement.lang = lang; if (lang === 'en') D = (await import('./en.js')).default; }
const look = k => { if (!D) return null; const t = D[k]; if (t === undefined && /[가-힣]/.test(k)) missing.add(k); return t ?? null; };
/** T('문장') 또는 T`값이 ${x}인 문장` (영어 쪽은 {} 자리에 순서대로, {1}처럼 적으면 그 번호의 값이 들어간다) */
export function T(s, ...v) { if (typeof s === 'string') return look(s) ?? s; const k = s.join('{}'), t = look(k) ?? k; let i = 0; return t.replace(/\{(\d*)\}/g, (_, n) => v[n === '' ? i++ : +n]); }
/** 이미 화면에 있는 한국어를 바꾼다 */
export function translate(root) {
  if (!D) return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), L = []; while (w.nextNode()) L.push(w.currentNode);
  for (const n of L) { const t = n.data.trim(); if (!/[가-힣]/.test(t) || n.parentElement.closest('script,style,noscript')) continue; const r = look(t.replace(/\s+/g, ' ')); if (r !== null) n.data = n.data.replace(t, r); }
  for (const e of root.querySelectorAll('[aria-label],[data-tip],[placeholder],[title]')) for (const a of ['aria-label', 'data-tip', 'placeholder', 'title']) { const t = e.getAttribute(a); if (t && /[가-힣]/.test(t)) { const r = look(t); if (r) e.setAttribute(a, r); } }
}
export function setLang(v) { keep(v); const u = new URL(location.href); u.searchParams.delete('lang'); history.replaceState(null, '', u); location.reload(); }
if (typeof window !== 'undefined') window.__i18n = { missing, lang };
