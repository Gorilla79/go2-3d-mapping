// 다운로드 화면: 층마다 묶은 표. 2D 도면은 이 브라우저가 만들고, 원본 파일은 깃허브 릴리스에서 받는다
import { $, $$, el, T, maps, json, mapName, planPic, bytes, choose, toast, num } from './util.js';
import { order } from './doc.js';
import { Planner } from './planner.js';

const COL = [['png', '2D 도면 그림', 'PNG'], ['svg', '2D 도면 벡터', 'SVG, 편집·인쇄'], ['dxf', '2D 캐드 도면', 'DXF'], ['nav', '로봇 주행 지도', 'PGM+YAML, Nav2'], ['npy', '3D 점 지도', 'NPY, 2 cm 누적맵'], ['live', '같은 점, 높이 색', 'NPY, 고를 때만'], ['npz', '걸은 길', 'NPZ'], ['zip', '전체 묶음', 'ZIP']];
const MADE = ['png', 'svg', 'dxf', 'nav'], BASE = ['npy', 'extra', 'npz', 'zip']; // '원본 모두 담기'에 라이브색은 넣지 않는다: 점이 같고 색만 다르다
const USE = [['all', '모두 보기', [], ''], ['doc', '문서나 발표에 넣기', ['png', 'svg'], 'PNG는 그대로 붙여 넣기 좋고, SVG는 크기를 바꿔도 선이 깨끗합니다.'], ['cad', '캐드에서 열기', ['dxf', 'svg'], 'DXF에는 벽 선(WALL)과 실내 윤곽(ROOM)이 층으로 나뉘어 있습니다. 단위는 미터입니다.'], ['nav', '로봇 자율주행에 쓰기', ['nav'], 'ROS 2 Nav2의 map_server가 바로 읽는 PGM과 YAML 묶음입니다. 원래 지도 좌표 그대로라 로봇 위치와 맞습니다. 로봇을 보내기 전에 <a href="#map-info-4f-liosam-edit">지도 화면에서 고치고</a> 저장하는 것이 좋습니다.'], ['ana', '점 지도 분석하기', ['npy', 'npz'], '2 cm 누적맵 하나에 점의 위치가 모두 들어 있습니다. 높이 색 판은 같은 점을 다른 색으로 칠한 것이라 따로 받지 않아도 됩니다. Open3D, PCL, CloudCompare에서 쓰는 방법은 <a href="#data-reuse">활용 방법</a>에 있습니다.'], ['cmp', '두 방법 비교하기', ['npy', 'npz', 'zip'], '정보관 2층, 3층, 6층, 8층은 FAST-LIO와 LIO-SAM 지도가 모두 있습니다. 층 제목의 단추를 누르면 두 방법의 원본을 한 번에 담습니다. 두 지도는 좌표계가 서로 맞춰져 있지 않으므로 비교하기 전에 정렬하세요.', 'both'], ['keep', '통째로 보관하기', ['npy', 'npz', 'zip'], 'FAST-LIO 지도는 원본, 웹용 파일, 설명서, 체크섬을 묶은 ZIP이 있습니다. LIO-SAM 지도는 점 지도와 걸은 길 두 파일이 원본 전부입니다. 층 제목의 단추로 한 층을 통째로 담을 수 있습니다.'], ['slam', 'SLAM 다시 돌리기', [], '원시 센서 기록(rosbag)은 데이터셋에 없어서 이 파일만으로 지도를 다시 만들 수는 없습니다. 기록된 설정과 캘리브레이션은 <a href="#data-repro">재현 자료</a>에 있습니다.']];
const LABEL = { npy: '3D 점 지도', live: '높이 색 점 지도', npz: '걸은 길', zip: '전체 묶음', extra: '합성 바닥 점', png: '2D 도면 그림', svg: '2D 도면 벡터', dxf: '2D 캐드 도면', nav: '로봇 주행 지도' };

export async function init() {
  const [M, F, P] = await Promise.all([maps(), json('maps/files.json'), json('maps/previous.json').catch(() => [])]), pick = new Map(); let pl = null;
  const fileOf = id => F.find(x => x.id === id), soon = (f, d) => d.soon ?? f.soon ?? false;
  // 같은 건물·같은 층을 한 묶음으로
  const floors = []; for (const m of order(M)) { const k = `${m.building}-${m.floor.toLowerCase()}`; let g = floors.find(x => x.k === k); if (!g) floors.push(g = { k, ms: [] }); g.ms.push(m); }
  const files = m => { const f = fileOf(m.id); if (!f) return []; const L = []; for (const k of ['npy', 'live', 'npz', 'zip']) if (f[k]) L.push({ k, d: f[k], soon: soon(f, f[k]) }); for (const [i, d] of (f.extra || []).entries()) L.push({ k: 'extra', i, d, soon: soon(f, d) }); return L; };
  const keyOf = (m, k, i) => `${m.id}/${k}${i ?? ''}`;

  $('#dl thead').innerHTML = `<tr class="band"><td></td><th colspan="4" scope="colgroup">${T('2D 도면')}<small>${T('누르는 순간 이 브라우저가 만듭니다')}</small></th><th colspan="4" scope="colgroup">${T('원본 파일')}<small>${T('깃허브 릴리스에서 받습니다')}</small></th></tr><tr><th>${T('층과 방법')}</th>${COL.map(([k, a, b]) => `<th data-c="${k}">${T(a)}<small>${T(b)}</small></th>`).join('')}</tr>`;
  const tbl = $('#dl'); tbl.querySelectorAll('tbody').forEach(t => t.remove());
  for (const g of floors) {
    const tb = el('tbody', { class: 'fl', id: `dl-${g.k}`, 'data-n': g.ms.length }), two = g.ms.length > 1, m0 = g.ms[0];
    const all = g.ms.flatMap(m => files(m).filter(x => BASE.includes(x.k)).map(x => ({ m, ...x }))), ok = all.filter(x => !x.soon), wait = all.length - ok.length;
    const head = el('tr', { class: 'fh' }), hth = el('th', { colspan: COL.length + 1, scope: 'rowgroup' }), hd = el('div', { class: 'fhd' });
    hd.append(el('b', { text: mapName(m0) })); if (two) hd.append(el('span', { class: 'fm', text: T('FAST-LIO와 LIO-SAM 지도가 모두 있습니다') }));
    const btn = el('button', { class: 'fall', type: 'button', 'aria-pressed': 'false', disabled: !ok.length },
      el('span', { text: !ok.length ? T('원본 올리는 중') : two ? T('두 방법 원본 모두 담기') : T('이 층 원본 모두 담기') }),
      el('small', { text: ok.length ? [T`${ok.length}개, ${bytes(ok.reduce((s, x) => s + x.d.bytes, 0))}`, wait && T`${wait}개는 준비 중`].filter(Boolean).join(' · ') : T`${wait}개` }));
    btn.addEventListener('click', () => { const on = ok.every(x => pick.has(keyOf(x.m, x.k, x.i))); for (const x of ok) setPick(x.m, x.k, x.i, x.d, !on); basket(); if (!on && wait) toast(T`${wait}개는 아직 올라가지 않아 빠졌습니다. 올라가면 다시 담아 주세요.`); });
    hd.append(btn); hth.append(hd); head.append(hth); tb.append(head);
    for (const m of g.ms) {
      const f = fileOf(m.id), tr = el('tr', { 'data-id': m.id }), th = el('th', { scope: 'row' }); th.innerHTML = `<div class="rowh"><div><b>${m.algo}</b><span>${m.algo === 'LIO-SAM' ? T`${m.run} 판, ${num(m.full)}점` : T`처리·정제 지도, ${num(m.full)}점`}</span></div>${planPic(m)}</div>`; tr.append(th);
      for (const [k, name, sub] of COL) {
        const td = el('td', { 'data-c': k }), made = MADE.includes(k), d = f?.[k];
        if (made) td.append(cell(m, k, undefined, null, { png: 'PNG', svg: 'SVG', dxf: 'DXF', nav: 'Nav2' }[k], `${mapName(m)} ${m.algo} ${T(name)} ${T(sub)}`));
        else if (!d) td.append(el('span', { class: 'none', 'aria-label': T('없음'), text: '–' }));
        else td.append(soon(f, d) ? wait1(name) : cell(m, k, undefined, d, bytes(d.bytes), `${mapName(m)} ${m.algo} ${T(name)} ${bytes(d.bytes)}`, T(name)));
        if (k === 'npy') for (const [i, x] of (f?.extra || []).entries()) td.append(soon(f, x) ? wait1(LABEL.extra, true) : cell(m, 'extra', i, x, T`합성 바닥 점 ${bytes(x.bytes)}`, `${mapName(m)} ${m.algo} ${T('합성 바닥 점')} ${bytes(x.bytes)}`, '', 'sub'));
        tr.append(td);
      }
      tb.append(tr);
    }
    tbl.append(tb);
  }
  function wait1(name, sub) { return el('span', { class: `none soon${sub ? ' sub' : ''}`, text: sub ? T`합성 바닥 점 준비 중` : T('준비 중'), title: T('원본 파일을 올리는 중입니다. 올라가면 여기서 받을 수 있습니다.'), 'data-l': sub ? '' : T(name) }); }
  function cell(m, k, i, d, txt, aria, lab = '', cls = '') { const key = keyOf(m, k, i), b = el('button', { class: `cell-b ${cls}`.trim(), type: 'button', 'aria-pressed': 'false', 'aria-label': aria, 'data-k': key }, el('span', { 'data-l': lab, text: txt })); b.addEventListener('click', () => { setPick(m, k, i, d, !pick.has(key)); basket(); }); return b; }
  function setPick(m, k, i, d, on) { const key = keyOf(m, k, i); on ? pick.set(key, { m, k, d, name: LABEL[k] }) : pick.delete(key); const b = $(`.cell-b[data-k="${key}"]`); if (b) b.setAttribute('aria-pressed', on); }
  const syncFloors = () => { for (const tb of $$('#dl tbody.fl')) { const b = $('.fall', tb), ks = $$('.cell-b', tb).filter(c => !MADE.some(x => c.dataset.k.endsWith('/' + x)) && !c.dataset.k.includes('/live')).map(c => c.dataset.k); b.setAttribute('aria-pressed', ks.length > 0 && ks.every(k => pick.has(k))); } };

  $('#uses').innerHTML = USE.map(([k, t], i) => `<button role="radio" data-v="${k}" aria-checked="${!i}">${T(t)}</button>`).join('');
  const apply = v => { const [, , hot, n, rows] = USE.find(u => u[0] === v); $('#useNote').innerHTML = T(n); $('#dl').classList.toggle('focus', hot.length > 0); $$('#dl [data-c]').forEach(c => { c.classList.toggle('dim', hot.length > 0 && !hot.includes(c.dataset.c)); c.classList.toggle('hot', hot.includes(c.dataset.c)); }); $$('#dl tbody.fl').forEach(t => { t.hidden = rows === 'both' && t.dataset.n === '1'; }); }, setUse = choose($('#uses'), apply);

  $('#whatInside').innerHTML = [['2D 도면 (PNG, SVG, DXF, PGM+YAML)', '누르는 순간 이 브라우저가 3D 지도에서 만들어 줍니다. 높이나 종이 색을 바꾸거나 벽을 직접 고치고 싶으면 <a href="#map-info-4f-liosam-edit">지도 화면</a>에서 저장하세요. PNG, SVG, DXF는 벽이 반듯하게 놓이도록 건물을 돌린 그림이고, PGM+YAML은 원래 지도 좌표 그대로라서 로봇 위치와 맞습니다.'], ['3D 점 지도 (NPY)', 'NumPy 배열입니다. FAST-LIO는 x y z, LIO-SAM은 x y z r g b t zg 순서입니다. LIO-SAM 층은 2 cm에 한 점을 남긴 누적맵입니다. zg는 쌓을 때 함께 저장한 보조 높이라서 바닥에서 잰 높이가 아니고, 바닥 위 높이는 z에서 그 층 바닥 높이를 빼서 구합니다. 정보관 4층 파일에는 바닥 구멍을 메운 합성 점 203,045개가 들어 있고, 그 점만 따로 담은 파일도 받을 수 있습니다.'], ['높이 색 판 (NPY, 고를 때만)', '2 cm 누적맵과 점, 순서, x y z t zg가 모두 같고 r g b만 다릅니다. 기본 판은 스캔마다 그 스캔의 높이 범위로 무지개를 칠해서 같은 높이도 스캔마다 색이 다릅니다. 높이 색 판은 LIO-SAM 라이브 화면의 높이별 색으로 다시 칠해서 같은 높이는 늘 같은 색입니다. RViz에서 보던 모습 그대로 보고 싶을 때만 고르세요. 기본 판이 이미 있다면 아래 색 표로 직접 칠해도 됩니다.'], ['걸은 길 (NPZ)', 'LIO-SAM 지도마다 있습니다. 최종 포즈의 시각 <code>t</code>, 위치 <code>pos</code>, 자세 <code>quat</code>이고, 정보관 4층은 4,012개입니다. FAST-LIO 지도에는 걸은 길 기록이 없습니다.'], ['전체 묶음 (ZIP)', 'FAST-LIO 지도에 있습니다. 점 지도 원본과 웹용 점 파일, 설명서, 체크섬, 이용 조건, 인용 정보가 들어 있습니다.']].map(([a, b]) => `<dt>${T(a)}</dt><dd>${T(b)}</dd>`).join('');

  // 이전 판: 예전 사이트에서 받던 파일. 지금 지도와 다르지만 링크가 끊기지 않게 남긴다
  if (P.length) { $('#dlPrev').hidden = false; $('#prevList').innerHTML = `<table><thead><tr><th>${T('층')}</th><th>${T('파일')}</th><th>${T('무엇인가')}</th><th class="n">${T('크기')}</th><th>SHA-256</th></tr></thead><tbody>${P.map(p => { const m = M.find(x => x.id === p.map); return `<tr><td>${m ? mapName(m) : T('공통')}</td><td><a href="${p.url}" rel="noopener">${p.name}</a></td><td>${T(p.what)}${p.pts ? T`, ${num(p.pts)}점` : ''}</td><td class="n">${bytes(p.bytes)}</td><td class="sha">${p.sha256 ? `<button data-s="${p.sha256}">${p.sha256.slice(0, 12)}</button>` : '–'}</td></tr>`; }).join('')}</tbody></table>`; $('#prevList').addEventListener('click', e => { const s = e.target.dataset?.s; if (s) navigator.clipboard.writeText(s).then(() => toast(T('복사했습니다')), () => toast(T('복사하지 못했습니다'))); }); }

  json('maps/livecolor.json').then(C => { const ids = Object.keys(C).filter(k => !k.startsWith('_')), m4 = 'info-4f-liosam', f4 = fileOf(m4); if (!ids.length || !f4) return; $('#recolor').hidden = false; fetch('maps/livecolor.json', { method: 'HEAD' }).then(r => { const n = +r.headers.get('content-length'); if (n) $('#lcSize').textContent = bytes(n); }).catch(() => {});
    if (!$('#recolor pre .copy')) { const cb = el('button', { class: 'copy', type: 'button', text: T('복사') }); cb.addEventListener('click', () => navigator.clipboard.writeText($('#lcCode').textContent).then(() => toast(T('복사했습니다')), () => toast(T('복사하지 못했습니다')))); $('#recolor pre').append(cb); }
    $('#lcCode').textContent = `import json, numpy as np\na = np.load("${f4.npy.name}")  # ${T('2 cm 누적맵')}\nt = np.array(json.load(open("livecolor.json"))["${m4}"])  # ${T('높이, r, g, b')}\nfor c in range(3):\n    a[:, 3 + c] = np.interp(a[:, 2], t[:, 0], t[:, 1 + c])\nnp.save("${f4.npy.name.replace('.npy', '.live-color.npy')}", a)`;
    const miss = M.filter(m => m.algo === 'LIO-SAM' && !ids.includes(m.id)); $('#lcErr').textContent = T`표로 칠한 색은 높이 색 판과 255 중 5 이내로 같습니다(층마다 실제 파일과 맞춰 봤습니다).` + (miss.length ? ' ' + T`${miss.map(mapName).join(', ')}은 녹화 구간마다 표가 달라 표가 없으니 높이 색 판을 받으세요.` : ''); }).catch(() => {});

  function basket() { syncFloors(); $('#bkLinks').hidden = true; const L = [...pick.values()], web = L.filter(p => p.d), sum = web.reduce((s, p) => s + p.d.bytes, 0), made = L.length - web.length; $('#basket').hidden = !L.length; if (!L.length) return; const fl = new Set(L.map(p => `${p.m.building}${p.m.floor}`)).size; $('#bkN').textContent = L.length === 1 ? `${mapName(L[0].m)} ${L[0].m.algo} ${T(L[0].name)}` : fl === 1 ? T`${mapName(L[0].m)} ${L.length}개 담음` : T`${fl}개 층, ${L.length}개 담음`; $('#bkS').textContent = [web.length && T`받을 용량 ${bytes(sum)}`, made && T`도면 ${made}개는 여기서 만듭니다`].filter(Boolean).join(', '); $('#bkCmd').hidden = !web.length; $('#bkGet').textContent = L.length === 1 ? T('받기') : T`${L.length}개 받기`; }
  $('#bkClear').addEventListener('click', () => { pick.clear(); $$('.cell-b').forEach(b => b.setAttribute('aria-pressed', 'false')); basket(); });
  // 명령어: 받고 나서 체크섬으로 빠지거나 깨진 파일이 없는지 확인한다
  $('#bkCmd').addEventListener('click', async () => { const W = [...pick.values()].filter(p => p.d), t = [...W.map(p => `curl -L -C - -o "${p.d.name}" "${p.d.url}"`), W.some(p => p.d.sha256) ? `sha256sum -c <<'EOF'\n${W.filter(p => p.d.sha256).map(p => `${p.d.sha256}  ${p.d.name}`).join('\n')}\nEOF` : ''].filter(Boolean).join('\n'); try { await navigator.clipboard.writeText(t); toast(T('터미널에 붙여 넣으면 차례로 받고, 끝에 파일마다 OK가 나오는지 확인합니다. 끊겨도 이어 받습니다.')); } catch { toast(T('복사하지 못했습니다')); } });
  $('#bkGet').addEventListener('click', async e => {
    const btn = e.currentTarget, L = [...pick.values()]; let list = false; btn.disabled = true; const { exportPlan } = await import('./map.js');
    try { if (!window.claude?.use) for (const p of L.filter(p => p.d)) { const a = el('a', { href: p.d.url, rel: 'noopener' }); document.body.append(a); a.click(); a.remove(); await new Promise(r => setTimeout(r, 900)); }
      const by = new Map(); for (const p of L.filter(p => !p.d)) by.set(p.m, [...(by.get(p.m) || []), p.k]); for (const [m, ks] of by) { btn.textContent = T`${m.floor} 도면 만드는 중`; pl ??= new Planner(); await pl.load(m); const r = await pl.plan({ ...m.opts }); for (const k of ks) { await exportPlan(k, { name: m.source, title: mapName(m), note: T`3D 지도(${m.algo})에서 바닥 위 ${m.opts.lo.toFixed(1)}–${m.opts.hi.toFixed(1)} m를 잘라 만든 도면. Go2-3D Mapping, CC BY-NC 4.0`, shapes: r.shapes, planner: pl }); await new Promise(r => setTimeout(r, 300)); } } const web = L.filter(p => p.d); if (web.length && (web.length > 1 || window.claude?.use)) { $('#bkLinks').replaceChildren(...web.map(p => el('li', {}, el('a', { href: p.d.url, target: '_blank', rel: 'noopener' }, el('span', { text: p.d.name }), el('span', { text: bytes(p.d.bytes) }))))); list = true; toast(T('브라우저가 여러 파일 받기를 막으면 목록에서 이름을 눌러 받으세요')); } else if (web.length) toast(T('내려받기를 시작했습니다')); } catch (x) { toast(T(x.message || '받지 못했습니다. 잠시 뒤 다시 눌러 주세요.')); }
    btn.disabled = false; basket(); $('#bkLinks').hidden = !list;
  });
  return { show(a) {
    if (USE.some(u => u[0] === a)) { setUse(a); apply(a); return; }
    const tb = a && $(`#dl-${a}`); if (tb) { setUse('all'); apply('all'); requestAnimationFrame(() => { tb.scrollIntoView({ block: 'center', behavior: 'smooth' }); tb.classList.remove('flash'); void tb.offsetWidth; tb.classList.add('flash'); }); }
  } };
}
