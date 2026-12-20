// 지도 화면: 층 고르기, 3D 보기, 2D 도면으로 바꾸고 저장하기
import { $, $$, el, maps, mapName, choose, planPic, clamp, toast, save, zip, num } from './util.js';
import { Stage, hasGL } from './stage.js';
import { PlanView } from './planview.js';
import { Planner } from './planner.js';
import { toSVG, toDXF, pathOf } from './plan.js';

const PRE = { clean: { lo: 0.5, hi: 1.8, fill: 0.4, speck: 0.6, straight: true, loose: true, inside: true }, robot: { lo: 0.2, hi: 1.0, fill: 0.25, speck: 0.2, straight: false, loose: false, inside: true }, raw: { lo: 0.2, hi: 2.0, fill: 0.05, speck: 0, straight: false, loose: false, inside: false } };

export async function init() {
  const M = await maps(), st = hasGL ? new Stage($('#map3d'), { orbit: true }) : null, pv = new PlanView($('#map2d')), pl = new Planner();
  let cur = null, mode = hasGL ? '3d' : '2d', opts = { ...PRE.clean }, res = null, ready = null, turn = 0;
  if (!hasGL) { $('#nogl').hidden = false; $$('#modeSeg button').forEach(b => b.dataset.v !== '2d' && (b.disabled = true)); }

  // ---- 층 목록 ----
  const box = $('#floors'); let last = '';
  for (const m of [...M].sort((a, b) => (a.building === 'info' ? 0 : 1) - (b.building === 'info' ? 0 : 1) || (a.building < b.building ? -1 : a.building > b.building ? 1 : 0) || parseInt(b.floor) - parseInt(a.floor) || b.algo.localeCompare(a.algo))) {
    if (m.buildingName !== last) box.append(el('p', { class: 'bld', text: last = m.buildingName })); const b = el('button', { class: 'flr', 'data-id': m.id, 'aria-pressed': 'false', 'aria-label': `${mapName(m)} ${m.algo}`, onclick: () => { history.replaceState(null, '', `#map-${m.id}`); open(m); } }); b.innerHTML = `<b>${m.floor}</b>${planPic(m)}<span>${m.algo}</span>`; box.append(b);
  }
  const wait = f => { const l = $('#load'); l.hidden = f >= 1; $('i', l).style.width = `${f * 100}%`; };

  async function open(m) {
    if (cur === m) return; cur = m; res = null; const my = ++turn; $$('.flr').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === m.id)); if (m.id) $(`.flr[data-id="${m.id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    $('#mapTitle').textContent = m.title || mapName(m); $('#mapSub').textContent = m.sub || `${m.algo}, 원본 ${num(m.full)}점`; $('#roadRow').hidden = !m.path; opts = { ...PRE.clean, ...(m.blurry ? m.opts : {}) }; preset('clean'); sync(); pv.measure = $('#ruler').checked; pv.raw = null;
    if (m.walls) pv.fromMap(m);
    if (st) { st.ctl.enabled = false; st.placed = false; st.morph = mode === '2d' ? 1 : 0; if (m.local) { st.abort?.abort(); st.setMap(m); st.cloud(m.local.a, m.local.b, m.local.count); st.data = { a: m.local.a, b: m.local.b, n: m.local.count }; } else { wait(0.02); st.load(m, { on: f => my === turn && wait(f) }).catch(e => { if (e.name !== 'AbortError' && my === turn) { wait(1); toast('점 지도를 받지 못했습니다. 연결을 확인하고 층을 다시 눌러 주세요.'); cur = null; } }); } st.reset(); st.ctl.enabled = mode !== '2d'; st.showRoad($('#road').checked); }
    ready = m.local ? Promise.resolve() : pl.load(m); ready.then(() => my === turn && make(!!m.local)).catch(() => my === turn && ($('#planStat').textContent = '변환에 필요한 파일을 받지 못했습니다. 층을 다시 눌러 주세요.'));
  }
  async function make(first) {
    const my = turn, t0 = performance.now(); $('#planStat').textContent = '계산하는 중입니다'; const r = await pl.plan({ ...opts }); if (!r || my !== turn) return; res = r; pv.set(r.shapes, r.raw, !first);
    if (cur.local && first) { cur.size = [r.shapes.W, r.shapes.H]; cur.walls = pathOf(r.shapes.walls.concat(r.shapes.rest), r.shapes.H); cur.room = pathOf(r.shapes.room, r.shapes.H); cur.box = r.box; if (st) { const en = st.ctl.enabled; st.ctl.enabled = false; st.setMap(cur); st.cloud(cur.local.a, cur.local.b, cur.local.count); st.reset(); st.ctl.enabled = en; } pv.s = 0; pv.redraw(); }
    $('#planStat').textContent = `${r.shapes.W.toFixed(1)} × ${r.shapes.H.toFixed(1)} m, 실내 약 ${Math.round(r.area)} m². 곧은 벽 ${r.count}개. ${((performance.now() - t0) / 1000).toFixed(1)}초 걸렸습니다.` + (cur.blurry ? ' 이 지도는 원본 벽이 두껍게 번져 있어 정리하지 않고 보여 줍니다. 깔끔한 도면은 같은 층 LIO-SAM 지도에서 나옵니다.' : '');
  }

  // ---- 보기 방식 ----
  const stage = $('#stage'), p3 = $('#pane3'), p2 = $('#pane2');
  async function setMode(v) {
    if (v === mode) return; const was = mode; mode = v; $('#panel3').hidden = v === '2d'; $('#panel2').hidden = v === '3d'; stage.classList.toggle('both', v === 'both');
    if (!st) return; st.ctl.enabled = false; st.placed = false;
    if (v === '2d') { p3.hidden = false; p2.hidden = true; await frames(); st.resize(); await st.animate(1, 1500, t => stage.classList.toggle('paper', t > 0.5)); if (mode !== '2d') return; p2.hidden = false; p3.hidden = true; pv.s = 0; pv.ow = undefined; await frames(); pv.redraw(); }
    else { if (was === '2d') st.morph = 1; p3.hidden = false; p2.hidden = v === '3d'; await frames(); st.resize(); pv.s = 0; pv.ow = undefined; pv.redraw(); await st.animate(0, 1500, t => stage.classList.toggle('paper', t > 0.5 && v !== 'both')); if (mode === v) { st.placed = false; st.pose(); st.ctl.enabled = true; } }
  }
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const setSeg = choose($('#modeSeg'), setMode);

  // ---- 3D 설정 ----
  const on = (id, f) => $(id).addEventListener('input', f);
  if (st) {
    on('#cut', e => { st.u.uCut.value = +e.target.value; $('#cutOut').textContent = `${(+e.target.value).toFixed(1)} m`; st.dirty = true; }); on('#dot', e => { const v = +e.target.value; st.u.uSize.value = v; $('#dotOut').textContent = v < 0.06 ? '작게' : v > 0.1 ? '크게' : '보통'; st.dirty = true; });
    on('#road', e => st.showRoad(e.target.checked)); choose($('#colorSeg'), v => { st.u.uMode.value = +v; st.dirty = true; }); $$('[data-look]').forEach(b => b.addEventListener('click', () => { st.ctl.enabled = false; st.look(b.dataset.look); st.ctl.enabled = true; st.ctl.update(); }));
    $('#savePly').addEventListener('click', () => { const d = st.data, q = cur?.pts; if (!d?.n) return toast('점 지도를 아직 받는 중입니다'); const cut = st.u.uCut.value, c = Math.cos(cur.col.angle), s = Math.sin(cur.col.angle); let k = 0; const v = new DataView(new ArrayBuffer(d.n * 12)); for (let i = 0; i < d.n; i++) { if (d.b[2 * i] * 0.0216 - 1 > cut) continue; const x = d.a[3 * i] / 65535 * q.W + q.x0, y = d.a[3 * i + 1] / 65535 * q.H + q.y0; v.setFloat32(k++ * 4, x * c - y * s, true); v.setFloat32(k++ * 4, x * s + y * c, true); v.setFloat32(k++ * 4, d.a[3 * i + 2] / 65535 * q.D + q.z0, true); } save(`${name()}_web.ply`, new Blob([`ply\nformat binary_little_endian 1.0\ncomment web-reduced copy, original map frame, metres, CC BY-NC 4.0\nelement vertex ${k / 3}\nproperty float x\nproperty float y\nproperty float z\nend_header\n`, v.buffer.slice(0, k * 4)])); });
  }

  // ---- 2D 설정 ----
  const preset = choose($('#presets'), p => { opts = { ...PRE[p], ...(cur.blurry && p === 'clean' ? cur.opts : {}) }; sync(); make(); }, 'p');
  function sync() { $('#lo').value = opts.lo; $('#hi').value = opts.hi; $('#fill').value = opts.fill; $('#speck').value = opts.speck; for (const k of ['straight', 'loose', 'inside']) $('#' + k).checked = opts[k]; labels(); }
  function labels() { $('#bandOut').textContent = `${opts.lo.toFixed(1)} – ${opts.hi.toFixed(1)} m`; $('#band').style.setProperty('--a', `${opts.lo / 3 * 100}%`); $('#band').style.setProperty('--b', `${opts.hi / 3 * 100}%`); $('#fillOut').textContent = `${Math.round(opts.fill * 100)}%`; $('#speckOut').textContent = opts.speck ? `${opts.speck.toFixed(1)} m` : '안 지움'; }
  on('#lo', () => { opts.lo = Math.min(+$('#lo').value, opts.hi - 0.1); $('#lo').value = opts.lo; labels(); make(); }); on('#hi', () => { opts.hi = Math.max(+$('#hi').value, opts.lo + 0.1); $('#hi').value = opts.hi; labels(); make(); });
  on('#fill', e => { opts.fill = +e.target.value; labels(); make(); }); on('#speck', e => { opts.speck = +e.target.value; labels(); make(); }); for (const k of ['straight', 'loose', 'inside']) on('#' + k, e => { opts[k] = e.target.checked; make(); });
  const setPaper = choose($('#paperSeg'), v => { pv.paper = v; stage.classList.toggle('blue', v === 'blue'); pv.redraw(); }); on('#gridOn', e => { pv.grid = e.target.checked; pv.redraw(); }); on('#ghost', e => { pv.ghost = e.target.checked; pv.redraw(); }); on('#ruler', e => { pv.measure = e.target.checked; pv.pts = []; $('#map2d').classList.toggle('ruler', pv.measure); pv.redraw(); });

  // ---- 저장 ----
  const name = () => (cur.id ? cur.source : cur.title).replace(/[^\w.가-힣-]+/g, '_');
  const note = () => cur.id ? `3D 지도(${cur.algo})에서 바닥 위 ${opts.lo.toFixed(1)}–${opts.hi.toFixed(1)} m를 잘라 만든 도면. Go2-3D Mapping, CC BY-NC 4.0` : `3D 지도에서 바닥 위 ${opts.lo.toFixed(1)}–${opts.hi.toFixed(1)} m를 잘라 만든 도면`;
  $('.exports').addEventListener('click', async e => { const x = e.target.closest('button')?.dataset.x; if (!x) return; if (!res) return toast('도면을 아직 만드는 중입니다'); await exportPlan(x, { name: name(), title: $('#mapTitle').textContent, note: note(), shapes: res.shapes, paper: pv.paper, grid: pv.grid, planner: pl }); });

  // ---- 내 파일 ----
  async function own(file) {
    if (!file) return; const { parse } = await import('./parse.js'); $('#load').hidden = false; toast(`${file.name} 읽는 중`);
    try { const p = await parse(file, f => wait(Math.min(0.9, f * 0.9) + 0.02)); if (p.length < 3000) throw Error('점이 너무 적습니다. 1,000점 이상인 지도를 열어 주세요.'); const total = p.length / 3, r = await pl.ask({ type: 'points', p }, [p.buffer]), c = r.meta; wait(1); cur = null;
      const m = { title: file.name.replace(/\.\w+$/, ''), sub: `내 파일, ${num(total)}점`, local: r, size: [c.w * c.res, c.h * c.res], walls: '', room: '', pts: { x0: c.u0, y0: c.v0, z0: c.floor - 3, W: c.w * c.res, H: c.h * c.res, D: 10 }, col: c, box: { x0: 0, y0: 0, x1: c.w, y1: c.h } };
      history.replaceState(null, '', '#map'); open(m); setSeg('2d'); setMode('2d'); } catch (e) { wait(1); toast(e.message); }
  }
  $('#ownFile').addEventListener('change', e => { own(e.target.files[0]); e.target.value = ''; });
  let drag = 0; stage.addEventListener('dragenter', e => { e.preventDefault(); drag++; $('#dropHint').hidden = false; }); stage.addEventListener('dragleave', () => { if (--drag <= 0) { drag = 0; $('#dropHint').hidden = true; } }); stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', e => { e.preventDefault(); drag = 0; $('#dropHint').hidden = true; own(e.dataTransfer.files[0]); });

  if (!hasGL) { p3.hidden = true; p2.hidden = false; $('#panel3').hidden = true; $('#panel2').hidden = false; setSeg('2d'); stage.classList.add('paper'); }
  return { show(arg) { const two = arg.endsWith('-2d'), id = arg.replace(/-2d$/, ''), m = M.find(x => x.id === id) || (cur ? null : M.find(x => x.id === 'info-4f-liosam')); if (m) open(m); if (two && mode !== '2d') { setSeg('2d'); setMode('2d'); } st?.resize(); } };
}

/** 도면을 파일로. 다운로드 화면에서도 함께 쓴다 */
export async function exportPlan(x, { name, title, note, shapes, paper = 'white', grid = true, planner }) {
  if (x === 'svg' || x === 'png') {
    const s = toSVG(shapes, { title: title + ' 도면', note, paper, grid, pxPerM: x === 'png' ? clamp(4000 / Math.max(shapes.W + 6, 34), 12, 60) : 20 }); if (x === 'svg') return save(`${name}_plan.svg`, s, 'image/svg+xml');
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await im.decode(); const c = el('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return save(`${name}_plan.png`, await new Promise(r => c.toBlob(r, 'image/png')), 'image/png');
  }
  if (x === 'dxf') return save(`${name}_plan.dxf`, toDXF(shapes), 'image/vnd.dxf');
  if (x === 'nav') { const n = name.replace(/[^\w.-]/g, '_'), r = await planner.ask({ type: 'pgm', name: n }); return save(`${n}_nav2.zip`, zip([[`${n}.pgm`, r.pgm], [`${n}.yaml`, r.yaml]]), 'application/zip'); }
}
