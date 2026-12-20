// 첫 화면: 도면이 일어서며 3D가 되고, 막대로 다시 눕힐 수 있다
import { $, maps, json, calm, fitCanvas, planPic, bytes, METHOD, ease } from './util.js';
import { Stage, hasGL } from './stage.js';

export async function init() {
  const M = await maps(), m4 = M.find(m => m.id === 'info-4f-liosam'), hero = $('.hero'), top = $('#top'), R = $('#heroT');
  tower(M); rings(); take(M);
  let st = null, seen = true;
  const skin = t => { const p = t > 0.45; hero.classList.toggle('paper', p); top.classList.toggle('onpaper', p); R.value = Math.round(t * 1000); };
  const bar = () => top.classList.toggle('solid', scrollY > hero.offsetHeight - 70); addEventListener('scroll', bar, { passive: true });
  if (hasGL) {
    st = new Stage($('#hero3d')); const frame = () => { const tall = hero.clientWidth < hero.clientHeight * 0.85; st.az = tall ? 0.28 : -Math.PI / 2 - 0.62; st.azTop = tall ? 0 : -Math.PI / 2; st.tilt = tall ? 0.9 : 1.06; st.pad = tall ? [0.04, 0.4, 0.04, 0.2] : [0.02, 0.2, 0.02, 0.16]; st.padTop = tall ? st.pad : [0.05, 0.5, 0.05, 0.19]; st.pose(); }; new ResizeObserver(frame).observe(hero);
    st.u.uSize.value = 0.09; st.setMorph(1); skin(1); frame(); let started = false; st.setMap(m4); st.grow(0);
    const rise = async () => { if (started) return; started = true; let g = 0; const t0 = performance.now(); st.animate(0, 2600, skin); if (calm) st.grow(1); else st.tick = t => { g = (t - t0 - 1200) / 5200; st.grow(ease(Math.max(0, Math.min(1, g)))); if (g >= 1) st.tick = null; }; };
    R.addEventListener('input', () => { started = true; st.tick = null; st.grow(1); st.stop(); st.setMorph(R.value / 1000); skin(R.value / 1000); });
    st.load(m4, { max: innerWidth < 900 ? 200000 : 480000, on: f => { if (f > 0.3) rise(); } }).then(rise).catch(() => { started = true; });
    st.grow(0); frame();
  } else { skin(1); hero.classList.add('flat'); R.closest('.tilt').hidden = true; const { PlanView } = await import('./planview.js'); const pv = new PlanView($('#hero3d')); pv.grid = false; pv.fromMap(m4); }
  return { show() { bar(); top.classList.toggle('onpaper', hero.classList.contains('paper')); }, hide() { top.classList.remove('onpaper', 'solid'); } };
}

function tower(M) {
  const S = $('#tower'), pick = ['1F', '2F', '3F', '4F', '5F', '6F', '8F'].map(f => M.find(m => m.building === 'info' && m.floor === f && (m.algo === 'LIO-SAM' || !M.some(q => q.building === 'info' && q.floor === f && q.algo === 'LIO-SAM'))));
  // 중앙 홀이 세로로 나란히 오도록 옆으로 옮긴 값(m)
  const off = { '1F': [8.5, 0], '2F': [29, 0], '3F': [0, 0], '4F': [0.4, 0], '5F': [0.4, 0], '6F': [1.6, 0], '8F': [1.6, 0] }, base = { '1F': 19, '2F': 22, '3F': 20.2, '4F': 8.6, '5F': 5.2, '6F': 3, '8F': 3.2 }, gap = 18, n = pick.length, drop = k => (k < 2 ? 9 : 0);
  S.setAttribute('viewBox', `-13 -8 132 ${n * gap + 30}`);
  S.innerHTML = pick.map((m, k) => { const y = (n - 1 - k) * gap + 12 + drop(k), [W, H] = m.size, ox = off[m.floor][0], oy = base[m.floor] - H, mt = `matrix(.97 .1 -.5 .46 ${ox + 12} ${y})`, up = [0, 1, 2, 3, 4, 5].map(i => `<path class="w${i === 5 ? 1 : 0}" fill-rule="evenodd" transform="translate(0 ${-i * 0.32}) ${mt} translate(0 ${oy})" d="${m.walls}"/>`).join('');
    return `<a href="#map-${m.id}" tabindex="0" aria-label="정보관 ${m.floor.replace('F', '층')} 지도 열기"><rect class="hit" x="-12" y="${y - 10}" width="130" height="${gap}"/><path class="fl" fill-rule="evenodd" transform="${mt} translate(0 ${oy})" d="${m.room}"/>${up}<text x="-12" y="${y + 3}">${m.floor.replace('F', '층')}</text></a>`; }).reverse().join('');
  $('#others').innerHTML = M.filter(m => m.building !== 'info').map(m => `<a href="#map-${m.id}"><span>${m.buildingName} 1층</span>${planPic(m)}</a>`).join('');
}

async function rings() {
  const K = await json('maps/ring.json').catch(() => null); if (!K) return; const e = K.at(-1); $('#ringErr').textContent = Math.hypot(e.steps[0] - e.truth[0], e.steps[1] - e.truth[1]).toFixed(1);
  const plot = (id, key, color) => fitCanvas($(id), (g, w, h, r) => { g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); const s = Math.min(w / 50, h / 37), X = x => (w - 46 * s) / 2 + x * s, Y = y => h - (h - 30 * s) / 2 - y * s - s; g.fillStyle = color; g.globalAlpha = 0.5; const d = Math.max(1.4, s * 0.12); for (const k of K) { const [a, b, t] = k[key], c = Math.cos(t), n = Math.sin(t); for (let i = 0; i < k.hit.length; i += 2) g.fillRect(X(a + c * k.hit[i] - n * k.hit[i + 1]), Y(b + n * k.hit[i] + c * k.hit[i + 1]), d, d); } g.globalAlpha = 1; g.strokeStyle = '#ff4f8b'; g.lineWidth = 2; g.beginPath(); K.forEach((k, i) => g[i ? 'lineTo' : 'moveTo'](X(k[key][0]), Y(k[key][1]))); g.stroke(); g.fillStyle = '#dd1f66'; for (const k of [K[0], K.at(-1)]) { g.beginPath(); g.arc(X(k[key][0]), Y(k[key][1]), 5, 0, 7); g.fill(); } });
  plot('#ringA', 'steps', METHOD.D.color); plot('#ringB', 'after', METHOD.G.color);
}

async function take(M) {
  const F = await json('maps/files.json').catch(() => []), f = id => F.find(x => x.id === id), m8 = M.find(m => m.id === 'info-8f-fastlio'), m4 = M.find(m => m.id === 'info-4f-liosam'); if (!f(m8.id)) return;
  $('#takeList').innerHTML = [[m4, '정보관 4층 2D 도면', '발표 자료, 안내도, 로봇 주행', 'PNG'], [m8, '정보관 8층 3D 점 지도', 'Open3D, CloudCompare', bytes(f(m8.id).npy.bytes)], [m4, '정보관 4층 걸은 길', '시각과 위치 4,013개', bytes(f(m4.id).npz.bytes)]].map(([m, a, b, c]) => `<li>${planPic(m)}<div><b>${a}</b><span>${b}</span></div><em>${c}</em></li>`).join('');
}
