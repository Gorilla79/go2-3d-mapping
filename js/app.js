// 화면 전환. 주소의 #이름으로 화면을 고르고, 처음 열 때만 그 화면의 코드를 불러온다.
import { $, $$, toast, el } from './util.js';
import { T, lang, ready, translate, setLang } from './i18n.js';
import { foot, subnav } from './shell.js';

const V = { home: ['home', './home.js', null], map: ['map', './map.js', '지도'], sim: ['sim', './sim.js', '시뮬레이션'], learn: ['learn', './learn.js', '배우기'], method: ['doc', './doc.js', '방법'], data: ['doc', './doc.js', '자료'], download: ['download', './download.js', '자료'] }, live = {}, IDS = ['home', 'map', 'sim', 'learn', 'doc', 'download'];
let cur = null;
export const title = t => { document.title = t ? `${t} | Go2-3D Mapping` : 'Go2-3D Mapping'; };
async function go() {
  const h = location.hash.slice(1), [name, ...rest] = h.split('-'), v = V[name] ? name : 'home', [box, mod, t] = V[v], arg = rest.join('-'), same = box === cur; cur = box; document.body.dataset.view = box; document.body.classList.remove('full');
  for (const n of IDS) $(`#v-${n}`).hidden = n !== box; const tab = v === 'data' ? 'download' : v; for (const a of $$('#top nav a')) a.hash === `#${tab}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  title(t && T(t)); if (!same) { scrollTo({ top: 0, behavior: 'instant' }); for (const k in live) k !== box && live[k]?.hide?.(); }
  try { live[box] ??= await import(mod).then(m => m.init()); if (cur === box) await live[box]?.show?.(arg, v); } catch (e) { console.error(e); toast(T('화면을 불러오지 못했습니다. 새로 고침해 주세요.')); }
}
await ready(); translate(document.body); foot(); subnav($('#v-download .sub'), 'data', 'download'); import('./menu.js').then(m => m.initMenu());
const L = $('#langBtn'); L.textContent = lang === 'en' ? '한국어' : 'EN'; L.lang = lang === 'en' ? 'ko' : 'en'; L.setAttribute('aria-label', lang === 'en' ? '한국어로 보기' : 'View in English'); L.addEventListener('click', () => setLang(lang === 'en' ? 'ko' : 'en'));
const find = async () => (await import('./search.js')).open(); $('#findBtn').addEventListener('click', find); addEventListener('keydown', e => { if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) { e.preventDefault(); find(); } });
addEventListener('hashchange', go); go();

/** 하나만 고르는 단추 묶음(화살표 키 지원) */
document.addEventListener('keydown', e => { const r = e.target.closest?.('[role=radio]'); if (!r || !['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return; const g = $$('[role=radio]', r.closest('[role=radiogroup]')).filter(b => b.offsetParent && !b.disabled), i = g.indexOf(r), n = g[(i + (/Right|Down/.test(e.key) ? 1 : -1) + g.length) % g.length]; n.focus(); n.click(); e.preventDefault(); });
