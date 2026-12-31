<p align="center">
  <img src="figures/logo.svg" alt="Go2-3D Mapping 로고" width="260">
</p>

<h1 align="center">Go2-3D Mapping</h1>

<p align="center">
  <strong>4족 보행 로봇으로 기록한 실내 공간을 3D 지도로 탐색하고, 분석하고, 배우는 웹 플랫폼</strong><br>
  부산 동의대학교 가야캠퍼스 · Unitree Go2 EDU · Hesai XT16 · FAST-LIO / LIO-SAM
</p>

<p align="center">
  <a href="https://gorilla79.github.io/go2-3d-mapping/"><strong>웹사이트 열기</strong></a>
  &nbsp;·&nbsp;
  <a href="https://gorilla79.github.io/go2-3d-mapping/#download"><strong>데이터 다운로드</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Gorilla79/go2-3d-mapping/releases/tag/maps-0.2.0"><strong>최신 LIO-SAM 데이터</strong></a>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="figures/4F-liosam-high-height.webp" alt="정보공학관 4층 LIO-SAM 포인트클라우드 시각화" width="100%"><br>
      <sub>실내 3D 점군 지도 시각화 예시</sub>
    </td>
    <td width="50%" align="center">
      <img src="figures/robot-1200.webp" alt="LiDAR를 탑재한 Unitree Go2 로봇의 렌더 이미지" width="100%"><br>
      <sub>Unitree Go2 기반 센서 플랫폼 — 렌더 이미지, 실사 아님</sub>
    </td>
  </tr>
</table>

---

## 프로젝트 소개

**Go2-3D Mapping**은 4족 보행 로봇에 탑재된 LiDAR와 관성정보를 이용해 실내 공간을 3차원 점군(Point Cloud) 지도로 구축하고, 그 결과를 누구나 웹브라우저에서 살펴볼 수 있도록 제작한 프로젝트입니다.

대한민국 **부산광역시 부산진구 엄광로 176, 동의대학교 가야캠퍼스**의 건물 내부를 대상으로 데이터를 수집·처리했습니다. 서로 다른 LiDAR–IMU 기반 매핑 방법인 **FAST-LIO**와 **LIO-SAM**의 결과를 제공하며, 지도 시각화뿐 아니라 2D 도면 변환, 데이터 다운로드, 알고리즘 학습과 시뮬레이션 기능까지 연결했습니다.

> 본 저장소는 **공개 웹사이트의 정적 배포 파일**입니다. 연구용 지도 데이터는 GitHub Releases에서 별도로 제공하며, 지도 생성에 사용한 원시 LiDAR/IMU `rosbag`은 포함하지 않습니다. 동의대학교의 공식 웹서비스를 의미하지는 않습니다.

## 매핑 환경 및 대상

| 구분 | 내용 |
|---|---|
| 로봇 플랫폼 | **Unitree Go2 EDU** · 확장 Dock 장착 구성 |
| 주요 3D 센서 | **Hesai XT16**, 16채널 회전형 LiDAR |
| 관성정보 | IMU 스트림을 LiDAR–관성 위치추정에 활용 |
| 매핑 알고리즘 | **FAST-LIO**, **LIO-SAM** |
| 결과 데이터 | 3D 포인트클라우드, LIO-SAM 추정 궤적, 웹용 지도 파생본 |
| 데이터 수집 지역 | **부산광역시 동의대학교 가야캠퍼스** |

### 매핑한 건물과 층

| 대상 건물 | LIO-SAM 지도 | FAST-LIO 지도 |
|---|---|---|
| **정보공학관** (웹사이트 표기: 정보관) | **1–9층** | **2·3·6·8층** |
| **공학관** | **1·2층** | — |
| **산학협력관** (소프트웨어융합대학 관련 건물) | **1·6층** | — |
| **합계** | **13개 층의 지도** | **4개 층의 지도** |

총 **3개 건물, 13개 층, 17개 알고리즘별 지도 결과**를 제공합니다. 정보공학관 2·3·6·8층은 두 알고리즘으로 생성한 지도를 각각 선택할 수 있습니다. 서로 다른 실행 결과의 좌표계는 자동으로 정합되어 있지 않으므로, 비교할 때에는 이를 구분해야 합니다.

## 지도는 어떻게 만들었나요?

```text
Unitree Go2 EDU 이동
       │
       ├── Hesai XT16 → 3차원 LiDAR 점군
       └── IMU        → 각속도·가속도 정보
                         │
                LiDAR–IMU 위치추정
                  ├── FAST-LIO
                  └── LIO-SAM
                         │
             추정 궤적 + 누적 3D 점군 지도
                         │
          ┌──────────────┼──────────────┐
       3D 탐색        2D 도면화      데이터 배포
```

- **FAST-LIO:** IMU 기반 움직임 예측과 LiDAR 점군 정합을 결합하는 필터 기반 LiDAR–관성 오도메트리·매핑 방법입니다.
- **LIO-SAM:** LiDAR와 IMU의 관측을 바탕으로 팩터 그래프 기반 상태 추정 및 지도 구축을 수행하는 방법입니다. 루프 폐합 등은 실제 적용 설정과 관측 조건에 따라 달라집니다.

로봇의 **RealSense D435i** 및 내장 4D LiDAR는 플랫폼 소개에 등장하지만, **공개한 3D 지도는 XT16 기반 매핑 결과**입니다. 지도에 표시되는 LIO-SAM의 색은 높이 표현용 색상이며, 카메라로 촬영한 RGB 색상이 아닙니다.

## 웹사이트에서 할 수 있는 일

| 기능 | 설명 |
|---|---|
| **3D 지도 탐색** | 건물·층·알고리즘 선택, 점군 회전·확대, 지도 정보 확인 |
| **2D 도면 변환** | 3D 점군에서 평면 형상 확인, SVG·DXF 내보내기 및 브라우저 기반 편집 |
| **로봇 지도 활용** | 2D 점유 지도 확인, PGM·YAML 형식과의 연계 |
| **알고리즘 학습** | LiDAR·IMU 기초부터 FAST-LIO·LIO-SAM까지 **19개 강의**, 입문·심화 설명 |
| **SLAM 시뮬레이션** | 이동·오차 누적·정합·루프 폐합·동적 객체를 다루는 **교육용 개념 모델** 체험 |
| **데이터 다운로드** | 연구용 NPY, 추정 궤적, 파일 설명과 체크섬 확인 |

> **SLAM 체험은 교육용 시뮬레이션**입니다. 브라우저에서 실제 FAST-LIO 또는 LIO-SAM 전체 구현을 실행하는 것은 아닙니다.

## 데이터 다운로드 및 활용

### 최신 데이터 — LIO-SAM

**[`maps-0.2.0` 릴리스 다운로드](https://github.com/Gorilla79/go2-3d-mapping/releases/tag/maps-0.2.0)**

정보공학관 1–9층, 공학관 1·2층, 산학협력관 1·6층의 **LIO-SAM 2 cm 누적맵 및 최종 포즈**를 제공합니다.

- 지도: NumPy `.npy`, `float32` 배열 — `x, y, z, r, g, b, t, zg`
- 포즈: `.npz` — 시각 `t`, 위치 `pos`, 자세 `quat`
- 높이 기반 색상을 적용한 파생 데이터도 포함됩니다.
- 정보공학관 4층 2 cm 누적맵에는 바닥 구멍을 메우기 위한 **합성 점 203,045개**가 포함되어 있으며, 해당 점을 구분한 별도 파일을 함께 제공합니다.

### 이전 공개 데이터 — FAST-LIO 및 초기 지도

**[`maps-0.1.0` 릴리스 다운로드](https://github.com/Gorilla79/go2-3d-mapping/releases/tag/maps-0.1.0)**

정보공학관 2·3·6·8층의 FAST-LIO 정제 지도와 초기 공개 지도 패키지 등을 제공합니다. 이전 버전 웹사이트는 [`v1`](https://gorilla79.github.io/go2-3d-mapping/v1/)에 보존되어 있습니다.

### Python에서 지도 열기

```python
import numpy as np

# 내려받은 LIO-SAM 연구용 .npy 파일
cloud = np.load(
    "information.4F.lio-sam.2026-11-10.npy",
    mmap_mode="r",
    allow_pickle=False,
)

xyz = cloud[:, :3]       # 점의 3차원 위치 (m)
print("포인트 수:", len(xyz))
print("필드 수:", cloud.shape[1])
```

메모리 사용량이 큰 지도를 열 때에는 예시처럼 `mmap_mode="r"`를 활용할 수 있습니다. 전체 파일 이름과 설명, 라이선스 조건은 각 릴리스 및 [웹사이트 다운로드 안내](https://gorilla79.github.io/go2-3d-mapping/#download)를 확인하세요.

### 사용 전 알아둘 점

- **원시 LiDAR/IMU 기록은 공개하지 않습니다.** 이 데이터만으로 매핑 알고리즘 전체를 재실행할 수는 없습니다.
- **지도별 좌표계는 별개입니다.** 서로 다른 층이나 알고리즘의 점군을 정합 없이 중첩하지 마세요.
- **웹 Viewer의 점군은 경량화된 파생본**이며, 정량 분석에는 연구용 파일과 해당 메타데이터를 확인해야 합니다.
- **높이 기반 색상은 실제 촬영 색이 아닙니다.**
- 지도에는 재구성 오차와 후처리·합성 요소가 있을 수 있습니다. 정밀 측정·로봇 주행에 사용하기 전 검증하세요.

## 라이선스 및 출처 표기

| 대상 | 라이선스 |
|---|---|
| 웹사이트 코드 | **MIT** |
| 공개 지도 데이터 | **CC BY-NC 4.0** (출처 표시·비상업적 이용) |
| Go2 로봇 시각화 모델 | **BSD-3-Clause** — 해당 모델의 고지 확인 |
| 서체·외부 라이브러리 | 저장소의 개별 라이선스 고지 적용 |

연구·교육용으로 데이터를 활용할 때에는 **`Go2-3D Mapping` 프로젝트명, 사용한 건물·층, 알고리즘, 릴리스 버전 및 저장소 주소**를 명시해 주세요. 저자 목록과 DOI는 별도 확정 전이므로 임의의 정보를 표기하지 않습니다.

---

<details>
<summary><strong>개발자·유지보수 안내 펼치기</strong></summary>

### 저장소 성격

이 저장소는 **빌드 완료된 정적 웹사이트**이며, 프로젝트 루트의 `index.html`과 JavaScript·CSS를 GitHub Pages가 제공합니다. 개발용 원본과 서버의 로봇·지도 생성 작업공간을 이 저장소와 혼동하지 마세요.

### 주로 수정하는 파일

| 항목 | 파일 |
|---|---|
| 페이지 및 화면 구성 | `index.html` |
| 디자인·글꼴·여백 | `css/style.css` |
| 한국어·영어 콘텐츠 | `content/ko/*.html`, `content/en/*.html` |
| 화면 전환·언어 | `js/app.js`, `js/shell.js`, `js/i18n.js` |
| 3D Viewer·2D 도면 | `js/map.js`, `js/stage.js`, `js/plan.js` |
| 2D 편집·점유 지도 | `js/edit.js`, `js/grid.js` |
| 시뮬레이션 | `js/simcore.js`, `js/sim.js` |
| 강의·인터랙션 | `js/learn.js`, `js/labs.js`, `js/labmath.js` |
| 로봇 소개·다운로드 | `js/robot.js`, `js/download.js` |
| 이미지·브랜드 자산 | `figures/` |

로컬에서 확인하려면 저장소 루트에서 `python3 -m http.server 8000`을 실행하고 `http://localhost:8000/`에 접속하세요. `index.html`을 파일로 직접 열면 일부 데이터 로딩이 실패할 수 있습니다.

### 이전 버전과 지도 생성 도구

- 이전 웹사이트: [`v1/`](https://gorilla79.github.io/go2-3d-mapping/v1/)
- 최신 LIO-SAM 지도 원본: [`maps-0.2.0`](https://github.com/Gorilla79/go2-3d-mapping/releases/tag/maps-0.2.0)
- 초기 공개 데이터: [`maps-0.1.0`](https://github.com/Gorilla79/go2-3d-mapping/releases/tag/maps-0.1.0)
- `node tools/build-when.mjs`: 4층 지도의 시간별 표시용 파생본 재생성

**주의:** `tools/build-maps.mjs v1` 및 `tools/build-info.mjs v1`은 이전 버전 데이터를 기준으로 동작합니다. 최신 지도를 덮어쓸 수 있으므로 무심코 실행하지 마세요.

2D 편집 내용은 사용자 브라우저의 로컬 저장소에만 남고 서버로 업로드되지 않습니다.

</details>

<p align="center">
  <sub>Go2-3D Mapping · 실내 3D 지도 탐색, 데이터 공유 및 LiDAR–관성 매핑 교육</sub>
</p>
