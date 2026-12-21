// 머리말 메뉴에 마우스를 올리면 화면 폭 전체로 그 갈래를 펼친다: 왼쪽은 갈래 소개, 가운데는 갈 곳, 오른쪽은 큰 그림.
// 넓은 화면에서 마우스로만 열린다(휴대폰은 아래 탭 그대로). 키보드는 메뉴에서 ↓로 열고 Esc로 닫는다.
import { $, $$, el } from './util.js';
import { T } from './i18n.js';

const P = 'figures/menu/';
const D = {
  map: { t: '지도', d: '세 건물 13개 층을 로봇이 걸으며 잰 3D 지도 17장입니다.', items: [
    ['#map-info-4f-liosam', '정보관 1~9층', '', 'LIO-SAM 9개 층과 FAST-LIO 비교 지도 4장입니다. 3D로 돌려 보고 로봇이 걸은 길을 겹쳐 봅니다.', 'map-info'],
    ['#map-eng-1f-liosam', '공학관 1·2층', '', '이 데이터셋에서 가장 넓은 층인 1층(132.9 × 38.3 m)과 2층입니다.', 'map-eng'],
    ['#map-ind-1f-liosam', '산학협력관 1·6층', '', '소융대 건물입니다. 1층은 점이 가장 촘촘한 지도(2,430만 점)입니다.', 'map-ind'],
    ['#map-info-4f-liosam-2d', '2D 도면과 고치기', '', '3D 지도를 바닥 도면으로 바꾸고, 지우개와 펜으로 다듬어 PGM·PNG·SVG·DXF로 받습니다.', 'map-2d'],
    ['#learn-lod', '점 밀도 비교', '', '같은 층을 점 수만 바꿔 그리며 벽과 문틀이 드러나는 모습을 봅니다.', 'map-lod']],
    more: [['#map', '지도 17장 모두 보기']] },
  sim: { t: '시뮬레이션', d: '같은 걸음, 같은 레이저로 세 방법이 지도를 그리는 모습을 나란히 봅니다.', items: [
    ['#sim', '자유롭게', '', '실험 없이 로봇을 몰거나 스스로 걷게 두고, 세 방법이 그리는 지도를 비교합니다.', 'sim-free'],
    ['#sim-first', '처음 움직여 보기', '', '모르는 공간으로 들어가며 지도가 자라는 모습을 보세요.', 'sim-first'],
    ['#sim-drift', '회전 센서 치우침', '', '회전 센서를 1분에 60°씩 치우치게 하고, 걸음만 셌을 때의 길을 실제 길과 비교하세요.', 'sim-drift'],
    ['#sim-match', '벽에 맞추기 끄고 켜기', '', '같은 조건에서 벽에 맞추기를 켰을 때와 껐을 때를 비교하세요.', 'sim-match'],
    ['#sim-loop', '루프 클로저', '', '한 바퀴 돌아 출발한 곳으로 왔을 때 지도가 제자리를 찾는 순간을 보세요.', 'sim-loop'],
    ['#sim-people', '사람과 정적 지도', '', '레이저 앞을 지나간 사람이 지도에 어떤 자국을 남기는지 보세요.', 'sim-people']] },
  learn: { t: '배우기', d: '그림을 만지며 배우는 19강입니다. 쉬운 설명과 수식까지 푼 설명을 골라 읽습니다.', items: [
    ['#learn-0', '기초', '1–5강', '문제 정의, 센서, 좌표계, 오차 누적, 움직임 왜곡', 'learn-basic'],
    ['#learn-5', 'FAST-LIO', '6–12강', '정보관 2F, 3F, 6F, 8F의 비교용 지도에 쓴 필터 기반 LiDAR-관성 오도메트리', 'learn-fastlio'],
    ['#learn-12', 'LIO-SAM과 실습', '13–19강', '13개 층 지도에 쓴 팩터 그래프 스무딩과 실제 데이터 실습', 'learn-liosam'],
    ['#learn-quick', '여섯 단계로 훑어보기', '', '강의 전에 지도가 만들어지는 과정을 여섯 장면으로 먼저 봅니다.', 'learn-quick']],
    more: [['#learn', '강의 19개'], ['#learn-glossary', '용어집과 기호']] },
  method: { t: '방법', d: '이 데이터셋을 만든 로봇과 센서, 그리고 두 가지 알고리즘입니다.', items: [
    ['#method', '개요', '', '센서에서 지도까지, 이 데이터셋을 만든 과정 전체를 한 쪽에 정리했습니다.', 'method'],
    ['#method-robot', '로봇과 센서', '', 'Unitree Go2에 Hesai XT16과 IMU를 어디에 어떻게 달았는지 좌표계와 함께 봅니다.', 'method-robot'],
    ['#method-fastlio', 'FAST-LIO', '', '필터로 매 순간 위치를 고치는 방법입니다. 정보관 2·3·6·8층 비교 지도에 썼습니다.', 'method-fastlio'],
    ['#method-liosam', 'LIO-SAM', '', '지나온 길 전체를 그래프로 다시 맞추는 방법입니다. 13개 층 지도에 썼습니다.', 'method-liosam']] },
  download: { t: '자료', d: '지도 17장의 원본과 도면, 그리고 그것을 쓰는 방법입니다.', items: [
    ['#download', '받기', '', '지도 17장의 원본, 걸은 길, 2D 도면 가운데 필요한 것만 골라 받습니다.', 'data-get'],
    ['#data-set', '데이터셋', '', '필드와 좌표계, 층마다 처리한 내용과 남은 한계를 정리했습니다.', 'data-set'],
    ['#data-repro', '재현 자료', '', '결과를 다시 만들 때 필요한 좌표계, 센서 위치, 설정을 모았습니다.', 'data-repro'],
    ['#data-reuse', '활용 방법', '', '다른 도구에서 지도를 불러 쓰는 방법과 주의할 점입니다.', 'data-reuse']],
    more: [['#data-files', '파일 목록'], ['#data-status', '공개 상태'], ['#data-cite', '인용'], ['#data-about', '소개']] },
};
const src = k => `${P}${k}.webp`;

export function initMenu() {
  const top = $('#top'), nav = $('#top nav');
  if (!top || !nav) return;
  const wide = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
  const head = el('div', { class: 'mg-head' }), list = el('ul', { class: 'mg-list' }), more = el('div', { class: 'mg-more' });
  const stage = el('span', { class: 'mg-stage' }), cap = el('span', { class: 'mg-cap' });
  const pv = el('a', { class: 'mg-pv', tabindex: '-1', 'aria-hidden': 'true' }, stage, cap);
  const inner = el('div', { class: 'mg-in' }, head, el('div', { class: 'mg-col' }, list, more), pv);
  const box = el('div', { class: 'mega', id: 'mega', hidden: '' }, inner), scrim = el('div', { class: 'mg-scrim', hidden: '' });
  top.after(box, scrim);
  let cur = null, link = null, tOpen = 0, tShut = 0, shown = '';

  const picture = k => {
    if (shown === k) return; shown = k;
    const img = el('img', { src: src(k), alt: '', decoding: 'async' });
    const done = () => { img.classList.add('on'); setTimeout(() => { for (const x of [...stage.children]) if (x !== img) x.remove(); }, 650); };
    stage.append(img);
    img.complete ? requestAnimationFrame(done) : (img.onload = done, img.onerror = done);
  };
  const show = (it, a) => {
    for (const x of $$('a', list)) x.classList.toggle('on', x === a);
    list.classList.add('hov');
    pv.href = it[0]; picture(it[4]);
    cap.replaceChildren(el('b', { text: T(it[1]) + (it[2] ? ` · ${T(it[2])}` : '') }), el('span', { text: T(it[3]) }));
    cap.classList.remove('in'); void cap.offsetWidth; cap.classList.add('in');
  };
  const build = k => {
    const d = D[k];
    head.replaceChildren(el('p', { class: 'mg-t', text: T(d.t) }), el('p', { class: 'mg-d', text: T(d.d) }));
    list.classList.remove('hov');
    list.replaceChildren(...d.items.map(it => {
      const a = el('a', { href: it[0] }, el('span', { class: 't', text: T(it[1]) }), it[2] ? el('span', { class: 'm', text: T(it[2]) }) : null);
      a.addEventListener('pointerenter', () => show(it, a)); a.addEventListener('focus', () => show(it, a));
      return el('li', {}, a);
    }));
    more.replaceChildren(...(d.more || []).map(([h, t]) => el('a', { href: h, text: T(t) })));
    more.hidden = !d.more;
    show(d.items[0], $('a', list)); list.classList.remove('hov');
    for (const it of d.items) new Image().src = src(it[4]); // 미리 받아 두면 바꿀 때 깜박이지 않는다
  };
  const open = (k, a) => {
    clearTimeout(tShut);
    const fresh = box.hidden;
    if (cur !== k) {
      if (fresh) build(k);
      else { inner.classList.add('swap'); setTimeout(() => { build(k); inner.classList.remove('swap'); }, 140); }
      cur = k;
    }
    for (const x of $$('a', nav)) { const on = x === a; x.classList.toggle('open', on); if (x.hasAttribute('aria-expanded')) x.setAttribute('aria-expanded', String(on)); }
    link = a; top.classList.add('menu');
    if (fresh) { box.hidden = scrim.hidden = false; box.classList.remove('in'); scrim.classList.remove('in'); requestAnimationFrame(() => requestAnimationFrame(() => { box.classList.add('in'); scrim.classList.add('in'); })); }
  };
  const shut = back => {
    clearTimeout(tOpen); clearTimeout(tShut);
    if (box.hidden) return;
    box.classList.remove('in'); scrim.classList.remove('in'); box.hidden = scrim.hidden = true; top.classList.remove('menu');
    for (const x of $$('a', nav)) { x.classList.remove('open'); if (x.hasAttribute('aria-expanded')) x.setAttribute('aria-expanded', 'false'); }
    if (back && link) link.focus();
  };
  const later = () => { clearTimeout(tShut); tShut = setTimeout(() => shut(), 240); };

  for (const a of $$('a', nav)) {
    const k = a.hash.slice(1); if (!D[k]) continue;
    a.setAttribute('aria-controls', 'mega'); a.setAttribute('aria-expanded', 'false');
    a.addEventListener('pointerenter', e => {
      if (!wide.matches || e.pointerType !== 'mouse') return;
      clearTimeout(tOpen); clearTimeout(tShut);
      tOpen = setTimeout(() => open(k, a), box.hidden ? 110 : 0);
    });
    a.addEventListener('pointerleave', () => { clearTimeout(tOpen); later(); });
    a.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' && wide.matches) { e.preventDefault(); open(k, a); setTimeout(() => $('a', list)?.focus(), cur === k ? 0 : 160); }
      else if (e.key === 'Escape') shut();
    });
    a.addEventListener('click', () => shut());
  }
  box.addEventListener('pointerenter', () => clearTimeout(tShut));
  box.addEventListener('pointerleave', later);
  list.addEventListener('pointerleave', () => list.classList.remove('hov'));
  box.addEventListener('click', e => { if (e.target.closest('a')) shut(); });
  scrim.addEventListener('click', () => shut());
  box.addEventListener('keydown', e => {
    const L = [...$$('a', box)].filter(x => x.tabIndex >= 0), i = L.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); shut(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : L.length - 1)) % L.length]?.focus(); }
  });
  box.addEventListener('focusout', e => { if (!box.contains(e.relatedTarget) && e.relatedTarget !== link) shut(); });
  addEventListener('hashchange', () => shut());
  addEventListener('resize', () => { if (!wide.matches) shut(); });
  wide.addEventListener?.('change', () => shut());
}
