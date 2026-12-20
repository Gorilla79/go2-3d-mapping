// 첫 화면: 실제 4층 주행을 따라 걷기 → 재기 → 맞추기 → 쌓기 → 도면으로 이어지는 장면과, 각 화면으로 가는 입구
import { $, $$, el, T, lang, maps, json, calm, clamp, mix, ease, fitCanvas, planPic, polys, bytes, bin, content, floorName, bldName, num, METHOD } from './util.js';
import { hasGL } from './view3.js';

const ACTS = [
  ['걷기', '로봇이 걷습니다', 'Go2가 4층 복도를 걷습니다. 화면의 길은 실제 주행에서 LIO-SAM이 추정한 궤적입니다.', [['기록된 자세', '4,013개'], ['걸은 시간', '401초']], '실제보다 빠르게 재생합니다. 추정한 궤적이며 참값은 아닙니다.'],
  ['재기', '레이저가 벽을 잽니다', '등 위의 센서가 돌면서 레이저 16줄을 쏘고, 빛이 닿은 곳마다 점이 찍힙니다.', [['레이저', '16줄'], ['세로로 보는 범위', '위아래 15°']], '실제 4층의 벽에 쏜 가상 빔입니다. 기록된 스캔을 재생한 것은 아닙니다.'],
  ['맞추기', '위치를 바로잡습니다', '자기 위치를 조금만 잘못 알아도 점이 벽에서 벗어납니다. 벽에 겹치도록 돌리고 옮기면, 그만큼이 곧 위치의 오차입니다.', [['벽까지 간격', '<b id="actGap">0</b> cm']], '어긋난 정도는 설명용으로 정한 값입니다.'],
  ['쌓기', '점이 쌓여 건물이 됩니다', '바로잡은 점을 걸은 길을 따라 계속 쌓으면 층 전체의 모양이 드러납니다.', [['원본 점', '26,000,000'], ['걸은 거리', '343.3 m']], '드러나는 순서는 걸은 길에서 벽이 보이는 때를 계산한 것이고, 원래 스캔 순서와 다를 수 있습니다.'],
  ['도면', '위에서 보면 도면입니다', '벽 높이만 남기고 내려다보면 바로 쓸 수 있는 2D 도면이 됩니다. 모든 층을 이 자리에서 바꿔 저장할 수 있습니다.', null, '']];

export async function init() {
  const M = await maps(), m4 = M.find(m => m.id === 'info-4f-liosam'), top = $('#top'), story = $('#story'); acts(); tower(M); wipe(); take(M); two(M); course(); robotPart();
  const S = hasGL ? await scene(m4).catch(e => { console.error(e); return flat(m4); }) : flat(m4); let on = true;
  const texts = $$('.act-t'), beats = $('#beats'), fade = () => { // 글이 머리말이나 단계 표시와 겹치기 전에 옅어진다
    const V = innerHeight, sb = story.getBoundingClientRect().bottom, bo = clamp(1 + (sb - V) / 110, 0, 1), bt = beats.hidden ? V - 20 : beats.getBoundingClientRect().top; beats.style.opacity = bo; beats.style.visibility = bo < 0.02 ? 'hidden' : ''; const z = texts.at(-1), mb = Math.max(0, V - z.offsetHeight - (parseFloat(getComputedStyle(z).top) || 0) - (parseFloat(getComputedStyle(z.parentNode).paddingBottom) || 0)); if (Math.abs(mb - (z.mb ?? -9)) > 1) { z.mb = mb; z.style.marginBottom = `${mb}px`; } if (sb < -50) return; // 마지막 글은 장면과 함께 떠난다
    for (const a of texts) { const r = a.getBoundingClientRect(); if (r.bottom < -80 || r.top > V + 80) continue; const o = clamp((r.top - 26) / 48, 0, 1) * (sb < V + 1 ? 1 : clamp((bt + 64 - r.bottom) / 96, 0, 1)); a.style.opacity = o.toFixed(3); a.style.visibility = o < 0.02 ? 'hidden' : ''; } };
  const bar = () => { if (!on) return; const y = scrollY, h = story.offsetHeight - innerHeight; top.classList.toggle('solid', y > h + innerHeight - 70); top.classList.toggle('onpaper', !!S.paper?.() && y <= h + innerHeight - 70); S.scroll?.(clamp(y / h, 0, 1)); fade(); }; addEventListener('scroll', bar, { passive: true }); addEventListener('resize', bar); S.changed = bar;
  return { show() { on = true; bar(); }, hide() { on = false; top.classList.remove('onpaper', 'solid'); } };
}

function acts() {
  const A = $('#acts'); ACTS.forEach(([s, h, p, f, n], i) => { const a = el('article', { class: 'act', 'data-i': i + 1 }), d = el('div', { class: 'act-t' }, el('h2', { text: T(h) }), el('p', { text: T(p) })); if (f) { const l = el('dl', { class: 'mini-f' }); f.forEach(([a, b]) => { const dd = el('dd'); dd.innerHTML = T(b); l.append(el('div', {}, el('dt', { text: T(a) }), dd)); }); d.append(l); } else d.append(el('div', { class: 'row' }, el('a', { class: 'btn', href: '#map-info-4f-liosam-2d', text: T('도면 만들기') }), el('a', { class: 'btn line', href: '#map-info-4f-liosam', text: T('3D로 열기') }))); if (n) d.append(el('p', { class: 'fine', text: T(n) })); a.append(d); A.append(a); });
  $('#beats').append(...ACTS.map(([s], i) => el('li', {}, el('button', { text: T(s), onclick: () => { const t = $$('.act')[i + 1]; scrollTo({ top: t.offsetTop + $('#acts').offsetTop + (t.offsetHeight - innerHeight) * 0.5 + innerHeight * 0.12, behavior: calm ? 'auto' : 'smooth' }); } }))));
}
/** 3D를 쓸 수 없을 때: 도면 그림 */
function flat(m) { const c = $('#hero3d'); c.hidden = true; $('#scene').append(el('img', { class: 'flatplan', src: 'figures/4F-liosam-high-height.webp', alt: '' })); $('#beats').hidden = true; return {}; }

async function scene(m) {
  const { Stage, THREE, NIGHT } = await import('./stage.js'), { lin } = await import('./view3.js'), { dog } = await import('./dog.js'), { Dots, building } = await import('./world3.js'), { World } = await import('./simcore.js'), { rasterize } = await import('./plan2world.js');
  const st = new Stage($('#hero3d'), { lit: true, glow: 0.55 }), box = $('#scene'); st.free = true; st.u.uSize.value = 0.085; st.v0 = 0.9; const W = new World(...m.size, 0.08); rasterize(W, polys(m.walls), m.size[1]);
  // 걸은 길: 거리 s(0~1) → 위치와 방향
  const P = m.path, n = P.length / 2, L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(P[2 * i] - P[2 * i - 2], P[2 * i + 1] - P[2 * i - 1])); const total = L[n - 1]; const at = s => { const d = clamp(s, 0, 1) * total; let a = 0, b = n - 1; while (b - a > 1) { const c = (a + b) >> 1; L[c] <= d ? a = c : b = c; } const t = (d - L[a]) / Math.max(1e-6, L[b] - L[a]); return [mix(P[2 * a], P[2 * b], t), mix(P[2 * a + 1], P[2 * b + 1], t)]; }, pose = s => { const a = at(s - 0.0022), b = at(s + 0.0022), c = at(s); return [c[0], c[1], Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  st.setMap(m); st.u.uLit.value = 1; st.u.uNow.value = 0; st.grow(0); st.melt(0);
  const S1 = 0.333, p1 = at(S1 + 0.012), sun = new THREE.DirectionalLight(lin('#ffe9cc'), 2.3); st.gl.shadowMap.enabled = true; st.gl.shadowMap.type = THREE.PCFSoftShadowMap; sun.position.set(p1[0] + 5, p1[1] - 4, 11); sun.target.position.set(p1[0], p1[1], 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5; st.scene.add(sun, sun.target, new THREE.HemisphereLight(lin('#dcecf0'), lin('#17333c'), 0.42)); st.scene.environmentIntensity = 0.75;
  const lamps = []; for (let x = p1[0] - 14; x < p1[0] + 15; x += 2.8) lamps.push([x, 9.85]); const hall = building(polys(m.walls), polys(m.room), m.size, { at: p1, reach: 17, lamps }), hm = hall.userData; st.scene.add(hall); for (const q of [hm.wall, hm.floor, hm.lamp]) q.transparent = true;
  const D = await dog(); st.scene.add(D.g); const lamp = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: lin('#ff4f8b').multiplyScalar(3), transparent: true })); st.scene.add(lamp);
  const AZ = 240, NR = 16, hits = new Dots(st, AZ * NR, 0.032), ray = new Float32Array(120 * 6), rc = new Float32Array(120 * 6), rg = new THREE.BufferGeometry(), pk = lin('#ff4f8b'); for (let i = 0; i < 120; i++) rc.set([pk.r * 0.9, pk.g * 0.9, pk.b * 0.9, pk.r * 0.12, pk.g * 0.12, pk.b * 0.12], i * 6); rg.setAttribute('position', new THREE.BufferAttribute(ray, 3)); rg.setAttribute('color', new THREE.BufferAttribute(rc, 3)); const rays = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); rays.frustumCulled = false; st.scene.add(rays);
  const tmp = new THREE.Color(), dusk = lin('#17404d'), white = lin('#ffffff'), C = lin('#ff6fa0').multiplyScalar(1.5); let R = null, rAt = -1;
  const scan = s => { if (Math.abs(s - rAt) < 1e-5) return; rAt = s; const [x, y, a] = pose(s), lx = x + Math.cos(a) * 0.145, ly = y + Math.sin(a) * 0.145, z = 0.437, H = []; for (let i = 0; i < AZ; i++) { const t = a + i / AZ * 2 * Math.PI, d = W.ray(lx, ly, t, 15); for (let k = 0; k < NR; k++) { const e = (-15 + 2 * k) * Math.PI / 180, te = Math.tan(e); let q = d, h; if (te < 0 && (q === Infinity || z + q * te < 0)) q = -z / te; if (q > 15 || q === Infinity) continue; h = z + q * te; if (h > 2.6) continue; H.push(Math.cos(t - a) * q, Math.sin(t - a) * q, h); } } R = { H, lx, ly, a, d: i => W.ray(lx, ly, a + i / 120 * 2 * Math.PI, 15) }; R.D = Array.from({ length: 120 }, (_, i) => Math.min(15, R.d(i))); };
  let wrong = -1; const put = (err, alpha, beam) => { hits.m.visible = alpha > 0.01; rays.visible = beam > 0.01; if (!R || !hits.m.visible) return; const a = R.a + err * 0.16, c = Math.cos(a), s = Math.sin(a), x = R.lx + err * 0.75, y = R.ly + err * 0.55, H = R.H; let k = 0; for (let i = 0; i < H.length; i += 3) hits.put(k++, x + c * H[i] - s * H[i + 1], y + s * H[i] + c * H[i + 1], H[i + 2], C, alpha); hits.done(k); if (rays.visible) { for (let i = 0; i < 120; i++) { const t = a + i / 120 * 2 * Math.PI; ray.set([x, y, 0.437, x + Math.cos(t) * R.D[i], y + Math.sin(t) * R.D[i], 0.437], i * 6); } rg.attributes.position.needsUpdate = true; rays.material.opacity = beam; } };

  // 카메라
  const tall = () => box.clientWidth < box.clientHeight * 0.9; let drift = 0;
  const wide = (e, first) => { const t = tall(); return st.fit(mix(t ? 0.8 : 1.02, 0.0001, e), mix((t ? -Math.PI / 2 - 0.95 : -Math.PI / 2 - 0.6) + drift * (1 - e), -Math.PI / 2, e), mix(30, 5, e), t ? (first ? [0.02, 0.36, 0.02, 0.26] : [0.02, mix(0.09, 0.4, e), 0.02, mix(0.5, 0.22, e)]) : [mix(0.04, 0.05, e), mix(0.3, 0.36, e), 0.03, mix(0.1, 0.17, e)]); };
  const M4 = new THREE.Matrix4(), V = (x, y, z) => new THREE.Vector3(x, y, z); const close = (eye, look, fov) => { const pos = V(...eye), a = V(...look), k = 1; pos.sub(a).multiplyScalar(k).add(a); M4.lookAt(pos, a, V(0, 0, 1)); return { pos, q: new THREE.Quaternion().setFromRotationMatrix(M4), fov, D: pos.distanceTo(a) }; };
  const blend = (A, B, e) => ({ pos: A.pos.clone().lerp(B.pos, e), q: A.q.clone().slerp(B.q, e), fov: mix(A.fov, B.fov, e), D: mix(A.D, B.D, e) });
  const side = (s, back, left, up, ahead, lz, fov, sx = 0) => { const [x, y, a] = pose(s), c = Math.cos(a), q = Math.sin(a), off = tall() ? 0 : sx; return close([x - c * back - q * left, y - q * back + c * left, up], [x + c * ahead + q * off, y + q * ahead - c * off, lz], fov); };
  const sm = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1)); let p = 0, auto = 0, t0 = 0, loaded = false, walk = 0, paper = false;
  const api = { paper: () => paper, scroll(f) { p = f * 5.35; st.dirty = true; } };
  const step = (t, dt) => {
    if (!loaded) return; if (auto < 1) auto = Math.min(1, auto + dt / 7.5); if (p < 0.7 && !calm) { drift = Math.sin(t / 9000) * 0.05; st.dirty = true; } walk += dt; const q = p, inC = sm(0.35, 0.95, q), out = sm(3.5, 4.0, q), melt = clamp((q - 4.55) / 0.6, 0, 1);
    const run = sm(3.85, 4.6, q), live = calm ? 0 : Math.sin(walk * 0.35) * 0.0035, sr = q < 0.35 ? ease(auto) : mix(S1 + clamp(q - 0.9, 0, 1.9) * 0.011 + (q < 3 ? live : 0), 1, run), now = q < 0.95 ? mix(ease(auto), S1, inC) : sr, s = q < 0.95 ? mix(q < 0.35 ? ease(auto) : ease(auto), S1, inC) : sr;
    if (q > 0.3 && q < 3.6) st.dirty = true; const [x, y, a] = pose(s), e5 = ease(melt); st.morph = melt; st.melt(e5); st.u.uNow.value = q > 4.6 ? 1.1 : now; st.u.uLit.value = 1 - sm(4.5, 4.62, q); st.grow(now + 0.001);
    D.g.position.set(x, y, 0); D.g.rotation.z = a; D.walk(s * total, 1); const near = inC * (1 - out); D.g.visible = near > 0.25; lamp.position.set(x, y, 0.5); const ls = mix(0.55, 0.12, near) * (1 - e5 * 0.35); lamp.scale.setScalar(ls); lamp.visible = near < 0.5; st.u.uBot.value.set(x, y); st.u.uGlow.value = (1 - e5) * (1 - near) * (auto >= 1 && q < 0.35 ? 0.2 : 0.55);
    const beam = sm(1.35, 1.75, q) * (1 - sm(3.3, 3.6, q)), err = sm(2.35, 2.6, q) * (1 - sm(2.8, 3.25, q)); if (beam > 0) { scan(s); put(err, beam, beam * mix(0.5, 0.16, sm(2.3, 2.7, q))); if (Math.abs(err - wrong) > 0.004) { wrong = err; const g = $('#actGap'); if (g) g.textContent = Math.round(err * 71); } } else { hits.m.visible = rays.visible = false; }
    // 사실적인 복도 ↔ 점 지도
    const real = sm(0.55, 0.8, q) * (1 - sm(2.15, 2.5, q)), cloud = 1 - sm(0.6, 0.85, q) * (1 - sm(2.0, 2.35, q)); hall.visible = real > 0.01; hm.wall.opacity = hm.lamp.opacity = real; hm.floor.opacity = real; hm.wall.depthWrite = real > 0.6; st.points.visible = cloud > 0.02; st.u.uSize.value = mix(0.085, 0.03, near) * cloud; st.p.tone.value = Math.max(real, near * 0.0); st.edl = mix(1, 0.55, near); st.glow = mix(0.22, 0.5, near); st.bg = tmp.copy(NIGHT).lerp(dusk, real).lerp(white, THREE.MathUtils.smoothstep(e5, 0.3, 0.9)); if (st.ribbon) st.ribbon.material.opacity = 1 - 0.75 * near;
    // 시점 이어 붙이기
    let v; const tl = tall(), W0 = q < 1 || q > 3.5 ? wide(q > 4.5 ? e5 : 0, q < 1) : null, c1 = () => tl ? side(s, 2.2, -0.75, 1.0, 0.9, -0.28, 52) : side(s, 1.9, -1.0, 0.72, 1.6, 0.42, 42, -0.62), c2 = () => tl ? side(s, 4.2, -1.6, 5.4, -0.9, 0, 48) : side(s, 3.4, -2.4, 4.3, 1.5, 0.2, 40, -1.0), c3 = () => tl ? side(s, 3.6, -0.6, 11.5, -2.1, 0, 48) : side(s, 2.2, -1.8, 10.5, 0.6, 0, 40, -2.4);
    if (q < 0.95) v = blend(W0, c1(), inC); else if (q < 1.75) v = blend(c1(), c2(), sm(1.2, 1.75, q)); else if (q < 2.7) v = blend(c2(), c3(), sm(2.05, 2.6, q)); else v = blend(c3(), W0 || c3(), out); st.use(v);
    const pn = e5 > 0.45; if (pn !== paper) { paper = pn; box.classList.toggle('paper', pn); story2.classList.toggle('paper', pn); api.changed?.(); }
    const k = q < 0.5 ? -1 : Math.min(4, Math.floor(q + 0.28) - 1); if (k !== api.k) { api.k = k; $$('#beats button').forEach((b, i) => i === k ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')); }
  }; const story2 = $('#story'); st.tick = step;
  const when = new Uint8Array((await bin('maps/info-4f-liosam.when.bin')).buffer); st.load(m, { max: innerWidth < 900 ? 240000 : 480000, when, on: f => { if (f > 0.3 && !loaded) { loaded = true; box.classList.add('ready'); } } }).then(() => { loaded = true; box.classList.add('ready'); }).catch(() => {}); if (calm) auto = 1; st.grow(0); window.__story = { st, set: v => { api.scroll(v / 5.35); auto = 1; } };
  return api;
}

function tower(M) {
  const S = $('#tower'), pick = ['1F', '2F', '3F', '4F', '5F', '6F', '8F'].map(f => M.find(m => m.building === 'info' && m.floor === f && (m.algo === 'LIO-SAM' || !M.some(q => q.building === 'info' && q.floor === f && q.algo === 'LIO-SAM'))));
  // 중앙 홀이 세로로 나란히 오도록 옆으로 옮긴 값(m)
  const off = { '1F': [8.5, 0], '2F': [29, 0], '3F': [0, 0], '4F': [0.4, 0], '5F': [0.4, 0], '6F': [1.6, 0], '8F': [1.6, 0] }, base = { '1F': 19, '2F': 22, '3F': 20.2, '4F': 8.6, '5F': 5.2, '6F': 3, '8F': 3.2 }, gap = 18, n = pick.length, drop = k => (k < 2 ? 9 : 0), N = 9;
  S.setAttribute('viewBox', `-13 -8 132 ${n * gap + 30}`);
  S.innerHTML = pick.map((m, k) => { const y = (n - 1 - k) * gap + 12 + drop(k), [W, H] = m.size, ox = off[m.floor][0], oy = base[m.floor] - H, mt = `matrix(.97 .1 -.5 .46 ${ox + 12} ${y})`, up = Array.from({ length: N }, (_, i) => `<path class="w${i === N - 1 ? ' t' : ''}" style="--i:${i}" fill-rule="evenodd" transform="translate(0 ${-i * 0.24}) ${mt} translate(0 ${oy})" d="${m.walls}"/>`).join('');
    return `<a href="#map-${m.id}" tabindex="0" aria-label="${T('정보관')} ${floorName(m)}"><rect class="hit" x="-12" y="${y - 10}" width="130" height="${gap}"/><path class="sh" fill-rule="evenodd" transform="translate(1.2 1.6) ${mt} translate(0 ${oy})" d="${m.room}"/><path class="fl" fill-rule="evenodd" transform="${mt} translate(0 ${oy})" d="${m.room}"/>${up}<text x="-12" y="${y + 3}">${floorName(m)}</text></a>`; }).reverse().join('');
  $('#others').innerHTML = M.filter(m => m.building !== 'info').map(m => `<a href="#map-${m.id}"><span>${bldName(m)} ${floorName(m)}</span>${planPic(m)}</a>`).join('') + `<a class="go" href="#map">${T('열한 장 모두 보기')}</a>`;
}

async function wipe() {
  const K = await json('maps/ring.json').catch(() => null); if (!K) return; const e = K.at(-1), R = $('#wipeT'), W = $('#wipe'); $('#ringErr').textContent = Math.hypot(e.steps[0] - e.truth[0], e.steps[1] - e.truth[1]).toFixed(1);
  const draw = fitCanvas($('#ring'), (g, w, h, r) => { g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); const s = Math.min(w / 52, h / 34), X = x => (w - 46 * s) / 2 + x * s, Y = y => h - (h - 30 * s) / 2 - y * s, cut = R.value / 1000 * w; W.style.setProperty('--x', `${R.value / 10}%`);
    for (const [key, color, a, b] of [['steps', METHOD.D.color, 0, cut], ['after', '#12343f', cut, w]]) { g.save(); g.beginPath(); g.rect(a, 0, b - a, h); g.clip(); g.fillStyle = color; g.globalAlpha = 0.5; const d = Math.max(1.3, s * 0.12); for (const k of K) { const [x, y, t] = k[key], c = Math.cos(t), n = Math.sin(t); for (let i = 0; i < k.hit.length; i += 2) g.fillRect(X(x + c * k.hit[i] - n * k.hit[i + 1]), Y(y + n * k.hit[i] + c * k.hit[i + 1]), d, d); } g.globalAlpha = 1; g.strokeStyle = '#ff4f8b'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); K.forEach((k, i) => g[i ? 'lineTo' : 'moveTo'](X(k[key][0]), Y(k[key][1]))); g.stroke(); g.fillStyle = '#d81e5f'; for (const k of [K[0], K.at(-1)]) { g.beginPath(); g.arc(X(k[key][0]), Y(k[key][1]), 5, 0, 7); g.fill(); } g.restore(); } }); R.addEventListener('input', draw);
}

function two(M) {
  const row = (name, href, floors, sub, pts) => el('article', {}, el('h3', { text: name }), el('p', { class: 'sub2', text: T(sub) }), el('ul', {}, ...pts.map(t => el('li', { text: T(t) }))), el('p', { class: 'fl-l' }, ...floors.map(m => el('a', { href: `#map-${m.id}`, text: m.building === 'info' ? floorName(m) : `${bldName(m)} ${floorName(m)}` }))), el('a', { class: 'go', href, text: T`${name} 동작 원리` }));
  $('#two').append(el('div', { class: 'side-t' }, el('h2', { text: T('두 가지 방법으로 만들었습니다') }), el('p', { text: T('층마다 어떤 프로그램으로 만든 지도인지 밝혀 둡니다. 2층과 3층은 두 방법의 결과를 나란히 비교할 수 있습니다.') })), el('div', { class: 'two-c' },
    row('FAST-LIO', '#method-fastlio', M.filter(m => m.algo === 'FAST-LIO'), '지금 위치를 빠르게 고치는 필터', ['IMU가 움직임을 예측하고, 매 LiDAR 스캔이 이를 바로잡습니다.', '원시 점을 ikd-Tree 지도에 바로 맞춥니다.', '여기서 쓴 구성에는 루프 클로저가 없습니다.', 'XYZ만 있는 정제 지도로 공개합니다.']),
    row('LIO-SAM', '#method-liosam', M.filter(m => m.algo === 'LIO-SAM'), '지나온 길 전체를 다시 푸는 그래프', ['IMU와 LiDAR 측정을 그래프 하나로 묶어 최적화합니다.', '4층 주행에서는 루프 클로저를 켰습니다.', '343.3 m를 걷고 돌아왔을 때 시작과 끝의 차이가 0.317 m였습니다.', '4층 정본 지도는 점 26,000,000개입니다.'])));
}

async function course() {
  const L = await json(content('lessons.json')); const G = [['기초', 0, 5], ['FAST-LIO', 5, 12], ['LIO-SAM과 실습', 12, 19]];
  $('#courseList').append(...G.map(([t, a, b]) => el('div', {}, el('h3', { text: T(t) }), el('ol', { start: a }, ...L.slice(a, b).map((x, i) => el('li', {}, el('a', { href: `#learn-${a + i}` }, el('i', { text: a + i }), el('span', { text: x.t }))))))));
}
async function robotPart() { (await import('./robot.js')).mount($('#robot'), { short: true }); }

async function take(M) {
  const F = await json('maps/files.json').catch(() => []), f = id => F.find(x => x.id === id), m8 = M.find(m => m.id === 'info-8f-fastlio'), m4 = M.find(m => m.id === 'info-4f-liosam'); if (!f(m8.id)) return;
  $('#takeList').innerHTML = [['doc', '문서와 발표에', '벽이 반듯한 2D 도면', 'PNG, SVG'], ['cad', '캐드에', '곧은 벽 선과 실내 윤곽', 'DXF'], ['nav', '로봇 자율주행에', '원래 좌표 그대로인 격자 지도', 'PGM+YAML'], ['ana', '점 지도 분석에', '줄이지 않은 원본 점과 걸은 길', 'NPY, NPZ'], ['keep', '통째로 보관하기', '원본, 웹용 파일, 설명서, 체크섬', 'ZIP']].map(([u, a, b, c]) => `<li><a href="#download-${u}"><b>${T(a)}</b><span>${T(b)}</span><em>${c}</em></a></li>`).join('');
}
