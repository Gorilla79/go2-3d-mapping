// 수식 표시(KaTeX). 수식이 있는 화면에서만 불러온다
let p = null; export function ready() { return p ??= new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/katex/katex.min.css'; const s = document.createElement('script'); s.src = 'vendor/katex/katex.min.js'; s.onload = ok; s.onerror = no; document.head.append(l, s); }); }
export const render = (n, t, d = false) => window.katex.render(t, n, { displayMode: d, throwOnError: false, strict: false });
export async function all(root) { const L = [...root.querySelectorAll('.tx[data-tex]')]; if (!L.length) return; await ready(); for (const n of L) render(n, n.dataset.tex, 'd' in n.dataset); }
