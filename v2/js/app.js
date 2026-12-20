// 화면 전환. 주소의 #이름으로 화면을 고르고, 처음 열 때만 그 화면의 코드를 불러온다.
import { $, $$, toast } from './util.js';
const V = { home: './home.js', map: './map.js', sim: './sim.js', learn: './learn.js', download: './download.js' }, live = {};
const title = { home: 'Go2-3D Mapping', map: '지도', sim: '시뮬레이션', learn: '배우기', download: '다운로드' };
let cur = null;
async function go() {
  const h = location.hash.slice(1), [name, ...rest] = h.split('-'), v = V[name] ? name : 'home', arg = rest.join('-'), same = v === cur; cur = v; document.body.dataset.view = v;
  for (const n in V) $(`#v-${n}`).hidden = n !== v; for (const a of $$('#top nav a')) a.hash === `#${v}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  document.title = v === 'home' ? title.home : `${title[v]} | Go2-3D Mapping`; if (!same) { scrollTo(0, 0); for (const k in live) k !== v && live[k]?.hide?.(); }
  try { live[v] ??= await import(V[v]).then(m => m.init()); if (cur === v) live[v]?.show?.(arg); } catch (e) { console.error(e); toast('화면을 불러오지 못했습니다. 새로 고침해 주세요.'); }
}
addEventListener('hashchange', go); go();

/** 하나만 고르는 단추 묶음(화살표 키 지원) */
document.addEventListener('keydown', e => { const r = e.target.closest?.('[role=radio]'); if (!r || !['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return; const g = $$('[role=radio]', r.closest('[role=radiogroup]')).filter(b => b.offsetParent), i = g.indexOf(r), n = g[(i + (/Right|Down/.test(e.key) ? 1 : -1) + g.length) % g.length]; n.focus(); n.click(); e.preventDefault(); });
