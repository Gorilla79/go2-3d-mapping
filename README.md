# Go2-3D Mapping

빌드가 필요 없는 정적 사이트입니다. 저장소를 그대로 GitHub Pages로 올리면 동작합니다.
주소: https://gorilla79.github.io/go2-3d-mapping/

- 이전 사이트는 `v1/` 폴더에 있고 https://gorilla79.github.io/go2-3d-mapping/v1/ 에서 열립니다. 이 사이트는 FAST-LIO 지도의 낮음·높음 밀도 파일 같은 `v1/maps/`의 파일도 씁니다.
- 예전 주소 `/v2/`는 같은 화면으로 넘겨 줍니다(`v2/index.html`).

내 컴퓨터에서 볼 때는 저장소 맨 위 폴더에서 `python3 -m http.server`를 실행하고 `http://localhost:8000/`을 여세요. 이전 사이트(`v1/`)는 `/go2-3d-mapping/v1/` 주소를 전제로 만들어져 있어 이렇게 열면 일부가 보이지 않습니다.
`index.html`을 더블클릭하면 브라우저 보안 규칙 때문에 지도가 열리지 않습니다.

## 어디를 고치면 되나

| 고치고 싶은 것 | 파일 |
|---|---|
| 화면 구성 | `index.html` |
| 색, 글자, 여백 | `css/style.css` (색은 맨 위 `:root`) |
| 강의, 방법, 자료의 글 | `content/ko/*.html`, 영어는 `content/en/*.html` |
| 단추와 안내 문장의 영어 | `js/en.js` (한국어 문장이 열쇠입니다) |
| 로고 | 머리말은 `index.html`의 `.mk`, 탭 아이콘은 `figures/icon.svg`, 문서에 쓸 파일은 `figures/logo.svg`(밝은 바탕)와 `figures/logo-white.svg`(어두운 바탕) |
| 저자, 인용 정보 | `content/ko/data-cite.html`, `content/en/data-cite.html` |
| 용어집 | `content/ko/glossary.json`, `content/en/glossary.json` |

## 코드

| 위치 | 하는 일 |
|---|---|
| `js/app.js`, `js/shell.js`, `js/search.js`, `js/i18n.js` | 화면 전환, 바닥글과 메뉴, 찾기, 언어 |
| `js/home.js` | 첫 화면 이야기 |
| `js/map.js`, `js/stage.js`, `js/planview.js` | 지도 화면, 3D, 2D |
| `js/plan.js`, `js/plan.worker.js`, `js/parse.js` | 3D를 2D로 바꾸는 계산, SVG·DXF 저장, 내 파일 읽기 |
| `js/edit.js`, `js/grid.js` | 2D 도면 고치기 화면, 칸 지도 계산과 PGM·YAML 읽기와 쓰기 |
| `js/simcore.js`, `js/sim.js` | 시뮬레이션 계산과 화면 |
| `js/learn.js`, `js/labs.js`, `js/labmath.js`, `js/quick.js`, `js/figs.js` | 강의, 만지는 그림, 그 계산, 여섯 단계, 설명 그림 |
| `js/doc.js`, `js/robot.js`, `js/download.js` | 방법과 자료, 로봇, 내려받기 |
| `js/view3.js`, `js/world3.js`, `js/dog.js` | 3D 그리기, 실내 장면, 로봇 모형과 걸음 |

강의 주소는 `#learn-0`부터 `#learn-18`, 실험은 `#sim-first`, `#sim-drift`, `#sim-match`, `#sim-loop`, `#sim-people`입니다.
지도 주소 뒤에 `-2d`를 붙이면 도면, `-edit`를 붙이면 고치기 화면이 열립니다(예: `#map-info-4f-liosam-edit`).
고친 내용은 보는 사람의 브라우저(localStorage의 `go2-edit:`)에만 남고 서버로 보내지 않습니다.
`?lang=en`을 붙이면 영어로 열립니다.

## 지도를 추가했을 때

지금의 LIO-SAM 13개 층은 2026-11-10 최종 폴더(층마다 `<층>_LIOSAM_누적맵.npy`, `<층>_포즈_최종.npz`)에서 같은 계산(`js/plan.js`)으로 만들었습니다. 원본은 릴리스 `maps-0.2.0`에 있습니다.

    node tools/build-when.mjs

는 첫 화면의 4층 점이 드러나는 순서(`maps/info-4f-liosam.when.bin`)를 다시 만듭니다.
`tools/build-maps.mjs v1`과 `tools/build-info.mjs v1`은 2026년 10월 판(`v1/metadata/`, `v1/maps/`)에서 만드는 도구라서, 지금 실행하면 새 지도를 예전 지도로 덮어씁니다.

## 이용 조건

- 사이트 코드 MIT, 지도 데이터 CC BY-NC 4.0
- Go2 로봇 모형 BSD-3-Clause, Unitree Robotics와 Google DeepMind MuJoCo Menagerie (`models/go2-LICENSE.txt`)
- 글꼴 Wanted Sans OFL 1.1 (`fonts/OFL.txt`), three.js MIT (`vendor/three-LICENSE.txt`), KaTeX MIT (`vendor/katex/LICENSE`)
