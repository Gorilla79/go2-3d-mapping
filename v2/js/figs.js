// 글 속의 설명 그림. 강의 장면과 같은 3D 장면을 미리 찍어 둔 이미지에, 화면 언어에 맞는 이름표를 얹는다
import { $, el, T } from './util.js';

const L = { // [이름표, x%, y%, 분홍이면 p]
  'mount-side': [['base_link', 36, 53], ['XT16', 54.5, 15.5], ['0.145 m', 49.5, 76], ['0.11 m', 80, 43.5], ['수직 시야 ±15°', 85, 11, 'p'], ['z', 41.5, 30]], 'mount-top': [['base_link', 40, 57], ['0.145 m', 53, 91], ['yaw 90°', 71, 41, 'p'], ['XT16의 x축', 66, 28], ['y', 45, 31]],
  robot: [['Hesai XT16', 54, 27], ['Dock', 33, 36], ['Unitree Go2', 62, 62]],
  plane: [['p', 34, 36, 'p'], ['법선 n', 25, 48], ['맞춘 평면', 38, 27]], curve: [['모서리', 34, 13], ['문틀', 55, 7]], graph: [['IMU 사전적분', 42.6, 41], ['LiDAR 오도메트리', 62, 66], ['루프 클로저', 53, 25, 'p']],
};
/** 이미지 한 장(이름표 포함). 누르면 크게 본다 */
export function shot(name, { labels = false, alt = '', small = false } = {}) { const s = el('span', { class: 'shot' }, el('img', { src: `figures/shots/${name}${small ? '-s' : ''}.webp`, alt, width: small ? 640 : 1280, height: small ? 400 : 800, loading: 'lazy', decoding: 'async' })); if (labels && L[name]) for (const [t, x, y, c] of L[name]) s.append(el('span', { class: c || null, style: `left:${x}%;top:${y}%`, text: T(t) })); return s; }
const one = (n, alt) => { const s = shot(n, { labels: true, alt }); s.classList.add('big'); return s; }, seq = (A, alt, labels = false) => el('ol', { class: 'shots' + (labels ? ' plain' : ''), 'aria-label': alt }, ...A.map(([n, t, d]) => el('li', {}, shot(n, { labels }), el('b', { text: T(t) }), d ? el('p', { text: T(d) }) : null)));
const F = {
  mount: a => seq([['mount-side', '옆에서 본 모습', ''], ['mount-top', '위에서 본 모습', '']], a, true),
  'system-overview': a => seq([['robot', '로봇과 센서', 'XT16 레이저 센서가 /lidar_points로 점을, Go2의 IMU가 /utlidar/imu_corrected로 회전과 가속도를 보냅니다.'], ['L1', '시각이 찍힌 점', '16줄 레이저가 돌며 잰 점마다 측정 시각이 있습니다.'], ['L10', 'LiDAR-관성 파이프라인', '층마다 FAST-LIO 또는 LIO-SAM 하나로 자세를 추정합니다.'], ['map4', '자세와 점 지도', '추정한 자세로 점을 월드 좌표계에 쌓습니다.']], a),
  'deskew-comparison': a => seq([['dk0', '보정 전', '처음 잰 점과 나중에 잰 점의 기준이 달라 곧은 벽에서 벗어납니다.'], ['dk1', '보정 후', '모든 점을 스캔 끝 시각으로 옮기면 벽이 다시 곧아집니다.']], a),
  'fastlio-pipeline': a => seq([['L1', 'LiDAR와 IMU', '점마다 시각이 있는 스캔과 초당 수백 번의 IMU 샘플을 받습니다.'], ['L5', '앞으로 전파', 'IMU로 다음 자세와 불확실성을 예측합니다.'], ['dk0', '왜곡 보정', '스캔 구간의 자세로 점을 스캔 끝으로 옮기고 0.3 m로 줄입니다.'], ['L7', '이웃 찾기', 'ikd-Tree 지도에서 가까운 점 5개를 찾아 평면을 맞춥니다.'], ['L9', '반복 갱신', '잔차와 예측을 결합해 최대 3번 고칩니다.'], ['align1', '지도에 삽입', '수렴한 자세로 스캔을 지도에 넣습니다.']], a),
  'fastlio-point-plane': a => one('plane', a),
  'fastlio-state-update': a => seq([['L5', '예측', 'IMU 전파가 출발점과 그 불확실성을 줍니다.'], ['L7', '대응점 찾기', '지금 추정값으로 점을 옮겨 이웃 다섯 개를 찾습니다.'], ['plane', '잔차 계산', '점과 평면 사이의 거리를 잽니다.'], ['L9', '보정하고 반복', '비용이 줄지 않을 때까지, 여기서는 최대 3번 되풀이합니다.']], a),
  'liosam-factor-graph': a => one('graph', a), 'liosam-features': a => one('curve', a),
  'liosam-pipeline': a => seq([['L1', 'LiDAR와 IMU', '스캔과 IMU를 받습니다. GPS는 쓰지 않습니다.'], ['L14', 'IMU 사전적분', '키프레임 사이의 샘플 수백 개를 구속 하나로 요약합니다.'], ['curve', '특징 추출', '곡률로 모서리와 평면 점만 고릅니다.'], ['align1', 'LiDAR 오도메트리', '최근 키프레임 묶음에 스캔을 맞춥니다.'], ['graph', '팩터 그래프', 'iSAM2로 모든 키프레임을 함께 풉니다.'], ['loop1', '루프 클로저와 전역 지도', '돌아온 곳을 묶어 길 전체를 펴고 점을 다시 투영합니다.']], a),
  'lod-concept': a => seq([['lod-low', '낮음', '4층 130,736점. 격자 19.6 cm'], ['lod-mid', '보통', '4층 889,798점. 격자 8.5 cm'], ['lod-high', '높음', '4층 2,877,039점. 격자 4.7 cm']], a),
  'map-accumulation': a => seq([['acc1', '첫 스캔', '추정한 자세로 월드 좌표계에 옮겨 넣습니다.'], ['acc5', '다섯 번째 스캔', '새 스캔을 정렬한 뒤 더합니다.'], ['acc12', '많은 스캔 이후', '지도는 걸은 길을 따라 자랍니다. 자세가 어긋나면 스캔 전체가 어긋납니다.']], a),
};
export function figure(n, alt) { const f = F[n]?.(alt); if (f) zoomable(f); return f; }
function open(node) { const d = $('#zoom'); d.replaceChildren(el('button', { class: 'btn small', text: T('닫기'), onclick: () => d.close() }), el('div', {}, node)); d.showModal(); d.onclick = e => { if (e.target === d) d.close(); }; }
function zoomable(f) { f.querySelectorAll('.shot').forEach(s => { s.style.cursor = 'zoom-in'; s.tabIndex = 0; s.setAttribute('role', 'button'); s.setAttribute('aria-label', T('크게 보기')); const go = () => { const c = s.cloneNode(true); c.removeAttribute('role'); c.removeAttribute('tabindex'); c.style.cursor = ''; open(c); }; s.addEventListener('click', go); s.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }); if (f.matches('.shot')) { const go = () => open(f.cloneNode(true)); f.style.cursor = 'zoom-in'; f.addEventListener('click', go); } }
export function photo(i) { i.addEventListener('click', () => { const c = i.cloneNode(); c.loading = 'eager'; open(c); }); i.tabIndex = 0; i.addEventListener('keydown', e => { if (e.key === 'Enter') i.click(); }); }
