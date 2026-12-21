// 어느 화면에서나 쓰는 틀: 바닥글, 방법·자료의 가로 메뉴
import { $, el } from './util.js';
import { T } from './i18n.js';

export const SUB = {
  method: [['method', '개요'], ['method-robot', '로봇과 센서'], ['method-fastlio', 'FAST-LIO'], ['method-liosam', 'LIO-SAM']],
  data: [['download', '받기'], ['data-set', '데이터셋'], ['data-repro', '재현 자료'], ['data-reuse', '활용 방법'], ['data-files', '파일 목록'], ['data-status', '공개 상태'], ['data-cite', '인용'], ['data-about', '소개']],
};
export function subnav(box, kind, at) { box.className = 'sub'; box.replaceChildren(el('div', {}, ...SUB[kind].map(([h, t]) => el('a', { href: '#' + h, 'aria-current': h === at ? 'page' : null, text: T(t) })))); const a = $('[aria-current]', box); if (a) requestAnimationFrame(() => { const d = box.firstChild; d.scrollLeft = a.offsetLeft - d.clientWidth / 2 + a.clientWidth / 2; }); }
export function foot() {
  const col = (t, L) => el('div', {}, el('b', { text: T(t) }), ...L.map(([h, s]) => el('a', { href: h, ...(h.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {}), text: T(s) })));
  $('#foot').append(el('div', { class: 'ft' }, el('div', { class: 'who' }, $('.logo .mk').cloneNode(true), el('b', {}, 'Go2-3D ', el('i', { text: 'Mapping' })), el('p', { text: T('Unitree Go2 로봇에 Hesai XT16 레이저 센서를 싣고 걸어서 만든 실내 지도입니다.') })),
    el('nav', { 'aria-label': T('전체 메뉴') }, col('지도', [['#map', '3D 지도와 2D 도면'], ['#sim', '시뮬레이션'], ['#learn-lod', '점 밀도 비교']]), col('배우기', [['#learn', '강의 19개'], ['#learn-quick', '여섯 단계로 훑어보기'], ['#learn-glossary', '용어집과 기호']]), col('방법', [['#method', '개요'], ['#method-robot', '로봇과 센서'], ['#method-fastlio', 'FAST-LIO'], ['#method-liosam', 'LIO-SAM']]), col('자료', [['#download', '받기'], ['#data-set', '데이터셋'], ['#data-repro', '재현 자료'], ['#data-reuse', '활용 방법']]), col('사이트', [['#data-status', '공개 상태'], ['#data-cite', '인용'], ['#data-about', '소개'], ['https://github.com/Gorilla79/go2-3d-mapping', 'GitHub']]))),
    el('p', { class: 'lic', text: T('사이트 코드 MIT. 지도 데이터 CC BY-NC 4.0. 로봇 이미지는 사진이 아닌 렌더이며, Unitree와 Hesai 표장은 각 소유자의 것입니다.') }));
}
