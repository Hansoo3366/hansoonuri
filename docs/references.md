# 사이트 및 기술 레퍼런스 조사 (`docs/references.md`)

> 프로젝트: **한수누리(HANSOONURI)** — 90년대 PC통신(나우누리 오마주) 3D 포트폴리오  
> 작성일: 2026-12-09 · 단계: 1단계 (레퍼런스 조사)  
> 원칙: 공개 저장소는 라이선스를 확인하고 구조와 기법만 참고하며, 코드를 그대로 옮기지 않는다.

---

## 1. 핵심 레퍼런스 사례 (총 12건)

각 사례는 지시서 형식에 따라 **링크 / 가져올 것 / 가져오지 않을 것 / 기술 스택** 4줄로 정리한다.

### 1.1 책상 → CRT 화면 진입 3D 포트폴리오

#### 1) Henry Heffernan 포트폴리오 (출발점 #1)
- **링크**: https://henryheffernan.com/ · https://github.com/henryjeff/portfolio-website (MIT)
- **가져올 것**: 3D 책상 씬과 모니터 내부 2D 웹 UI를 관심사 분리(디커플링)해 설계하고, 레이캐스팅 + 부드러운 카메라 트위닝으로 화면에 진입하는 흐름.
- **가져오지 않을 것**: 3D 씬과 내부 사이트를 두 개의 별도 저장소·iframe으로 쪼개는 구조와 Windows 95 멀티윈도우 OS 전체 재현.
- **기술 스택**: Three.js, `CSS3DRenderer` + `iframe`, React(내부 OS), GSAP/카메라 트위닝

#### 2) arioalavi.com — Low-Poly CRT Room (출발점 #2)
- **링크**: https://arioalavi.com · https://discourse.threejs.org/t/a-low-poly-room-where-you-fly-into-the-crt/92694
- **가져올 것**: 실제 HTML 터미널을 2D→`matrix3d` 호모그래피로 CRT 화면 사각형에 선명하게 매핑하고, 모바일 세로 화면에서는 전체 화면 터미널로 깔끔하게 폴백하는 전략.
- **가져오지 않을 것**: 스네이크 게임·다중 형광색 테마·복잡한 유닉스 가상 OS처럼 포트폴리오 본질을 흐리는 부가 미니앱.
- **기술 스택**: Vanilla Three.js (r149), `matrix3d` CSS 호모그래피, `FogExp2`, HTML/CSS 터미널

#### 3) 곡면 CRT 안의 CSS3D 터미널 — Matthew Nader (출발점 #3)
- **링크**: https://discourse.threejs.org/t/perfectly-aligning-an-interactive-css3d-terminal-inside-a-curved-webgl-crt-monitor/90601
- **가져올 것**: 곡면 CRT 베젤에 평면 CSS3D DOM이 삐져나오는 문제의 원인 분석과, 화면 정점 투영 → 외곽선 추출(Moore-Neighbor + RDP) → 동적 `clip-path: polygon(...)` 클리핑 아이디어.
- **가져오지 않을 것**: 매 프레임 캔버스 래스터화 기반 동적 폴리곤 추적의 과도한 구현 복잡도(정지 상태이거나 정면 줌인 시에는 단순 베젤 마스크/전환으로 대체 검토).
- **기술 스택**: Three.js (`WebGLRenderer` + `CSS3DRenderer`), xterm.js, 동적 CSS `clip-path`

#### 4) Retro Computer Website — Edward Hinrichsen (출발점 #4)
- **링크**: https://discourse.threejs.org/t/retro-computer-personal-website-open-source/67250 · https://github.com/edhinrichsen/retro-computer-website (공개 저장소, 라이선스 확인 후 개념만 참고)
- **가져올 것**: 레트로 컴퓨터 화면에서 명령어 입력과 문서 출력을 자연스럽게 연결하는 텍스트 레이아웃 감각과 키보드 중심 인터랙션 리듬.
- **가져오지 않을 것**: 영문 UNIX 셸 문법과 캔버스 기반 커스텀 텍스트 렌더링(한수누리는 선택·복사·스크린리더 가능한 실제 HTML 텍스트 필수).
- **기술 스택**: Three.js, TypeScript/JS, 커스텀 가상 파일시스템 및 텍스트 레이아웃 엔진

#### 5) 레트로 작업 책상 포트폴리오 — c-na.dev (출발점 #5)
- **링크**: https://discourse.threejs.org/t/my-portfolio-is-a-retro-workshop-desk-you-can-actually-use/95359 · https://c-na.dev
- **가져올 것**: Draco 압축 GLB 에셋 파이프라인, 실제 리소스 로딩 진행률에 연동된 CRT풍 로딩 화면, 스탠드와 모니터 빛의 아늑한 책상 분위기.
- **가져오지 않을 것**: 디스켓을 직접 집어 넣는 물리 드래그 조작과 패미컴 카트리지·아케이드 미니게임 등 과도한 인터랙션 범위.
- **기술 스택**: Next.js, React Three Fiber (R3F), Drei, Three.js, Draco GLB

#### 6) glucas.dev — 레트로 CRT 벙커 터미널 포트폴리오
- **링크**: https://threejsresources.com (Three.js Resources 쇼케이스: `glucas.dev` CRT Terminal)
- **가져올 것**: 곡면 반사 유리, 인광 글로우, 주사선, 미세한 화면 글리치를 조합해 모니터 자체가 살아있는 듯한 첫인상 연출.
- **가져오지 않을 것**: 1950년대 포스트아포칼립스 벙커 미술 톤(한수누리는 90년대 중반 한국 가정의 밤 책상 톤 유지).
- **기술 스택**: Three.js, React, TypeScript, 커스텀 CRT 글로우·스캔라인 셰이더

---

### 1.2 한국 PC통신 실제 화면 고증 (나우누리·하이텔·이야기)

#### 7) 하천나유 (HACHEONNAYU) — 한국 PC통신 4사 웹 재현
- **링크**: https://www.hcnu.co.kr
- **가져올 것**: 모뎀 접속음(`삐이이익~ 치지지직`) → 접속 메시지 → 파란 바탕 VT 화면으로 이어지는 감정선과 키보드 중심 번호·명령어 탐색 UX.
- **가져오지 않을 것**: 4개 통신사 전체 역사 아카이브 메뉴 구조(한수누리는 단일 포트폴리오 게시판 + `A/M/H/N/P` 단축 구조로 간결하게 유지).
- **기술 스택**: 웹 기반 VT 에뮬레이터 UI, HTML/CSS/JS, 오디오 재생

#### 8) 나우누리·하이텔·이야기(Iyagi) 실제 화면 및 명령 체계 고증
- **링크**: https://namu.wiki (나우누리·하이텔·이야기 항목) · 한국인터넷역사기록관(KISA) 디지털 사료
- **가져올 것**: 진한 파란 바탕(`#0000A8`) + 흰 본문 + 노랑/청록 강조 16색 ANSI 배색, `ATDT 01443`(나우누리 전용) / `CONNECT 14400/ARQ/V32bis`, `go WORK`·`go PROFILE` 점프 명령, 최하단 24행 프롬프트(`선택 >`), 번호 + Enter 게시판 목록.
- **가져오지 않을 것**: 80×24 고정 문자폭 강제나 EUC-KR 깨짐/느린 14.4kbps 강제 지연(접속 연출은 스킵 가능해야 하며 본문은 16px 이상 가독성 확보).
- **기술 스택**: DOS 터미널 에뮬레이터(이야기), VT100/ANSI 이스케이프 코드

---

### 1.3 CRT 셰이더 및 화면 연출

#### 9) OutThisLife/crt-shader & code4fukui/crt-filter
- **링크**: https://github.com/OutThisLife/crt-shader · https://github.com/code4fukui/crt-filter
- **가져올 것**: Three.js `EffectComposer` 호환 패스 구조와 배럴 왜곡(곡률)·수평 주사선·미세 색수차(RGB 오프셋)·비네트 GLSL 공식.
- **가져오지 않을 것**: 실제 텍스트 DOM 위에 과도한 색수차/왜곡을 걸어 한글 픽셀 폰트(Galmuri11) 가독성을 떨어뜨리는 설정.
- **기술 스택**: WebGL 2, GLSL Fragment Shader, Three.js `ShaderPass` / ES Module

#### 10) cool-retro-term (Swordfish90/cool-retro-term)
- **링크**: https://github.com/Swordfish90/cool-retro-term (GPL-3.0, 시각·파라미터 레퍼런스 전용)
- **가져올 것**: CRT 전원 켜짐(수평선 → 화면 확장), 인광 잔광(phosphor glow), 미세 지터, 유리 주변광 반사의 균형 잡힌 시각 레퍼런스.
- **가져오지 않을 것**: GPL-3.0 소스 코드 및 네이티브 QML/Qt 런타임(시각 기준과 파라미터 감각만 참고하고 웹 셰이더/CSS로 독자 작성).
- **기술 스택**: QML/Qt, OpenGL GLSL Shaders (웹 포팅 참고: `remojansen/cool-retro-term-webgl`)

---

### 1.4 사이버 공간(글자 비·네온 격자·블룸) & 성능·로딩·폴백

#### 11) Rezmason/matrix & `pmndrs/postprocessing` 블룸 파이프라인
- **링크**: https://github.com/Rezmason/matrix (MIT) · https://github.com/pmndrs/postprocessing (Zlib)
- **가져올 것**: HDR 컬러 임계값(`luminanceThreshold >= 1.0`) + `mipmapBlur: true` 기반 고속 블룸, `InstancedMesh` 기반 글자 비 드로우콜 절감, 머리 글자 밝기 강조 + 꼬리 감쇠 패턴.
- **가져오지 않을 것**: 특정 영화(매트릭스)의 전용 가타카나/글리프 복제 및 WebGPU 전용 의존성(한수누리는 한글 자모+숫자만 사용하고 WebGL2 기본 호환 유지).
- **기술 스택**: Three.js / WebGL, `pmndrs/postprocessing` (`BloomEffect`, `mipmapBlur`), `InstancedMesh`

#### 12) 3D 포트폴리오 로딩·압축·폴백 패턴 (`gltf-transform` + `LaeeqtheDev/3d-Interactive-Portfolio`)
- **링크**: https://github.com/LaeeqtheDev/3d-Interactive-Portfolio · https://gltf-transform.dev/ (MIT)
- **가져올 것**: `THREE.LoadingManager` 실진행률 기반 로딩 표시, `gltf-transform optimize --compress draco` + KTX2/WebP 텍스처 경량화, `prefers-reduced-motion` 및 모바일/저사양 자동 경량화·폴백 분기 구조.
- **가져오지 않을 것**: 초기 번들에 모든 씬(책상+사이버 공간) 에셋을 한꺼번에 묶는 방식(사이버 공간은 접속 후 동적 임포트·지연 로드).
- **기술 스택**: Three.js, `GLTFLoader` + `DRACOLoader` (로컬 디코더), `gltf-transform` CLI

---

## 2. 주제별 핵심 시사점 (2단계 기술 결정 근거)

### A. 화면 임베드 방식 (모니터 안 실제 HTML 조작)
1. **실제 DOM은 평면이다**: `CSS3DRenderer`나 `matrix3d` 모두 HTML 요소를 3D 평면으로만 투영할 수 있으며, WebGL 셰이더처럼 텍스트 자체를 볼록하게 구부릴 수는 없다.
2. **하이브리드 접근이 가장 현실적이다**:
   - **책상(`room`) 상태**: 모니터 곡면 유리에 `CanvasTexture` + 커스텀 CRT 셰이더(곡률·주사선·인광·반사)로 입체감과 깜박이는 커서를 표현한다.
   - **접속(`screen`) 상태**: 카메라가 모니터 정면에 밀착하면 (방식 후보 1) `matrix3d` / `CSS3DRenderer` + 베젤 라운드 마스크(`border-radius` / `clip-path`) + CSS 스캔라인·비네트로 모니터 테두리 안에서 조작하게 하거나, (방식 후보 2) 전체 화면 DOM으로 전환하되 모니터 베젤 프레임을 시각적으로 유지한다.
   - **모바일 세로(390px)**: `arioalavi.com` 사례처럼 3D 원근 투영을 고집하지 않고 전체 화면 게시판 DOM으로 깔끔하게 전환해야 16px+ 가독성과 탭 조작을 지킬 수 있다.

### B. 한국 PC통신(나우누리 오마주) 고증 포인트
- **접속 시퀀스**: `ATDT 01443` → `CONNECT 14400/ARQ/V32bis` → `한수누리(HANSOONURI)에 접속하셨습니다.`
- **색상 토큰**: 프로토타입의 16색 ANSI 기반 팔레트(`#0000A8` 파란 바탕, `#D4D6EA` 본문, `#FFFF55` 강조 노랑, `#55FFFF` 시안 바, `#55FF55` 초록, `#8A8CC0` 보조)가 실제 나우누리/하이텔 감성과 정확히 일치하므로 그대로 유지한다.
- **문구·조작 관습**: 상단 섹션 바 `작업실 (go WORK)`, `자기소개 (go PROFILE)`, `편지 보내기 (go MAIL)`, 하단 명령줄 `선택 >`, 번호 + Enter 및 `A/M/H/N/P`/Esc 체계를 유지한다.

### C. 사이버 공간 연출과 성능 바닥선
- Three.js 내장 `UnrealBloomPass`보다 **`pmndrs/postprocessing`의 `BloomEffect` (`mipmapBlur: true`)**가 다수 입자(글자 비)와 네온 격자 환경에서 GPU 비용과 계단 현상 측면 모두 유리하다.
- `SelectiveBloomEffect`로 추가 렌더 패스를 돌리기보다, **HDR emissive 색상(> 1.0) + `luminanceThreshold: 1.0`** 조합으로 글자 비·네온 격자·패널 프레임만 선택적으로 번지게 하고 본문 텍스트 가독성을 보존한다.
- 프로토타입의 글자 비(개별 `Mesh` 300개)는 실제 버전에서 **`InstancedMesh` 또는 커스텀 버텍스 셰이더**로 합쳐 드로우콜을 크게 줄이고, 모바일·저사양에서는 후처리 OFF 및 입자 수 1/3 감축 모드로 자동 전환한다.

### D. 로딩, 에셋 압축, 폴백
- GLB는 `gltf-transform`으로 **Draco 기하 압축 + WebP/KTX2 텍스처 압축**을 적용하고, Draco 디코더는 외부 CDN 대신 사이트 내부에 함께 호스팅한다.
- 첫 화면 로딩 진행률은 `THREE.LoadingManager`에 연결해 PC통신 접속 메시지(`MODEM INIT...`, `ATDT 01443...`, `CARRIER DETECT...`) 형식으로 노출한다.
- `prefers-reduced-motion` 또는 WebGL 미지원 환경에서는 3D 모듈 자체를 로드하지 않고 정적 HTML 게시판부터 즉시 렌더링한다.
