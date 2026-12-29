// 지도 화면: 층 고르기, 3D 보기(밀도, 음영, 거리 재기, 시점 공유), 2D 도면으로 바꾸고 고치고 저장하기
import { $, $$, el, T, lang, maps, json, mapName, bldName, floorName, choose, planPic, clamp, toast, save, zip, unzip, num, bytes, calm, FORMAT, ROOT } from './util.js';
import { Stage, hasGL, THREE } from './stage.js';
import { PlanView } from './planview.js';
import { Planner } from './planner.js';
import { toSVG, toDXF, pathOf } from './plan.js';
import { Editor } from './edit.js';
import { packEdits, unpackEdits, readPGM, readYAML, fromPixels, patchPGM } from './grid.js';

// 로봇 주행용: 바닥 위 0.2–1.8 m의 절반 이상이 차야 벽으로 본다. 1 m까지만 보면 따라 걷던 사람 자국이 길을 막는다(4층에서 걸은 길 1,004점 중 153점 → 5점)
const PRE = { clean: { lo: 0.5, hi: 1.8, fill: 0.4, speck: 0.6, straight: true, loose: true, inside: true }, robot: { lo: 0.2, hi: 1.8, fill: 0.5, speck: 0.3, straight: false, loose: true, inside: true }, raw: { lo: 0.2, hi: 2.0, fill: 0.05, speck: 0, straight: false, loose: false, inside: false } };

/** 고친 내용은 지도와 쓰임새마다 따로 이 브라우저에 남긴다 */
const memo = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); return true; } catch { return false; } } };
const mark = (...L) => { let h = 2166136261; for (const b of L) for (let i = 0; i < b.length; i++) h = Math.imul(h ^ (typeof b === 'string' ? b.charCodeAt(i) : b[i]), 16777619); return (h >>> 0).toString(36); };

export async function init() {
  const [M, I] = await Promise.all([maps(), json('maps/info.json')]), st = hasGL ? new Stage($('#map3d'), { orbit: true }) : null, pv = new PlanView($('#map2d')), pl = new Planner();
  let cur = null, mode = hasGL ? '3d' : '2d', opts = { ...PRE.clean }, res = null, ready = null, turn = 0, lod = 'std', ruler = false, pts3 = [], pre = 'clean', plain = null, making = 0, paper0 = null;
  if (!hasGL) { $('#nogl').hidden = false; $$('#modeSeg button').forEach(b => b.dataset.v !== '2d' && (b.disabled = true)); }

  // ---- 층 목록 ----
  const box = $('#floors'); let last = '';
  for (const m of [...M].sort((a, b) => (a.building === 'info' ? 0 : 1) - (b.building === 'info' ? 0 : 1) || (a.building < b.building ? -1 : a.building > b.building ? 1 : 0) || parseInt(b.floor) - parseInt(a.floor) || b.algo.localeCompare(a.algo))) {
    if (m.buildingName !== last) { last = m.buildingName; box.append(el('p', { class: 'bld', text: bldName(m) })); } const b = el('button', { class: 'flr', 'data-id': m.id, 'aria-pressed': 'false', 'aria-label': `${mapName(m)} ${m.algo}`, onclick: () => { history.replaceState(null, '', `#map-${m.id}${mode === '2d' ? '-2d' : ''}`); open(m); } }); b.innerHTML = `<b>${m.floor}</b>${planPic(m)}<span>${m.algo}</span>`; box.append(b);
  }
  const wait = f => { const l = $('#load'); l.hidden = f >= 1; $('i', l).style.width = `${f * 100}%`; };

  async function open(m) {
    if (cur === m) return; if (E.on) await edit(false); cur = m; res = plain = null; E.clear(); if (!m.grid && paper0) { $(`#paperSeg [data-v=${paper0}]`).click(); paper0 = null; } const my = ++turn; for (const b of $$('#modeSeg button')) b.disabled = b.dataset.v !== '2d' && (!hasGL || !!m.grid); $('#convert').hidden = !!m.grid; $$('.flr').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === m.id)); if (m.id) { const b = $(`.flr[data-id="${m.id}"]`); b?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    $('#mapTitle').textContent = m.title || mapName(m); $('#mapSub').textContent = m.sub || m.algo; $('#tbSize').textContent = `${m.size[0].toFixed(1)} × ${m.size[1].toFixed(1)} m`; $('#tbPts').parentNode.hidden = !!m.grid; $('#tbPts').textContent = m.full ? num(m.full) : m.local ? num(m.local.count) : ''; $('#roadRow').hidden = $('#walkRow').hidden = !m.path; pv.path = m.path ? { P: m.path, b: m.box } : null; document.title = `${m.title || mapName(m)} | Go2-3D Mapping`; clear3(); take('clean'); preset('clean'); tags(); pv.measure = ruler; pv.raw = null; info(m); setLod('std'); lod = 'std'; lodNote(); const one = !I[m.id]?.lod?.length; $$('#lodSeg button').forEach(b => { b.disabled = b.dataset.v !== 'std' && (FORMAT === 'json' || one); });
    if (m.walls) pv.fromMap(m);
    if (m.grid) { ready = Promise.resolve(); return make(true); }
    if (st) { st.ctl.enabled = false; st.placed = false; st.morph = mode === '2d' ? 1 : 0; if (m.local) { st.abort?.abort(); st.setMap(m); st.cloud(m.local.a, m.local.b, m.local.count); st.data = { a: m.local.a, b: m.local.b, n: m.local.count }; } else { wait(0.02); st.load(m, { on: f => my === turn && wait(f) }).catch(e => { if (e.name !== 'AbortError' && my === turn) { wait(1); toast(T('점 지도를 받지 못했습니다. 연결을 확인하고 층을 다시 눌러 주세요.')); cur = null; } }); } st.reset(); st.ctl.enabled = mode !== '2d'; st.showRoad($('#road').checked); }
    ready = m.local ? Promise.resolve() : pl.load(m); ready.then(() => my === turn && make(!!m.local)).catch(() => my === turn && ($('#planStat').textContent = T('변환에 필요한 파일을 받지 못했습니다. 층을 다시 눌러 주세요.')));
  }
  async function make(first) {
    const my = turn, mk = ++making, t0 = performance.now(), sv = memo.get(key()), old = sv && sv.w === cur.col.w && sv.h === cur.col.h; $('#planStat').textContent = T('계산하는 중입니다'); let r; if (cur.grid) { r = { ...await pl.ask({ type: 'shapes', grid: cur.grid, meta: cur.col }), count: 0 }; if (my !== turn) return; plain = r; E.load(cur.grid, cur.col, old && unpackEdits(sv.ov, cur.grid.length)); res = await withEdits(); if (my !== turn) return; pv.set(res.shapes, null, !first, res.box, r.box, cur.col.res); pv.raw = null; stat(); return; }
    r = await pl.plan({ ...opts }); if (!r || my !== turn) return; plain = res = r; if (mk === making) { if (old) { const g = await pl.ask({ type: 'grid' }); if (my !== turn || mk !== making) return; E.load(g.grid, cur.col, unpackEdits(sv.ov, g.grid.length)); keep(); res = await withEdits(); if (my !== turn || mk !== making) return; } else E.clear(); } pv.set(res.shapes, r.raw, !first, res.box, r.box);
    if (cur.local && first) { cur.size = [r.shapes.W, r.shapes.H]; cur.walls = pathOf(r.shapes.walls.concat(r.shapes.rest), r.shapes.H); cur.room = pathOf(r.shapes.room, r.shapes.H); cur.box = r.box; $('#tbSize').textContent = `${cur.size[0].toFixed(1)} × ${cur.size[1].toFixed(1)} m`; if (st) { const en = st.ctl.enabled; st.ctl.enabled = false; st.setMap(cur); st.cloud(cur.local.a, cur.local.b, cur.local.count); st.reset(); st.ctl.enabled = en; } pv.s = 0; pv.redraw(); }
    stat((performance.now() - t0) / 1000);
  }
  function stat(sec) {
    const r = res; tags(); $('#editNote').textContent = T(E.count ? '직접 고친 도면입니다. 저장하면 고친 모습 그대로 나갑니다.' : '틈으로 새어 나간 바닥을 지우고, 울퉁불퉁한 벽을 펴고, 벽을 새로 그을 수 있습니다.'); $('#editBtn2').textContent = $('#editBtn span').textContent = T(E.on ? '고치기 끝내기' : E.count ? '이어서 고치기' : '도면 고치기');
    const low = pre === 'robot' && !cur.grid ? ' ' + T('높이가 1 m쯤 안 되는 물건은 빠져 있습니다. 로봇이 피해야 하면 고치기에서 그려 넣으세요.') : '';
    if (cur.grid || E.count) { $('#planStat').textContent = T`${r.shapes.W.toFixed(1)} × ${r.shapes.H.toFixed(1)} m, 빈 바닥 약 ${Math.round(r.area)} m². 한 칸은 ${+(cur.col.res * 100).toFixed(2)} cm입니다.` + low; return; }
    $('#planStat').textContent = T`${r.shapes.W.toFixed(1)} × ${r.shapes.H.toFixed(1)} m, 실내 약 ${Math.round(r.area)} m². 곧은 벽 ${r.count}개.` + (sec ? ' ' + T`${sec.toFixed(1)}초 걸렸습니다.` : '') + low + (cur.blurry ? ' ' + T('이 지도는 원본 벽이 두껍게 번져 있어 정리하지 않고 보여 줍니다. 깔끔한 도면은 같은 층 LIO-SAM 지도에서 나옵니다.') : '');
  }

  // ---- 도면 고치기 ----
  const key = () => `go2-edit:${cur.id ? `${cur.id}:${pre}` : `${cur.mark || mark(cur.title, String(cur.local?.total), `${cur.col.w}x${cur.col.h}`)}:${cur.grid ? 'pgm' : pre}`}`; let full = false;
  const E = new Editor(pv, { tool: () => { if (ruler) $('#tMeasure').click(); }, change: () => { clearTimeout(E.later); E.later = setTimeout(keep, 350); } });
  window.__edit = E; function keep() { clearTimeout(E.later); E.later = 0; if (!E.g) return; const ok = memo.set(key(), E.count ? { w: E.w, h: E.h, opts: { ...opts }, ov: packEdits(E.edits()) } : null); if (!ok && !full) { full = true; toast(T('브라우저 저장 공간이 부족합니다. 창을 닫기 전에 파일로 저장해 주세요.')); } }
  addEventListener('pagehide', () => E.later && keep());
  /** 쓰임새를 고르고, 예전에 고친 도면이 있으면 그때의 변환 값까지 되살린다 */
  function take(p) { pre = p; opts = { ...PRE[p], ...(cur.blurry ? p === 'clean' ? cur.opts : { inside: false } : {}), ...(cur.col && memo.get(key())?.opts || {}) }; sync(); }
  const tags = () => { const now = pre; for (const b of $$('#presets button')) { pre = b.dataset.p; cur?.col && !cur.grid && memo.get(key()) ? b.setAttribute('data-made', T('고침')) : b.removeAttribute('data-made'); } pre = now; };
  /** 고친 칸이 있으면 그 모습으로 도면 선을 다시 만든다 */
  async function withEdits() { return E.count ? { ...plain, ...await pl.ask({ type: 'shapes', grid: E.g, meta: meta() }) } : plain; }
  const meta = () => { const { w, h, res, u0, v0, angle } = cur.col; return { w, h, res, u0, v0, angle }; };
  async function edit(on) {
    if (on === E.on) return; const my = turn;
    if (on) { if (mode === '3d') { setSeg('2d'); await setMode('2d'); } if (!res) { toast(T('도면을 아직 만드는 중입니다')); return; } if (!E.g) { const g = await pl.ask({ type: 'grid' }); if (my !== turn) return; E.load(g.grid, cur.col); } E.start(); }
    else { keep(); E.stop(); res = await withEdits(); if (my !== turn) return; pv.set(res.shapes, null, true, res.box, plain.box, cur.col.res); }
    stage.classList.toggle('edit', on); $('#convert').hidden = on || !!cur.grid; $('#toEdit').hidden = on; $('#editPane').hidden = !on; $('#panel3').hidden = on || mode === '2d'; $('#planStat').hidden = on; $('#etools').hidden = !on; $('#editBtn').setAttribute('aria-pressed', on); stat(); $('.panel').scrollTop = 0; pv.redraw();
  }
  $('#editBtn').addEventListener('click', () => edit(!E.on)); $('#editBtn2').addEventListener('click', () => edit(true)); $('#eDone').addEventListener('click', () => edit(false)); $('#eReset').addEventListener('click', () => { E.reset(); toast(T('고치기 전으로 돌렸습니다. 되돌리기를 누르면 다시 살아납니다.')); });

  // ---- 지도 정보 ----
  function info(m) {
    const b = $('#mapInfoBody'), i = I[m.id]; $('#mapInfo').hidden = !i; if (!i) return; const tw = M.find(x => x !== m && x.building === m.building && x.floor === m.floor), k = lang === 'en' ? 1 : 0, f = m.algo === 'FAST-LIO', row = (a, v) => `<dt>${T(a)}</dt><dd>${v}</dd>`;
    b.innerHTML = `<dl>${row('만든 방법', m.algo)}${row('분류', T(i.prov === 'canonical-original' ? '정본 처리 지도' : '처리·정제 지도'))}${row('처리 내용', i.note[k] || T(f ? '공개 서버에 있던 가장 이른 정제본입니다. FAST-LIO로 누적한 뒤 동적인 점을 지웠습니다.' : 'LIO-SAM 누적 후 후처리 필터링(다중경로 거울상, 원거리 고스트, 뒤따르던 사람, 안개)'))}${row('도면 크기', `${m.size[0].toFixed(1)} × ${m.size[1].toFixed(1)} m`)}${row('좌표계', `${i.frame[k] || T(f ? '바닥 z = 0, +z 위쪽, 거울상 없음으로 변환한 좌표계' : 'LIO-SAM 월드 좌표계(시작 시점의 LiDAR 좌표계), +z 위쪽')}, ${T('바닥')} z = ${i.floor} m`)}${row('필드', `<code>${m.algo === 'LIO-SAM' ? 'x y z r g b t zg' : 'x y z'}</code>`)}${(t => t?.available ? row('걸은 길', T`수평 ${t.length_m.toFixed(1)} m, ${t.duration_s.toFixed(1)}초, 포즈 ${num(t.points)}개. 시작과 끝의 차이 ${t.closure_m} m`) : row('걸은 길', T('기록 없음')))(i.traj)}${i.limits?.length ? row('남은 한계', `<ul class="lims">${i.limits.map(l => `<li>${l[k]}</li>`).join('')}</ul>`) : ''}${row('원본 파일', `${i.file}${i.bytes ? `, ${bytes(i.bytes)}` : ''}`)}${i.sha ? row('SHA-256', `<button class="copy" data-s="${i.sha}">${i.sha.slice(0, 16)}…</button>`) : ''}</dl><p class="row" style="margin-top:14px;gap:16px">${tw ? `<a class="go" href="#map-${tw.id}">${T`같은 층 ${tw.algo} 보기`}</a>` : ''}<a class="go" href="#download-${m.building}-${m.floor.toLowerCase()}">${T('이 층 파일 받기')}</a></p>`;
  } $('#mapInfoBody').addEventListener('click', e => { const s = e.target.dataset?.s; if (s) navigator.clipboard.writeText(s).then(() => toast(T('복사했습니다')), () => toast(T('복사하지 못했습니다'))); });

  // ---- 보기 방식 ----
  const stage = $('#stage'), p3 = $('#pane3'), p2 = $('#pane2');
  let pad0 = null; async function setMode(v) {
    if (v === mode) return; if (E.on && v === '3d') await edit(false); const was = mode; mode = v; clear3(); $('#panel3').hidden = v === '2d' || E.on; $('#panel2').hidden = v === '3d'; stage.classList.toggle('both', v === 'both'); if (cur?.id) history.replaceState(null, '', `#map-${cur.id}${v === '2d' ? '-2d' : ''}`);
    if (!st) return; st.ctl.enabled = false; st.placed = false; pad0 ||= st.pad; st.pad = v === 'both' ? [0.13, 0.1, 0.13, 0.14] : pad0;
    if (v === '2d') { p3.hidden = false; p2.hidden = true; await frames(); st.resize(); await st.animate(1, 1500, t => stage.classList.toggle('paper', t > 0.5)); if (mode !== '2d') return; p2.hidden = false; p3.hidden = true; pv.s = 0; pv.ow = undefined; await frames(); pv.redraw(); }
    else { if (was === '2d') st.morph = 1; p3.hidden = false; p2.hidden = v === '3d'; await frames(); st.resize(); pv.s = 0; pv.ow = undefined; pv.redraw(); await st.animate(0, 1500, t => stage.classList.toggle('paper', t > 0.5 || v === 'both')); if (mode === v) { st.placed = false; st.pose(); st.ctl.enabled = true; } }
  }
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const setSeg = choose($('#modeSeg'), setMode);

  // ---- 3D 설정 ----
  const on = (id, f) => $(id).addEventListener('input', f);
  if (st) {
    on('#cut', e => { st.u.uCut.value = +e.target.value; $('#cutOut').textContent = `${(+e.target.value).toFixed(1)} m`; st.dirty = true; }); on('#dot', e => { const v = +e.target.value; st.u.uSize.value = v; $('#dotOut').textContent = T(v < 0.06 ? '작게' : v > 0.1 ? '크게' : '보통'); st.dirty = true; });
    on('#road', e => st.showRoad(e.target.checked)); on('#shade', e => { st.edl = e.target.checked ? 1 : 0; st.dirty = true; }); choose($('#colorSeg'), v => { st.u.uMode.value = +v; st.dirty = true; }); $$('[data-look]').forEach(b => b.addEventListener('click', () => { st.ctl.enabled = false; st.look(b.dataset.look); st.ctl.enabled = true; st.ctl.update(); }));
    $('#savePly').addEventListener('click', () => { const d = st.data, q = cur?.pts; if (!d?.n) return toast(T('점 지도를 아직 받는 중입니다')); const cut = st.u.uCut.value, c = Math.cos(cur.col.angle), s = Math.sin(cur.col.angle); let k = 0; const v = new DataView(new ArrayBuffer(d.n * 12)); for (let i = 0; i < d.n; i++) { if (d.b[2 * i] * 0.0216 - 1 > cut) continue; const x = d.a[3 * i] / 65535 * q.W + q.x0, y = d.a[3 * i + 1] / 65535 * q.H + q.y0; v.setFloat32(k++ * 4, x * c - y * s, true); v.setFloat32(k++ * 4, x * s + y * c, true); v.setFloat32(k++ * 4, d.a[3 * i + 2] / 65535 * q.D + q.z0, true); } save(`${name()}_web.ply`, new Blob([`ply\nformat binary_little_endian 1.0\ncomment web-reduced copy, original map frame, metres, CC BY-NC 4.0\nelement vertex ${k / 3}\nproperty float x\nproperty float y\nproperty float z\nend_header\n`, v.buffer.slice(0, k * 4)])); });
  }
  const lodNote = () => { const i = I[cur?.id]; $('#lodNote').textContent = !i ? '' : lod === 'std' ? (i.lod?.length ? T`${num(cur.points)}점, ${bytes(cur.points * 8)}` : T`${num(cur.points)}점, ${bytes(cur.points * 8)}. 이 지도는 한 가지 밀도만 있습니다`) : (l => T`${num(l[0])}점, ${bytes(l[3])}`)(i.lod[lod === 'low' ? 0 : 2]); };
  const setLod = choose($('#lodSeg'), async v => { if (!cur?.id || !st || v === lod) return; lod = v; lodNote(); const my = turn; st.abort?.abort(); clear3(); if (v === 'std') { wait(0.02); const en = st.ctl.enabled; await st.load(cur, { on: f => my === turn && lod === v && wait(f) }).catch(() => {}); st.ctl.enabled = en; st.showRoad($('#road').checked); return; } const L = I[cur.id].lod[v === 'low' ? 0 : 2]; wait(0.02); try { await st.raw(cur, ROOT + L[2], L[0], f => my === turn && lod === v && wait(f)); } catch (e) { if (e.name !== 'AbortError' && my === turn) { wait(1); lod = 'std'; setLod('std'); lodNote(); toast(T('이 밀도의 파일을 받지 못했습니다. 보통 밀도로 보여 드립니다.')); } } }); if (FORMAT === 'json') $$('#lodSeg button').forEach(b => { b.disabled = b.dataset.v !== 'std'; });

  // ---- 거리 재기, 화면 저장, 주소 복사, 전체 화면 ----
  const ov = $('#over3'), clear3 = () => { pts3 = []; ov.replaceChildren(); }, S = (n, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const draw3 = () => { if (!pts3.length) return; const P = pts3.map(p => st.toScreen(p)); ov.replaceChildren(); if (P.length === 2 && P[0] && P[1]) { const d = Math.hypot(...pts3[0].map((v, i) => v - pts3[1][i])); ov.append(S('line', { x1: P[0][0], y1: P[0][1], x2: P[1][0], y2: P[1][1] })); const t = S('text', { x: (P[0][0] + P[1][0]) / 2, y: (P[0][1] + P[1][1]) / 2 - 12 }); t.textContent = `${d.toFixed(2)} m`; ov.append(t); } for (const p of P) if (p) ov.append(S('circle', { cx: p[0], cy: p[1], r: 6 })); };
  if (st) { st.after = draw3; let dn = null; const c = $('#map3d'); c.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY]; }); c.addEventListener('pointerup', e => { if (!ruler || !dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 5) return; const r = c.getBoundingClientRect(), p = st.pick(e.clientX - r.left, e.clientY - r.top, e.pointerType === 'touch' ? 18 : 10); if (!p) return toast(T('점이 있는 곳을 눌러 주세요')); if (pts3.length > 1) pts3 = []; pts3.push(p); draw3(); if (pts3.length === 2) toast(T`두 점 사이 ${Math.hypot(...pts3[0].map((v, i) => v - pts3[1][i])).toFixed(2)} m`); }); }
  $('#tMeasure').addEventListener('click', e => { ruler = !ruler; e.currentTarget.setAttribute('aria-pressed', ruler); pv.measure = ruler; pv.pts = []; clear3(); for (const c of ['#map2d', '#map3d']) $(c).classList.toggle('ruler', ruler); pv.redraw(); if (ruler) { E.drop(); toast(T('거리를 잴 두 점을 누르세요')); } E.cursor(); });
  $('#tShot').addEventListener('click', async () => { if (mode === '2d') { const b = await new Promise(r => $('#map2d').toBlob(r, 'image/png')); return save(`${name()}_view.png`, b, 'image/png'); } if (!st) return; st.render(); const c = $('#map3d'), o = el('canvas', { width: c.width, height: c.height }), g = o.getContext('2d'); g.drawImage(c, 0, 0); if (pts3.length) { const r = c.width / c.clientWidth, P = pts3.map(p => st.toScreen(p)); g.scale(r, r); g.strokeStyle = '#fff'; g.lineWidth = 1.5; if (P[1]) { g.beginPath(); g.moveTo(...P[0]); g.lineTo(...P[1]); g.stroke(); g.font = '640 16px "Wanted Sans Variable",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(`${Math.hypot(...pts3[0].map((v, i) => v - pts3[1][i])).toFixed(2)} m`, (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2 - 12); } g.fillStyle = '#ff4f8b'; for (const p of P) { g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); g.stroke(); } } save(`${name()}_view.png`, await new Promise(r => o.toBlob(r, 'image/png')), 'image/png'); });
  const enc = v => Math.round(clamp(v, -999, 999) * 20 + 20000).toString(36).padStart(4, '0'), dec = s => (parseInt(s, 36) - 20000) / 20;
  $('#tLink').addEventListener('click', async () => { if (!cur?.id) return toast(T('내 파일은 이 브라우저에만 있어서 주소로 나눌 수 없습니다')); const c = st?.cam.position, t = st?.ctl.target, h = `#map-${cur.id}` + (mode === '2d' || !st ? '-2d' : `-v${[c.x, c.y, c.z, t.x, t.y, t.z].map(enc).join('')}`), u = new URL(location.href); u.hash = h; try { await navigator.clipboard.writeText(u.href); toast(T('지금 보는 시점의 주소를 복사했습니다')); } catch { history.replaceState(null, '', h); toast(T('주소창의 주소를 복사하세요')); } });
  $('#tFull').addEventListener('click', () => { const f = document.body.classList.toggle('full'); $('#tFull').setAttribute('aria-pressed', f); if (f) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen(); }); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { document.body.classList.remove('full'); $('#tFull').setAttribute('aria-pressed', 'false'); } });

  // ---- 2D 설정 ----
  const preset = choose($('#presets'), p => { if (E.later) keep(); take(p); make(); }, 'p');
  function sync() { $('#lo').value = opts.lo; $('#hi').value = opts.hi; $('#fill').value = opts.fill; $('#speck').value = opts.speck; for (const k of ['straight', 'loose', 'inside']) $('#' + k).checked = opts[k]; labels(); }
  function labels() { $('#bandOut').textContent = `${opts.lo.toFixed(1)} – ${opts.hi.toFixed(1)} m`; $('#band').style.setProperty('--a', `${opts.lo / 3 * 100}%`); $('#band').style.setProperty('--b', `${opts.hi / 3 * 100}%`); $('#fillOut').textContent = `${Math.round(opts.fill * 100)}%`; $('#speckOut').textContent = opts.speck ? `${opts.speck.toFixed(1)} m` : T('안 지움'); }
  on('#lo', () => { opts.lo = Math.min(+$('#lo').value, opts.hi - 0.1); $('#lo').value = opts.lo; labels(); make(); }); on('#hi', () => { opts.hi = Math.max(+$('#hi').value, opts.lo + 0.1); $('#hi').value = opts.hi; labels(); make(); });
  on('#fill', e => { opts.fill = +e.target.value; labels(); make(); }); on('#speck', e => { opts.speck = +e.target.value; labels(); make(); }); for (const k of ['straight', 'loose', 'inside']) on('#' + k, e => { opts[k] = e.target.checked; make(); });
  choose($('#paperSeg'), v => { pv.paper = v; stage.classList.toggle('blue', v === 'blue'); stage.classList.toggle('pgm', v === 'pgm'); pv.redraw(); }); on('#gridOn', e => { pv.grid = e.target.checked; pv.redraw(); }); on('#ghost', e => { pv.ghost = e.target.checked; pv.redraw(); }); on('#walk', e => { pv.walk = e.target.checked; pv.redraw(); });

  // ---- 저장 ----
  const name = () => (cur.id ? cur.source : cur.title).replace(/[^\w.가-힣-]+/g, '_');
  const note = () => (cur.grid ? T('로봇 지도(PGM)로 만든 도면') : cur.id ? T`3D 지도(${cur.algo})에서 바닥 위 ${opts.lo.toFixed(1)}–${opts.hi.toFixed(1)} m를 잘라 만든 도면. Go2-3D Mapping, CC BY-NC 4.0` : T`3D 지도에서 바닥 위 ${opts.lo.toFixed(1)}–${opts.hi.toFixed(1)} m를 잘라 만든 도면`) + (E.count ? `. ${T('사람이 직접 고침')}` : '');
  $('.exports').addEventListener('click', async e => { const x = e.target.closest('button')?.dataset.x; if (!x) return; if (!res) return toast(T('도면을 아직 만드는 중입니다')); if (E.pre) return toast(T('미리 보는 중입니다. 먼저 적용하거나 취소하세요.')); const now = E.on ? await withEdits() : res, ed = E.count > 0, pgm = cur.grid ? n => patchPGM(cur.px, cur.yaml, cur.grid, E.g, n) : ed ? n => pl.ask({ type: 'pgm', name: n, grid: E.g, meta: meta() }) : null; await exportPlan(x, { name: name().replace(/_edited$/, '') + (ed || /_edited$/.test(name()) ? '_edited' : ''), title: $('#mapTitle').textContent, note: note(), shapes: now.shapes, paper: pv.paper, grid: pv.grid, planner: pl, pgm }); });

  // ---- 내 파일 ----
  async function own(file) {
    if (!file) return; const { parse } = await import('./parse.js'); $('#load').hidden = false; toast(T`${file.name} 읽는 중`);
    try { const p = await parse(file, f => wait(Math.min(0.9, f * 0.9) + 0.02)); if (p.length < 3000) throw Error(T('점이 너무 적습니다. 1,000점 이상인 지도를 열어 주세요.')); const total = p.length / 3, r = await pl.ask({ type: 'points', p }, [p.buffer]), c = r.meta; wait(1); if (E.on) await edit(false); cur = null;
      const m = { title: file.name.replace(/\.\w+$/, ''), sub: T`내 파일, ${num(total)}점`, local: r, size: [c.w * c.res, c.h * c.res], walls: '', room: '', pts: { x0: c.u0, y0: c.v0, z0: c.floor - 3, W: c.w * c.res, H: c.h * c.res, D: 10 }, col: c, box: { x0: 0, y0: 0, x1: c.w, y1: c.h } };
      history.replaceState(null, '', '#map'); open(m); setSeg('2d'); setMode('2d'); } catch (e) { wait(1); toast(e.message); }
  }
  /** 로봇이 쓰던 지도(PGM, PNG와 YAML, 또는 둘을 묶은 ZIP)를 그대로 열어 고친다 */
  async function robotMap(files) {
    try {
      let F = await Promise.all(files.map(async f => [f.name, new Uint8Array(await f.arrayBuffer())])); for (const [n, b] of [...F]) if (/\.zip$/i.test(n)) F = F.concat(await unzip(b)); const im = F.find(f => /\.pgm$/i.test(f[0])) || F.find(f => /\.png$/i.test(f[0])), ym = F.find(f => /\.ya?ml$/i.test(f[0])); if (!im) throw Error('PGM 파일을 함께 골라 주세요');
      const px = /png$/i.test(im[0]) ? await readPNG(im[1]) : readPGM(im[1]), y = readYAML(ym ? new TextDecoder().decode(ym[1]) : ''); if (px.w * px.h > 25e6) throw Error('지도가 너무 큽니다. 2,500만 칸까지 열 수 있습니다.');
      const t = im[0].replace(/^.*\//, '').replace(/\.\w+$/, ''), col = { w: px.w, h: px.h, res: y.res, u0: y.origin[0], v0: y.origin[1], angle: 0 }, m = { title: t, sub: T('로봇 지도 파일'), grid: fromPixels(px, y), px, yaml: y, col, size: [px.w * y.res, px.h * y.res], mark: mark(px.px, `${px.w}x${px.h}`) };
      if (E.on) await edit(false); if (mode !== '2d') { mode = '2d'; setSeg('2d'); clear3(); if (st) { st.ctl.enabled = false; st.morph = 1; st.abort?.abort(); } p3.hidden = true; p2.hidden = false; $('#panel3').hidden = true; $('#panel2').hidden = false; stage.classList.remove('both'); stage.classList.add('paper'); } wait(1); cur = null; history.replaceState(null, '', '#map'); pv.s = 0; await open(m); pv.s = 0; pv.redraw(); paper0 ??= pv.paper; $('#paperSeg [data-v=pgm]').click(); await edit(true); toast(ym ? T`${im[0]} 파일을 열었습니다` : T('YAML이 없어서 한 칸을 5 cm, 원점을 0으로 보았습니다'));
    } catch (e) { toast(T(e.message)); }
  }
  const take1 = F => { F = [...F]; if (!F.length) return; F.some(f => /\.(pgm|png|ya?ml|zip)$/i.test(f.name)) ? robotMap(F) : own(F[0]); };
  for (const i of ['#ownFile', '#pgmFile']) $(i).addEventListener('change', e => { take1(e.target.files); e.target.value = ''; });
  let drag = 0; stage.addEventListener('dragenter', e => { e.preventDefault(); drag++; $('#dropHint').hidden = false; }); stage.addEventListener('dragleave', () => { if (--drag <= 0) { drag = 0; $('#dropHint').hidden = true; } }); stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', e => { e.preventDefault(); drag = 0; $('#dropHint').hidden = true; take1(e.dataTransfer.files); });

  if (!hasGL) { p3.hidden = true; p2.hidden = false; $('#panel3').hidden = true; $('#panel2').hidden = false; setSeg('2d'); stage.classList.add('paper'); }
  return { show(arg) {
    const id = M.find(x => arg.startsWith(x.id))?.id, rest = id ? arg.slice(id.length + 1) : arg, fix = rest === 'edit' || arg === 'edit', two = fix || rest === '2d' || arg === '2d', m = M.find(x => x.id === id) || (cur ? null : M.find(x => x.id === 'info-4f-liosam')); if (m) open(m); else if (cur) document.title = `${cur.title || mapName(cur)} | Go2-3D Mapping`;
    if (two && mode !== '2d') { setSeg('2d'); setMode('2d'); } if (fix) { const my = turn; (async () => { for (let i = 0; i < 100 && my === turn && (!res || p2.hidden); i++) await new Promise(r => setTimeout(r, 100)); if (my === turn && res) edit(true); })(); } if (st) { st.resize(); if (rest === 'hd' && FORMAT !== 'json') setTimeout(() => $('#lodSeg [data-v=high]').click(), 60); const v = /^v([0-9a-z]{24})$/.exec(rest); if (v) { if (mode !== '3d') { setSeg('3d'); setMode('3d'); } const n = v[1].match(/.{4}/g).map(dec); setTimeout(() => { st.ctl.target.set(n[3], n[4], n[5]); st.cam.position.set(n[0], n[1], n[2]); st.placed = true; st.ctl.enabled = true; st.ctl.update(); st.dirty = true; }, calm ? 60 : 120); } }
  }, hide() { document.body.classList.remove('full'); } };
}

/** 도면을 파일로. 다운로드 화면에서도 함께 쓴다 */
export async function exportPlan(x, { name, title, note, shapes, paper = 'white', grid = true, planner, pgm }) {
  if (x === 'svg' || x === 'png') {
    const s = toSVG(shapes, { title: T`${title} 도면`, note, paper, grid, pxPerM: x === 'png' ? clamp(4000 / Math.max(shapes.W + 6, 34), 12, 60) : 20 }); if (x === 'svg') return save(`${name}_plan.svg`, s, 'image/svg+xml');
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await im.decode(); const c = el('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return save(`${name}_plan.png`, await new Promise(r => c.toBlob(r, 'image/png')), 'image/png');
  }
  if (x === 'dxf') return save(`${name}_plan.dxf`, toDXF(shapes), 'image/vnd.dxf');
  if (x === 'nav') { const n = name.replace(/[^\w.-]/g, '_'), r = await (pgm ? pgm(n) : planner.ask({ type: 'pgm', name: n })); return save(`${n}_nav2.zip`, zip([[`${n}.pgm`, r.pgm], [`${n}.yaml`, r.yaml]]), 'application/zip'); }
}
/** PNG 지도를 흑백 값으로 읽는다 */
async function readPNG(b) { const im = await createImageBitmap(new Blob([b], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = el('canvas', { width: im.width, height: im.height }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data, px = new Uint8Array(im.width * im.height); for (let i = 0; i < px.length; i++) px[i] = d[4 * i + 3] < 128 ? 205 : Math.round((d[4 * i] + d[4 * i + 1] + d[4 * i + 2]) / 3); return { w: im.width, h: im.height, px }; }
