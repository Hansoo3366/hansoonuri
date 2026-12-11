<div align="center">

**한국어** | [English](./README.en.md)

```text
╔════════════════════════════════════════════════════════════════╗
║  ATDT 01443                                                    ║
║  CONNECT 14400/ARQ/V32bis                                      ║
║                                                                ║
║   _   _    _    _   _ ____   ___   ___  _   _ _   _ ____ ___   ║
║  | | | |  / \  | \ | / ___| / _ \ / _ \| \ | | | | |  _ \_ _|  ║
║  | |_| | / _ \ |  \| \___ \| | | | | | |  \| | | | | |_) | |   ║
║  |  _  |/ ___ \| |\  |___) | |_| | |_| | |\  | |_| |  _ <| |   ║
║  |_| |_/_/   \_\_| \_|____/ \___/ \___/|_| \_|\___/|_| \_\___| ║
║                                                                ║
║          한수누리 · 1990s Korean PC-Comm 3D Portfolio          ║
╚════════════════════════════════════════════════════════════════╝
```

**밤의 책상 위 CRT 모니터로 접속해, 파란 PC통신 게시판을 거쳐, 네온 사이버 공간으로 날아드는 3D 포트폴리오.**

`SvelteKit 3 (Svelte 5 Runes)` · `TypeScript` · `Three.js` · `pmndrs/postprocessing` · `Web Audio API` · `Blender 5` · `Neon Postgres` · `Vercel`

<br />

<img src="./static/og-image.png" alt="한수누리 밤의 책상 3D 장면" width="840" />

</div>

---

## 세 겹의 세계 (3-Layer Experience)

한수누리는 90년대 한국 PC통신(나우누리 오마주, `ATDT 01443`)을 세 겹의 공간으로 엮었습니다.

```mermaid
flowchart LR
    A["1. 밤의 책상 (room · /)<br/>3D CRT · 자명종 · 전화기 · 시즌 소품"] -->|"모니터 클릭 / Enter<br/>1.4s 줌인 + 01443 모뎀음"| B["2. PC통신 화면 (screen · /bbs)<br/>베젤 안 실제 HTML · 3D 루프 정지"]
    B -->|"글 번호 + Enter<br/>워프 진입 + 동적 import"| C["3. 사이버 공간 (cyber · /work/*)<br/>네온 격자 · 데이터 비 · 3D 패널"]
    C -->|"P / Esc / 브라우저 뒤로"| B
    B -->|"P / Esc / 브라우저 뒤로"| A
```

| 층 | 경로 | 핵심 연출 및 설계 |
| --- | --- | --- |
| **1. 책상 (현실)** | `/` | `desk.glb`(**1.89 MB**, Draco + WebP). 따뜻한 스탠드 빛(먼지 36알)과 CRT 파란 인광빛의 2점 야간 조명, 배럴 왜곡·주사선·전원 스윕 GLSL CRT 셰이더, 방문자 로컬 시각에 맞춰 움직이는 자명종, 12월 성탄·1월 새해 자동 시즌 연출 |
| **2. 화면 (PC통신)** | `/bbs`, `/about`, `/board/*` | **하이브리드 베젤 마스킹**: 줌인 직후 `Screen` 4개 꼭짓점 투영 사각형 안에 선택·복사·스크린리더가 100% 동작하는 실제 HTML 게시판을 맞추고 **3D `requestAnimationFrame` 루프를 완전히 정지**(GPU 부하 0). 모바일 세로(`aspect < 0.85` 또는 폭 `< 640px`)에서는 전체 화면 게시판으로 자동 전환 |
| **3. 사이버 공간** | `/work/[slug]`, `/contact`, `/help` | 게시판 진입 시 백그라운드 동적 `import()`(`cyber.glb` 1.9 MB). 신스웨이브 지평선·와이어프레임 산·13종 인스턴스 야경 빌딩·**1 드로우콜 GPU 셰이더 한글/16진수 데이터 비**·캐릭터 Fresnel 홀로그램 림(`onBeforeCompile`)·`mipmapBlur` HDR 선택적 블룸. 캡처 없는 작업실 9건은 실제 성과 수치와 도구 흐름을 담은 지표 카드로 렌더링 |

---

## 엔지니어링 하이라이트

- **Zero External CDN**: `Galmuri11`, `Galmuri11-Bold`, `GalmuriMono11`(SIL OFL 1.1) 및 Google Draco WASM 디코더를 모두 `static/`에 셀프 호스팅합니다.
- **실바이트 BIOS POST 로더 & 스캔-드로우**: `GLTFLoader` XHR `onProgress`를 연결해 `640K OK` BIOS 체크 → `ATDT 01443` → `RX desk.glb n/m KB`를 실시간 표시하며, 줌인 직후 0.3초 동안 14.4kbps 터미널처럼 스캔 출력됩니다(아무 키로 즉시 스킵).
- **하이브리드 사운드 엔진 (`src/lib/audio/synth.ts`)**: 타자기 글쇠·캐리지 종소리만 CC0 실제 녹음(`static/sounds/`)을 쓰고, `01443` DTMF + V.32bis 핸드셰이크, CRT 디가우스 전원음, 워프, 128 BPM 8마디 칩튠, 기계식 버클링 스프링·PC 스피커 키 프리셋, 사이버 앰비언스를 모두 Web Audio API로 실시간 합성합니다.
- **렌더 루프 무할당 & 완전한 GPU 메모리 정리**: `engine.ts`·`cyber.ts`·`roomEggs.ts` 렌더 루프에서 매 프레임 벡터 생성을 제거(스크래치 벡터 재사용)했고, `disposeScene()`으로 PMREM 환경맵·캔버스 텍스처·셰이더 유니폼까지 명시 해제합니다(실측 `textures 49 → 0`).
- **점진적 폴백 & 접근성 · GEO**: WebGL 미지원·`prefers-reduced-motion`·JS 비활성 환경에서는 3D를 로드하지 않고 프리렌더된 HTML로 바로 시작합니다. 모든 콘텐츠는 `content/portfolio.json` 단일 원천에서 JSON-LD, `sitemap.xml`, `robots.txt`, 그리고 AI 에이전트용 **`/llms.txt`**까지 자동 생성됩니다.
- **시삽 게시판 보안 (`src/lib/server/`)**: Neon Postgres 자동 스키마 초기화, SHA-256 상수 시간 비밀번호·HMAC-SHA256 서명 쿠키(`httpOnly`, `SameSite=Strict`), `pg_advisory_xact_lock` 기반 원자적 IP(IPv4 / IPv6 `/64`)·전역 로그인 속도 제한을 구현했습니다.

---

## 조작법 & 터미널 명령어

### 기본 조작

| 입력 | 동작 |
| --- | --- |
| 모니터 클릭 · `⏻ 접속` · `Enter` | 책상 → 게시판 접속 |
| `번호` + `Enter` | 해당 작업실/게시판 글 열기 |
| `A` / `M` / `H` | 자기소개(게시판 탭) / 편지 보내기 / 도움말·크레딧 |
| `go WORK` · `go ARTICLE` · `go MUSIC` · `go PROFILE` | 작업실 · 글방 · 음악감상실 · 자기소개 이동 (`작업실`·`글방`·`음악` 한글도 지원) |
| `N` / `F`·`B` | 다음 글 / 게시판 다음·이전 쪽 |
| `P` · `Esc` · 브라우저 뒤로 가기 | 한 단계 뒤로 |
| `↑` / `↓` · `Tab` | 명령줄 입력 히스토리 · 명령어 자동완성 |
| 사이버 공간 `마우스 휠` · `←`/`→` · 먼 패널 클릭 | 이전/다음 글 또는 클릭한 패널로 비행 이동 |
| 아무 키 | 줌인·워프·로딩 연출 즉시 건너뛰기 |

### URL 쿼리 옵션

| 쿼리 | 효과 |
| --- | --- |
| `?text` / `?3d` | 3D 끄고 텍스트 전용 모드 유지 / 3D 다시 켜기 (우측 상단 큐브 버튼과 동일) |
| `?lite` | 저사양 모드 강제 (블룸 OFF, 그림자 OFF, 데이터 비 1/3, DPR ≤ 1.5) |
| `?season=xmas` \| `newyear` \| `off` | 12월 성탄(산타 모자·꼬마전구) · 1월 새해(1997 정축년 소 인형·연하장·1997.1 달력) 미리보기 |

<details>
<summary><strong>숨은 명령어 · 책상/사이버 공간 이스터에그 · F12 콘솔 API 보기 (스포일러)</strong></summary>

#### 숨은 터미널 명령어 (게시판 화면에서 입력)
- `neofetch` (`sysinfo`): 한수누리 ASCII 모니터 + 프로필·스택 + 방문자 실제 GPU·해상도·DPR·FPS·접속시간 출력
- `grep <키워드>` 또는 `/<키워드>`: 작업실 15개 프로젝트에서 제목·도구·요약·결과 즉시 검색
- `KEY [타자기|기계식|비프|1|2|3]`: 키보드 글쇠 사운드 프리셋 전환 (`localStorage` 기억)
- `GAME`: 1~9 숫자야구 미니게임
- `CHAT`: 누리봇 대화방 (`go CHAT`)
- `whoami`, `ls`, `ping 01443`, `sudo`, `matrix`(잠깐 초록 코드 비), `llms`(`llms.txt` 안내), `VER`, `TIME`, `DANCE`
- 이야기(Iyagi)풍 하단 상태줄: `VT100 │ 14400-8-N-1 │ ONLINE │ ₩요금 │ fps` + **밤 11시~새벽 5시 `심야` 표시**

#### 3D 소품 & 캐릭터 이스터에그
- **책상**: 스탠드(조명 + 먼지 끄기/켜기) · 본체(TURBO `66 ↔ 33`, 끄면 LED·커서 클럭 감속) · 전화기(다이얼업 & 본체 LED 점멸) · 머그컵(들어 올려 홀짝 + 김) · 플로피(디스크 팝업 회전) · 카세트(철컥 → 음악감상실) · **키보드(공책 위에서 캐릭터 3인방 128 BPM 칩튠 춤판)**
- **사이버 공간**: 누리봇(말풍선·힌트) · 네온 고양이(쓰다듬으면 야옹 + 하트) · 떠돌이 디스켓 · **도움말 패널 옆 회전 CD(비밀 하늘 패널로 이동)**

#### F12 개발자 도구 콘솔
- 부팅 시 16색 ANSI 배너 출력 + `window.hansoonuri` 디버그 객체(`help()`, `stats()`, `goto(key)`, `turbo()`, `neofetch()`) 제공

</details>

---

## 시작하기 (실행 · 빌드 · 검사)

요구 환경: **Node.js 22+**, (3D 에셋을 다시 구울 때만) **Blender 5.x** · **Python 3**

```bash
npm install
npm run dev          # 개발 서버 (http://localhost:5173)
```

```bash
npm run check        # svelte-kit sync + svelte-check 타입 검사
npm run lint         # ESLint
npm run build        # 프로덕션 빌드 (@sveltejs/adapter-vercel)
npm run preview      # 빌드 결과 로컬 미리보기
```

---

## 환경 변수 · 시삽 게시판 (글방 · 음악감상실)

포트폴리오 작업실(`/bbs`, `/work/*`)은 DB 없이 동작합니다. **글방(`/board/article`)**과 **음악감상실(`/board/music`)**은 Neon Postgres가 연결되면 자동 활성화되며, 첫 접근 시 테이블을 스스로 생성합니다.

```bash
# .env.local (로컬 개발용 — 비밀번호에 #이 들어가면 주석으로 잘리므로 반드시 작은따옴표로 감쌀 것)
DATABASE_URL='postgresql://...'
ADMIN_PASSWORD='8자_이상의_비밀번호'
```

- **Vercel 배포**: 프로젝트 환경 변수에 `DATABASE_URL`(Neon 마켓플레이스 연동)과 `ADMIN_PASSWORD`를 등록합니다.
- **시삽 조작**: 글방·음악감상실 화면에서 `L`(또는 `LOGIN`) → 비밀번호 입력(30일 유지, `O`/`LOGOUT` 해제) → `W` 글쓰기(`Ctrl+Enter`/`Ctrl+S` 저장, `Esc` 취소) · 읽기 중 `E` 고치기 · `D`→`Y` 지우기.
- **음악감상실 플레이어**: 재생을 누르기 전에는 유튜브(`youtube-nocookie.com`)에 요청을 보내지 않으며, 재생 시 연결→버퍼링 연출 뒤 약 3초 안에 저해상도 레트로 질감으로 재생됩니다.

---

## 콘텐츠 수정 (`content/portfolio.json`)

코드 수정 없이 [`content/portfolio.json`](content/portfolio.json) 하나만 고치면 게시판 목록, 3D 사이버 공간 패널(지표 카드 포함), 정적 HTML, `<title>`·OG 메타, JSON-LD, `sitemap.xml`, `robots.txt`, `/llms.txt`가 모두 함께 갱신됩니다.

| 키 | 설명 |
| --- | --- |
| `site.url` | 배포 도메인(예: `https://hansoonuri.kr`). 입력 시 canonical·OG·JSON-LD·`sitemap.xml`이 절대 URL로 생성됨 |
| `site.sample` / `site.notice` | `true`면 `noindex`로 검색 색인을 차단. 실서비스에서는 `false` 유지 |
| `site.pageSize` | 게시판 한 쪽 표시 건수 (초과 시 `F`/`B` 자동 쪽 넘김) |
| `profile` · `contact` | 자기소개(`/about`) 및 편지 보내기(`/contact`) 데이터 |
| `posts[]` | 작업실 항목 (`no`, `slug`, `title`, `category`, `period`, `summary`, `role`, `tools`, `result`, `metrics`, `did`, `decisions`, `results`, `links`, `images`) |

---

## 3D 에셋 파이프라인 재현

| 명령 | 설명 |
| --- | --- |
| `npm run assets` | 텍스처 생성(`make_textures.py`) → Blender 5 헤드리스로 `static/models/desk.glb`(1.89 MB) · `cyber.glb`(1.9 MB) 재조립 (Draco Lv.6 + WebP) |
| `npm run draco` | 설치된 `three` 버전의 Draco WASM 디코더를 `static/draco/`로 동기화 |
| `npm run og` | `assets/previews/01_desk_hero.png`에서 `static/og-image.png`(1200×630) 생성 |

---

## 디렉터리 구조

<details>
<summary><strong>프로젝트 폴더 트리 펼치기</strong></summary>

```text
content/
  portfolio.json              # 단일 콘텐츠 원천 (작업실 15건 · 프로필 · 연락처)
src/
  app.css                     # 16색 ANSI 팔레트 · CRT 베젤 마스크 · 레트로 플레이어 스타일
  env.ts                      # 서버 전용 환경 변수 스키마 (DATABASE_URL, ADMIN_PASSWORD)
  lib/
    app.svelte.ts             # 전역 Svelte 5 Runes 상태
    director.svelte.ts        # 라우트 ↔ 3D/DOM 장면 전환 · 명령어 라우터
    content.ts · seo.ts       # 단일 원천 문서 모델 · JSON-LD · llms.txt 생성기
    term.svelte.ts · eggs.svelte.ts · telemetry.svelte.ts · history.ts
    audio/synth.ts            # Web Audio 합성기 + CC0 타자기 샘플 재생
    server/auth.ts · db.ts    # HMAC 서명 쿠키 · Neon Postgres · Advisory Lock 속도 제한
    three/
      engine.ts               # WebGLRenderer · 카메라 트윈 · FPS 감시 · 스크래치 벡터
      room.ts · crt.ts · roomEggs.ts   # 밤의 책상 · CRT GLSL 셰이더 · 소품/시즌 이스터에그
      cyber.ts · cyberModels.ts · dataRain.ts · neonRim.ts · postCard.ts · dispose.ts
    components/               # Board · BbsView · CommandLine · StatusLine · MatrixRain · Reader · Hud · Loader · Player · Seo
  routes/                     # / · /bbs · /work/[slug] · /about · /contact · /help · /board/* · /api/* · /llms.txt · /sitemap.xml
static/
  models/                     # desk.glb (1.89 MB) · cyber.glb (1.9 MB)
  fonts/                      # Galmuri11 · Galmuri11-Bold · GalmuriMono11 · OFL-Galmuri.txt
  draco/                      # 로컬 Draco WASM 디코더
  sounds/                     # CC0 타자기 녹음 7종 + CREDITS.md
scripts/
  build_scene.py · build_cyber.py · make_textures.py · make-og.mjs
docs/
  decisions.md · assets.md · references.md · asset-references.md
```

</details>

---

## 문서 & 크레딧

- 설계 결정 기록 (ADR): [`docs/decisions.md`](docs/decisions.md)
- 전체 에셋 출처 · 라이선스 명세: [`docs/assets.md`](docs/assets.md) (사이트 내 `H` 도움말 화면에도 동일하게 표기)
- 주요 오픈소스 · 공개 에셋: `Galmuri11` / `GalmuriMono11` (SIL OFL 1.1), `three.js` (MIT), `pmndrs/postprocessing` (Zlib), `Google Draco` (Apache-2.0), Poly Haven · ambientCG · Freesound (CC0), Sketchfab 모델 (CC BY 4.0)
