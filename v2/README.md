# Go2-3D Mapping 새 화면

빌드가 필요 없는 정적 사이트입니다. 이 폴더를 통째로 올리면 그대로 동작합니다.

## 올리는 방법

1. `go2-3d-mapping` 저장소에 이 폴더를 `v2`라는 이름으로 넣고 커밋합니다.
2. 잠시 뒤 `https://gorilla79.github.io/go2-3d-mapping/v2/` 에서 열립니다. 기존 사이트는 그대로 남습니다.

내 컴퓨터에서 볼 때는 폴더 안에서 `python3 -m http.server`를 실행하고 `http://localhost:8000`을 여세요. `index.html`을 더블클릭하면 브라우저 보안 규칙 때문에 지도가 열리지 않습니다.

## 파일

| 위치 | 내용 |
|---|---|
| `index.html`, `css/style.css` | 화면 구성과 디자인. 색은 `style.css` 맨 위에서 바꿉니다 |
| `js/plan.js` | 3D를 2D로 바꾸는 계산과 SVG, DXF, PGM 내보내기 |
| `js/simcore.js`, `js/sim.js` | 시뮬레이션 계산과 화면 |
| `js/stage.js`, `js/planview.js`, `js/map.js` | 3D 화면, 2D 화면, 지도 페이지 |
| `js/learn.js`, `js/download.js`, `js/home.js` | 배우기, 다운로드, 첫 화면 |
| `maps/` | 화면용 지도 데이터. `tools/build-maps.mjs`가 저장소의 `maps/`와 `metadata/`에서 만듭니다 |

## 지도를 추가했을 때

    node tools/build-maps.mjs <go2-3d-mapping 저장소 폴더>

## 이용 조건

사이트 코드 MIT, 지도 데이터 CC BY-NC 4.0, 글꼴 Wanted Sans OFL 1.1(`fonts/OFL.txt`), three.js MIT(`vendor/three-LICENSE.txt`).
