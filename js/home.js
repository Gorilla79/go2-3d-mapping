// 첫 화면: 실제 4층 주행을 따라 걷기 → 재기 → 맞추기 → 쌓기 → 도면으로 이어지는 장면과, 각 화면으로 가는 입구
import { $, $$, el, T, lang, maps, json, calm, clamp, mix, ease, fitCanvas, planPic, polys, bytes, bin, content, floorName, bldName, num, METHOD } from './util.js';
import { hasGL } from './view3.js';

const ACTS = [
  ['걷기', '로봇이 걷습니다', 'Go2가 4층 복도를 걷습니다. 화면의 길은 실제 주행에서 LIO-SAM이 추정한 궤적입니다.', [['기록된 자세', '4,012개'], ['걸은 시간', '401초']], '실제보다 빠르게 재생합니다. 추정한 궤적이며 참값은 아닙니다.'],
  ['재기', '레이저가 벽을 잽니다', '등 위의 센서가 돌면서 레이저 16줄을 쏘고, 빛이 닿은 곳마다 점이 찍힙니다.', [['레이저', '16줄'], ['세로로 보는 범위', '위아래 15°']], '실제 4층의 벽에 쏜 가상 빔입니다. 기록된 스캔을 재생한 것은 아닙니다.'],
  ['맞추기', '위치를 바로잡습니다', '자기 위치를 조금만 잘못 알아도 점이 벽에서 벗어납니다. 벽에 겹치도록 돌리고 옮기면, 그만큼이 곧 위치의 오차입니다.', [['벽까지 간격', '<b id="actGap">0</b> cm']], '어긋난 정도는 설명용으로 정한 값입니다.'],
  ['쌓기', '점이 쌓여 건물이 됩니다', '바로잡은 점을 걸은 길을 따라 계속 쌓으면 층 전체의 모양이 드러납니다.', [['2 cm 지도의 점', '13,444,745'], ['걸은 거리', '268.4 m']], '드러나는 순서는 걸은 길에서 벽이 보이는 때를 계산한 것이고, 원래 스캔 순서와 다를 수 있습니다.'],
  ['도면', '위에서 보면 도면입니다', '벽 높이만 남기고 내려다보면 바로 쓸 수 있는 2D 도면이 됩니다. 모든 층을 이 자리에서 바꾸고, 고치고, 저장할 수 있습니다.', null, '']];

export async function init() {
  const M = await maps(), m4 = M.find(m => m.id === 'info-4f-liosam'), top = $('#top'), story = $('#story'); acts(); tower(M); wipe(); take(M); two(M); course(); robotPart();
  const S = hasGL ? await scene(m4).catch(e => { console.error(e); return flat(m4); }) : flat(m4); let on = true;
  const first = $('.act.first'), texts = $$('.act-t'), beats = $('#beats'), fade = () => { const u = scrollY / innerHeight, f0 = clamp(1 - (u - 0.025) / 0.135, 0, 1); first.style.transform = u < 0.5 && !calm ? `translateY(${(scrollY * 0.6).toFixed(1)}px)` : ''; first.style.opacity = f0.toFixed(3); first.style.visibility = f0 < 0.02 ? 'hidden' : ''; // 글이 머리말이나 단계 표시와 겹치기 전에 옅어진다
    const V = innerHeight, sb = story.getBoundingClientRect().bottom, bo = clamp(1 + (sb - V) / 110, 0, 1), bt = beats.hidden ? V - 20 : beats.getBoundingClientRect().top; beats.style.opacity = bo; beats.style.visibility = bo < 0.02 ? 'hidden' : ''; const z = texts.at(-1), mb = Math.max(0, V - z.offsetHeight - (parseFloat(getComputedStyle(z).top) || 0) - (parseFloat(getComputedStyle(z.parentNode).paddingBottom) || 0)); if (Math.abs(mb - (z.mb ?? -9)) > 1) { z.mb = mb; z.style.marginBottom = `${mb}px`; } if (sb < -50) return; // 마지막 글은 장면과 함께 떠난다
    for (const a of texts) { const r = a.getBoundingClientRect(); if (r.bottom < -80 || r.top > V + 80) continue; const o = clamp((r.top - 26) / 48, 0, 1) * (sb < V + 1 ? 1 : clamp((bt - 4 - r.bottom) / 80, 0, 1)); a.style.opacity = o.toFixed(3); a.style.visibility = o < 0.02 ? 'hidden' : ''; } };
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
  const P = m.path, n = P.length / 2, L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(P[2 * i] - P[2 * i - 2], P[2 * i + 1] - P[2 * i - 1])); const total = L[n - 1]; const at = s => { const d = clamp(s, 0, 1) * total; let a = 0, b = n - 1; while (b - a > 1) { const c = (a + b) >> 1; L[c] <= d ? a = c : b = c; } const t = (d - L[a]) / Math.max(1e-6, L[b] - L[a]); return [mix(P[2 * a], P[2 * b], t), mix(P[2 * a + 1], P[2 * b + 1], t)]; }, frac = s => { const d = clamp(s, 0, 1) * total; let a = 0, b = n - 1; while (b - a > 1) { const c = (a + b) >> 1; L[c] <= d ? a = c : b = c; } return (a + (d - L[a]) / Math.max(1e-6, L[b] - L[a])) / (n - 1); }, pose = s => { const a = at(s - 0.0022), b = at(s + 0.0022), c = at(s); return [c[0], c[1], Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  st.setMap(m); st.u.uLit.value = 1; st.u.uNow.value = 0; st.grow(0); st.melt(0);
  // 로봇은 4층의 가장 긴 직선 복도(약 74 m)를 앞으로만 걷는다
  const S1 = 0.538, S2 = 0.819, soft = (s, r = 0.008) => { let x = 0, y = 0; for (let i = -3; i <= 3; i++) { const q = at(s + r * i / 3); x += q[0] / 7; y += q[1] / 7; } return [x, y]; }, lane = s => { const p = soft(s), a = soft(s - 0.009), b = soft(s + 0.009); return [p[0], p[1], Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  const sun = new THREE.DirectionalLight(lin('#ffe9cc'), 2.3); st.gl.shadowMap.enabled = true; st.gl.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5; st.scene.add(sun, sun.target, new THREE.HemisphereLight(lin('#dcecf0'), lin('#17333c'), 0.42)); st.scene.environmentIntensity = 0.75;
  // 그림자 지도는 로봇을 따라가되 한 칸 단위로만 움직여 그림자가 떨리지 않는다
  const so = new THREE.Vector3(5, -4, 11), sz = so.clone().normalize(), sxv = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sz).normalize(), syv = new THREE.Vector3().crossVectors(sz, sxv), sv = new THREE.Vector3(), light = (x, y) => { const g = 18 / 2048, u = Math.round((x * sxv.x + y * sxv.y) / g) * g, v = Math.round((x * syv.x + y * syv.y) / g) * g, w = x * sz.x + y * sz.y; sv.set(0, 0, 0).addScaledVector(sxv, u).addScaledVector(syv, v).addScaledVector(sz, w); sun.target.position.copy(sv); sun.position.copy(sv).add(so); };
  // 천장등: 복도는 가운데 줄로, 넓은 홀은 바둑판으로
  const lamps = [], rooms = polys(m.room), inside = (x, y) => { let c = false; for (const l of rooms) for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [d, e] = l[j], B = m.size[1] - b, E = m.size[1] - e; if (B > y !== E > y && x < (d - a) * (y - B) / (E - B) + a) c = !c; } return c; }, free = (x, y, r) => lamps.every(l => Math.hypot(l[0] - x, l[1] - y) > r);
  for (let d = 0; d < total; d += 1.4) { const [x, y, a] = lane(d / total), l = W.ray(x, y, a + Math.PI / 2, 6), r = W.ray(x, y, a - Math.PI / 2, 6); if (l + r > 4.4) continue; const o = (l - r) / 2, cx = x - Math.sin(a) * o, cy = y + Math.cos(a) * o; if (free(cx, cy, 2.75)) lamps.push([cx, cy, a]); } for (let x = 2; x < m.size[0]; x += 2.9) for (let y = 1.2; y < m.size[1]; y += 2.9) if (inside(x, y) && free(x, y, 2.6) && [0, 1, 2, 3].every(i => W.ray(x, y, i * Math.PI / 2, 3) > 1.3)) lamps.push([x, y, 0]);
  const hall = building(polys(m.walls), rooms, m.size, { lamps }), hm = hall.userData; hall.visible = false; st.scene.add(hall);
  const D = await dog(); st.scene.add(D.g); const lamp = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: lin('#ff4f8b').multiplyScalar(3), transparent: true })); st.scene.add(lamp);
  const AZ = 240, NR = 16, hits = new Dots(st, AZ * NR, 0.032), ray = new Float32Array(120 * 6), rc = new Float32Array(120 * 6), rg = new THREE.BufferGeometry(), pk = lin('#ff4f8b'); for (let i = 0; i < 120; i++) rc.set([pk.r * 0.9, pk.g * 0.9, pk.b * 0.9, pk.r * 0.12, pk.g * 0.12, pk.b * 0.12], i * 6); rg.setAttribute('position', new THREE.BufferAttribute(ray, 3)); rg.setAttribute('color', new THREE.BufferAttribute(rc, 3)); const rays = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); rays.frustumCulled = false; st.scene.add(rays);
  const tmp = new THREE.Color(), dusk = lin('#17404d'), white = lin('#ffffff'), C = lin('#ff6fa0').multiplyScalar(1.5); let R = null, rAt = -1;
  const scan = s => { if (Math.abs(s - rAt) < 1e-5) return; rAt = s; const [x, y, a] = pose(s), lx = x + Math.cos(a) * 0.145, ly = y + Math.sin(a) * 0.145, z = 0.437, H = []; for (let i = 0; i < AZ; i++) { const t = a + i / AZ * 2 * Math.PI, d = W.ray(lx, ly, t, 15) - 0.09; for (let k = 0; k < NR; k++) { const e = (-15 + 2 * k) * Math.PI / 180, te = Math.tan(e); let q = d, h; if (te < 0 && (q === Infinity || z + q * te < 0)) q = -z / te; if (q > 15 || q === Infinity) continue; h = z + q * te; if (h > 2.6) continue; H.push(Math.cos(t - a) * q, Math.sin(t - a) * q, h); } } R = { H, lx, ly, a, d: i => W.ray(lx, ly, a + i / 120 * 2 * Math.PI, 15) }; R.D = Array.from({ length: 120 }, (_, i) => Math.min(15, R.d(i))); };
  let wrong = -1; const put = (err, alpha, beam) => { hits.m.visible = alpha > 0.01; rays.visible = beam > 0.01; if (!R || !hits.m.visible) return; const a = R.a + err * 0.16, c = Math.cos(a), s = Math.sin(a), x = R.lx + err * 0.75, y = R.ly + err * 0.55, H = R.H; let k = 0; for (let i = 0; i < H.length; i += 3) hits.put(k++, x + c * H[i] - s * H[i + 1], y + s * H[i] + c * H[i + 1], H[i + 2], C, alpha); hits.done(k); if (rays.visible) { for (let i = 0; i < 120; i++) { const t = a + i / 120 * 2 * Math.PI; ray.set([x, y, 0.437, x + Math.cos(t) * R.D[i], y + Math.sin(t) * R.D[i], 0.437], i * 6); } rg.attributes.position.needsUpdate = true; rays.material.opacity = beam; } };

  // 카메라
  const tall = () => box.clientWidth < box.clientHeight * 0.9; let drift = 0;
  const wide = (e, first, zoom = 1) => { const t = tall(); return st.fit(mix(t ? 0.8 : 1.02, 0.0001, e), mix((t ? -Math.PI / 2 - 0.95 : -Math.PI / 2 - 0.6) + drift * (1 - e), -Math.PI / 2, e), mix(30, 5, e), t ? (first ? [0.02, 0.36, 0.02, 0.26] : [0.02, mix(0.09, 0.4, e), 0.02, mix(0.5, 0.22, e)]) : [mix(0.04, 0.05, e), mix(0.3, 0.36, e), 0.03, mix(0.1, 0.17, e)], zoom); };
  const M4 = new THREE.Matrix4(), V = (x, y, z) => new THREE.Vector3(x, y, z); const close = (eye, look, fov) => { const pos = V(...eye), a = V(...look), k = 1; pos.sub(a).multiplyScalar(k).add(a); M4.lookAt(pos, a, V(0, 0, 1)); return { pos, q: new THREE.Quaternion().setFromRotationMatrix(M4), fov, at: a, D: pos.distanceTo(a) }; };
  const blend = (A, B, e) => ({ pos: A.pos.clone().lerp(B.pos, e), q: A.q.clone().slerp(B.q, e), fov: mix(A.fov, B.fov, e), D: mix(A.D, B.D, e) });
  const pull = (A, B, e) => { const q = A.q.clone().slerp(B.q, e), D = A.D * (B.D / A.D) ** e, k = (D - A.D) / (B.D - A.D), at = A.at.clone().lerp(B.at, k); return { q, D, fov: mix(A.fov, B.fov, e), pos: new THREE.Vector3(0, 0, 1).applyQuaternion(q).multiplyScalar(D).add(at) }; };
  const side = (s, back, left, up, ahead, lz, fov, sx = 0) => { const [x, y, a] = lane(s), c = Math.cos(a), q = Math.sin(a), off = tall() ? 0 : sx; let ex = -c * back - q * left, ey = -q * back + c * left; if (up < 2.3) { const d = Math.hypot(ex, ey), h = W.ray(x, y, Math.atan2(ey, ex), d + 0.4) - 0.4; if (h < d) { ex *= h / d; ey *= h / d; } } return close([x + ex, y + ey, up], [x + c * ahead + q * off, y + q * ahead - c * off, lz], fov); };
  const sm = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1)), FB = new THREE.Vector3(10 / 255, 31 / 255, 39 / 255); let p = 0, auto = 0, loaded = false, paper = false;
  const api = { paper: () => paper, scroll(f) { p = f * 5.35; st.dirty = true; } };
  // 4층 지도 → 복도: 지도가 제자리에서 어둠에 녹아 사라진 뒤(CUT) 복도가 떠오른다. 로봇은 시간에 따라 앞으로만 걷고, 스크롤은 시점만 바꾼다
  const CUT = 0.42, SPEED = 0.36, LEN = (S2 - S1) * total; let gone = 0, turn = 0;
  const step = (t, dt) => {
    if (!loaded) return; if (auto < 1) auto = Math.min(1, auto + dt / 7.5); const q = p, map = q < CUT, near = map ? 0 : 1 - sm(3.5, 4.15, q), melt = clamp((q - 4.55) / 0.6, 0, 1), run = sm(4.05, 4.62, q);
    if (map && q < CUT && !calm) { drift = Math.sin(t / 9000) * 0.05; st.dirty = true; } if (!map && q < 4.05 && !calm) { gone += dt * SPEED; st.dirty = true; if (gone > LEN) { turn = Math.min(1, turn + dt / 0.9); if (turn === 1) gone = 0; } else if (turn > 0 && gone < LEN / 2) turn = Math.max(0, turn - dt / 0.9); }
    const s = map ? ease(auto) : mix(Math.min(S2, S1 + gone / total), 1, run), now = map ? ease(auto) : s, [x, y, a] = pose(s), e5 = ease(melt); st.morph = melt; st.melt(e5); st.u.uNow.value = q > 4.6 ? 1.1 : now; st.u.uLit.value = 1 - sm(4.5, 4.62, q); st.grow(frac(now));
    st.p.fade.value = (map ? 1 - clamp((q - 0.07) / (CUT - 0.08), 0, 1) ** 1.3 : clamp((q - CUT) / 0.42, 0, 1) ** 0.9) * (1 - ease(turn)); st.p.fb.value.copy(FB);
    D.g.position.set(x, y, 0); D.g.rotation.z = a; D.walk(s * total, 1); D.g.visible = near > 0.25; light(x, y); lamp.position.set(x, y, 0.5); const ls = mix(0.55, 0.12, near) * (1 - e5 * 0.35); lamp.scale.setScalar(ls); lamp.visible = near < 0.5; st.u.uBot.value.set(x, y); st.u.uGlow.value = (1 - e5) * (1 - near) * (auto >= 1 && map ? 0.2 : 0.55);
    const beam = sm(1.35, 1.75, q) * (1 - sm(3.3, 3.6, q)), err = sm(2.35, 2.6, q) * (1 - sm(2.8, 3.25, q)); if (beam > 0) { scan(s); put(err, beam, beam * mix(0.5, 0.16, sm(2.3, 2.7, q))); if (Math.abs(err - wrong) > 0.004) { wrong = err; const g = $('#actGap'); if (g) g.textContent = Math.round(err * 71); } } else { hits.m.visible = rays.visible = false; }
    // 사실적인 복도 → 점 지도: 센서에서 원이 번져 나가며 벽과 바닥을 레이저 점으로 바꾼다
    const w = map ? 1 : clamp((q - 2.02) / 0.62, 0, 1), rad = 0.4 + 46 * w ** 2.6, real = map ? 0 : 1 - ease(w), wiping = w > 0 && w < 1; hall.visible = w < 1; for (const k of [hm.wall, hm.floor]) k.userData.wipe.value.set(x, y, wiping ? rad : -9); hm.lamp.transparent = true; hm.lamp.opacity = 1 - clamp(w * 3, 0, 1); st.points.visible = w > 0; st.u.uRad.value = wiping ? rad : 1e3;
    st.u.uSize.value = mix(0.085, 0.03, near); st.p.tone.value = real; st.edl = mix(1, 0.55, near) * (1 - real); st.glow = mix(0.22, 0.5, near); st.bg = tmp.copy(NIGHT).lerp(dusk, real).lerp(white, THREE.MathUtils.smoothstep(e5, 0.34, 0.64)); if (st.ribbon) { st.ribbon.visible = w > 0.5; st.ribbon.material.opacity = mix(1, 0.15, near) * clamp(w * 2 - 1, 0, 1); }
    // 시점 이어 붙이기
    let v; const tl = tall(), dolly = 1 - sm(CUT, 1.15, q), W0 = map || q > 3.5 ? wide(q > 4.5 ? e5 : 0, map, map ? 1 + 0.1 * sm(0, CUT, q) : 1) : null, c1 = () => tl ? side(s, 2.2 + 0.5 * dolly, -0.75, 1.0, 0.9, -0.28, 52) : side(s, 1.9 + 0.7 * dolly, -1.0, 0.72 + 0.12 * dolly, 1.6, 0.42, 42, -0.62), c2 = () => tl ? side(s, 4.2, -1.6, 5.4, -0.9, 0, 48) : side(s, 3.4, -2.4, 4.3, 1.5, 0.2, 40, -1.0), c3 = () => tl ? side(s, 3.6, -0.6, 11.5, -2.1, 0, 48) : side(s, 2.2, -1.8, 10.5, 0.6, 0, 40, -2.4);
    if (map) v = W0; else if (q < 1.2) v = c1(); else if (q < 1.75) v = blend(c1(), c2(), sm(1.2, 1.75, q)); else if (q < 2.7) v = blend(c2(), c3(), sm(2.05, 2.6, q)); else v = W0 ? pull(c3(), W0, sm(3.5, 4.15, q)) : c3(); st.use(v);
    const pn = e5 > 0.5; if (pn !== paper) { paper = pn; box.classList.toggle('paper', pn); story2.classList.toggle('paper', pn); api.changed?.(); }
    const k = q < 0.5 ? -1 : Math.min(4, Math.floor(q + 0.28) - 1); if (k !== api.k) { api.k = k; $$('#beats button').forEach((b, i) => i === k ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')); }
  }; const story2 = $('#story'); st.tick = step;
  const when = new Uint8Array((await bin('maps/info-4f-liosam.when.bin')).buffer); st.load(m, { max: innerWidth < 900 ? 240000 : 480000, when, on: f => { if (f > 0.3 && !loaded) { loaded = true; box.classList.add('ready'); } } }).then(() => { loaded = true; box.classList.add('ready'); }).catch(() => {}); if (calm) auto = 1; st.grow(0); window.__story = { st, dog: D, hop: v => { gone = v; }, set: v => { api.scroll(v / 5.35); auto = 1; } };
  return api;
}

// 첫 화면의 층 쌓기 그림. 층마다 바닥 모양이 5층과 가장 많이 겹치도록 옆(off)과 앞뒤(dy)로 옮기고,
// 화면에서 층끼리 겹치지 않을 만큼만 위아래 간격을 둔다. 이 그림에서는 층마다 이어진 본체만 그린다(지도 화면에는 모두 있다).
const TOWER = { off: { '1F': 8.6, '2F': 30.0, '3F': 0.0, '4F': 0.4, '5F': 0.4, '6F': 0.4, '7F': 0.4, '8F': 0.2, '9F': 0.4 }, dy: { '1F': -25.75, '2F': -13.55, '3F': -13.75, '4F': -13.75, '5F': -13.75, '6F': -13.75, '7F': -13.75, '8F': -13.75, '9F': -13.75 }, min: Infinity, gap: 3.2, lift: 2.4 }; // min: 본체 말고도 남길 방의 넓이(m²). 벽 없이 바닥만 보이는 조각이 어색해서 본체만 그린다
const polysOf = d => d.split('Z').map(s => s.trim()).filter(Boolean).map(s => s.slice(1).split('L').map(q => q.trim().split(/\s+/).map(Number)));
const ringArea = p => Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0)) / 2;
const boxOf = p => p.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
const inRing = (p, [x, y]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [u, v] = p[j]; if ((b > y) !== (v > y) && x < (u - a) * (y - b) / (v - b) + a) c = !c; } return c; };
const nearRing = (p, [x, y], r) => { for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [u, v] = p[j], dx = u - a, dy = v - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(a + t * dx - x, b + t * dy - y) <= r) return true; } return false; };
const toD = L => L.map(p => 'M' + p.map(([x, y]) => `${+x.toFixed(2)} ${+y.toFixed(2)}`).join('L') + 'Z').join('');
function towerShape(m) {
  // 바닥: 짝수-홀수 채우기라서 몇 겹 안에 들어 있는지로 바깥 테두리와 구멍을 나눈다. 본체와 큰 방만 남긴다.
  const R = polysOf(m.room).map(p => ({ p, a: ringArea(p), b: boxOf(p) }));
  const holds = (o, r) => o !== r && o.a > r.a && r.p[0][0] >= o.b[0] && r.p[0][0] <= o.b[2] && r.p[0][1] >= o.b[1] && r.p[0][1] <= o.b[3] && inRing(o.p, r.p[0]);
  for (const r of R) r.d = R.filter(o => holds(o, r)).length;
  const big = Math.max(...R.map(r => r.a)), keep = R.filter(r => r.d % 2 === 0 && (r.a === big || r.a >= TOWER.min));
  const room = [...keep, ...R.filter(r => r.d % 2 === 1 && keep.some(o => holds(o, r)))];
  // 벽: 남긴 바닥 안이나 그 가장자리 0.6 m 안에 닿는 것만
  const touch = q => keep.some(o => q[0] >= o.b[0] - 0.6 && q[0] <= o.b[2] + 0.6 && q[1] >= o.b[1] - 0.6 && q[1] <= o.b[3] + 0.6 && (inRing(o.p, q) || nearRing(o.p, q, 0.6)));
  const walls = polysOf(m.walls).filter(p => p.filter((_, i) => i % Math.max(1, Math.floor(p.length / 8)) === 0).some(touch));
  return { room: toD(room.map(r => r.p)), walls: toD(walls), pts: [...room.flatMap(r => r.p), ...walls.flat()] };
}
function tower(M) {
  const S = $('#tower'), N = 9, { off, dy, gap, lift } = TOWER, rows = [];
  const pick = ['1F', '2F', '3F', '4F', '5F', '6F', '7F', '8F', '9F'].map(f => M.find(m => m.building === 'info' && m.floor === f && (m.algo === 'LIO-SAM' || !M.some(q => q.building === 'info' && q.floor === f && q.algo === 'LIO-SAM')))).filter(Boolean);
  // 화면 좌표: X = .97x − .5(y+dy) + off + 12, Y = .1x + .46(y+dy) + 쌓은 높이. 1 단위 칸마다 층의 위·아래 끝을 잰다.
  for (const m of pick) {
    const sh = towerShape(m), ox = off[m.floor] + 12, oy = dy[m.floor], top = {}, bot = {};
    for (const [x, y] of sh.pts) { const X = Math.round(.97 * x - .5 * (y + oy) + ox), Y = .1 * x + .46 * (y + oy); top[X] = Math.min(top[X] ?? 1e9, Y - lift); bot[X] = Math.max(bot[X] ?? -1e9, Y + 1.8); }
    const xs = Object.keys(top).map(Number), west = Math.min(...xs), near = xs.filter(X => X <= west + 10);
    rows.push({ m, sh, ox, oy, top, bot, lo: Math.min(...Object.values(top)), hi: Math.max(...Object.values(bot)), lab: near.reduce((a, X) => a + (top[X] + bot[X]) / 2, 0) / near.length });
  }
  // 맨 위층부터 아래로: 위층의 아래 끝과 아래층의 위 끝이 같은 칸에서 gap 이상 떨어지게 둔다
  let y = 0; rows.at(-1).y = 0;
  for (let k = rows.length - 2; k >= 0; k--) {
    const U = rows[k + 1], L = rows[k]; let need = -1e9;
    for (const X in L.top) if (X in U.bot) need = Math.max(need, U.y + U.bot[X] - L.top[X] + gap);
    for (const X in L.top) for (const d of [-2, -1, 1, 2]) if ((+X + d) in U.bot) need = Math.max(need, U.y + U.bot[+X + d] - L.top[X] + gap);
    L.y = Math.max(need, U.y + 8);
  }
  const lo = Math.min(...rows.map(r => r.y + r.lo)), hi = Math.max(...rows.map(r => r.y + r.hi));
  S.setAttribute('viewBox', `-13 ${(lo - 4).toFixed(1)} 132 ${(hi - lo + 8).toFixed(1)}`);
  S.innerHTML = rows.map(({ m, sh, ox, oy, y, lo, hi, lab }) => { const mt = `matrix(.97 .1 -.5 .46 ${ox} ${y.toFixed(2)})`, up = Array.from({ length: N }, (_, i) => `<path class="w${i === N - 1 ? ' t' : ''}" style="--i:${i}" fill-rule="evenodd" transform="translate(0 ${-i * 0.24}) ${mt} translate(0 ${oy})" d="${sh.walls}"/>`).join('');
    return `<a href="#map-${m.id}" tabindex="0" aria-label="${T('정보관')} ${floorName(m)}"><rect class="hit" x="-12" y="${(y + lo - 1).toFixed(1)}" width="130" height="${(hi - lo + 2).toFixed(1)}"/><path class="sh" fill-rule="evenodd" transform="translate(1.2 1.6) ${mt} translate(0 ${oy})" d="${sh.room}"/><path class="fl" fill-rule="evenodd" transform="${mt} translate(0 ${oy})" d="${sh.room}"/>${up}<text x="-12" y="${(y + lab + 2).toFixed(1)}">${floorName(m)}</text></a>`; }).reverse().join('');
  $('#others').innerHTML = M.filter(m => m.building !== 'info').map(m => `<a href="#map-${m.id}"><span>${bldName(m)} ${floorName(m)}</span>${planPic(m)}</a>`).join('') + `<a class="go" href="#map">${T('열일곱 장 모두 보기')}</a>`;
}

async function wipe() {
  const K = await json('maps/ring.json').catch(() => null); if (!K) return; const e = K.at(-1), R = $('#wipeT'), W = $('#wipe'); $('#ringErr').textContent = Math.hypot(e.steps[0] - e.truth[0], e.steps[1] - e.truth[1]).toFixed(1);
  const draw = fitCanvas($('#ring'), (g, w, h, r) => { g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); const s = Math.min(w / 52, h / 34), X = x => (w - 46 * s) / 2 + x * s, Y = y => h - (h - 30 * s) / 2 - y * s, cut = R.value / 1000 * w; W.style.setProperty('--x', `${R.value / 10}%`);
    for (const [key, color, a, b] of [['steps', METHOD.D.color, 0, cut], ['after', '#12343f', cut, w]]) { g.save(); g.beginPath(); g.rect(a, 0, b - a, h); g.clip(); g.fillStyle = color; g.globalAlpha = 0.5; const d = Math.max(1.3, s * 0.12); for (const k of K) { const [x, y, t] = k[key], c = Math.cos(t), n = Math.sin(t); for (let i = 0; i < k.hit.length; i += 2) g.fillRect(X(x + c * k.hit[i] - n * k.hit[i + 1]), Y(y + n * k.hit[i] + c * k.hit[i + 1]), d, d); } g.globalAlpha = 1; g.strokeStyle = '#ff4f8b'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); K.forEach((k, i) => g[i ? 'lineTo' : 'moveTo'](X(k[key][0]), Y(k[key][1]))); g.stroke(); g.fillStyle = '#d81e5f'; for (const k of [K[0], K.at(-1)]) { g.beginPath(); g.arc(X(k[key][0]), Y(k[key][1]), 5, 0, 7); g.fill(); } g.restore(); } }); R.addEventListener('input', draw);
}

function two(M) {
  const row = (name, href, floors, sub, pts) => el('article', {}, el('h3', { text: name }), el('p', { class: 'sub2', text: T(sub) }), el('ul', {}, ...pts.map(t => el('li', { text: T(t) }))), el('p', { class: 'fl-l' }, ...floors.map(m => el('a', { href: `#map-${m.id}`, text: m.building === 'info' ? floorName(m) : `${bldName(m)} ${floorName(m)}` }))), el('a', { class: 'go', href, text: T`${name} 동작 원리` }));
  $('#two').append(el('div', { class: 'side-t' }, el('h2', { text: T('두 가지 방법으로 만들었습니다') }), el('p', { text: T('층마다 어떤 프로그램으로 만든 지도인지 밝혀 둡니다. 2층, 3층, 6층, 8층은 두 방법의 결과를 나란히 비교할 수 있습니다.') })), el('div', { class: 'two-c' },
    row('FAST-LIO', '#method-fastlio', M.filter(m => m.algo === 'FAST-LIO'), '지금 위치를 빠르게 고치는 필터', ['IMU가 움직임을 예측하고, 매 LiDAR 스캔이 이를 바로잡습니다.', '원시 점을 ikd-Tree 지도에 바로 맞춥니다.', '여기서 쓴 구성에는 루프 클로저가 없습니다.', 'XYZ만 있는 정제 지도로 공개합니다.']),
    row('LIO-SAM', '#method-liosam', M.filter(m => m.algo === 'LIO-SAM'), '지나온 길 전체를 다시 푸는 그래프', ['IMU와 LiDAR 측정을 그래프 하나로 묶어 최적화합니다.', '4층 주행에서는 루프 클로저를 켰습니다.', '4층에서 268.4 m를 걷고 돌아왔을 때 시작과 끝의 차이가 0.338 m였습니다.', '13개 층 모두 2 cm에 한 점씩 남긴 지도로 공개합니다.'])));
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
