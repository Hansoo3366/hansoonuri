# 한수누리 (HANSOONURI)

90년대 PC통신(나우누리 오마주) 콘셉트의 3D 포트폴리오.
밤의 책상 위 CRT 모니터로 `ATDT 01443` 접속 → 파란 게시판에서 글 번호를 고르면 → 사이버 공간의 글 패널로 날아간다.

- SvelteKit(`adapter-static`, 전 페이지 프리렌더) + TypeScript
- three.js + pmndrs/postprocessing (Bloom)
- 책상 장면은 공개 라이선스 3D 모델(Poly Haven · ambientCG CC0, Sketchfab CC BY)을 Blender 스크립트로 배치
- 타자기 소리는 CC0 녹음, 나머지 소리는 Web Audio API 합성
- 외부 CDN 없음. 글꼴(Galmuri11)·Draco 디코더 모두 셀프 호스팅

## 실행

```bash
npm install
npm run dev          # http://localhost:5173
```

## 빌드 · 검사

```bash
npm run build        # build/ 에 정적 사이트 생성 (모든 주소 프리렌더)
npm run preview      # 빌드 결과 확인
npm run lint         # ESLint
npm run check        # svelte-check (타입 검사)
```

`build/` 폴더를 아무 정적 호스팅(Netlify, Vercel, GitHub Pages, S3 등)에 그대로 올리면 된다.

## 주소

| 주소 | 내용 |
| --- | --- |
| `/` | 책상 (3D) |
| `/bbs` | 게시판 |
| `/work/[slug]` | 글 (사이버 공간 패널) |
| `/about` · `/contact` · `/help` | 자기소개(A) · 편지 보내기(M) · 도움말(H) |

모든 주소는 3D 없이도 읽을 수 있는 HTML로 프리렌더된다.

### 주소 뒤 옵션

| 옵션 | 효과 |
| --- | --- |
| `?text` | 3D를 끄고 텍스트로만 보기 (이 탭에서 계속 유지) |
| `?3d` | 텍스트 모드를 풀고 3D로 다시 보기 |
| `?lite` | 저사양 모드 강제 (블룸 끔, 그림자 끔, 해상도 ≤ 1.5배) |

화면 오른쪽 위 **정육면체 아이콘**(3D 끄기 / 켜기) 버튼으로 언제든 텍스트 모드와 3D를 오갈 수 있다(같은 글 주소 그대로).

WebGL이 없거나 OS에서 "동작 줄이기(prefers-reduced-motion)"를 켜면 3D를 내려받지 않고 게시판/본문 HTML로 바로 시작한다.
모바일·저사양 기기는 자동으로 저사양 모드가 되고, 그래도 프레임이 계속 낮으면 "텍스트로 보기" 안내가 뜬다.

## 내용 고치기: `content/portfolio.json`

게시판 목록, 3D 패널, 정적 HTML, `<title>`·OG 태그 · 구조화 데이터(JSON-LD) · `sitemap.xml` · `robots.txt` · `llms.txt`가 전부 이 파일 하나에서 나온다. 코드 수정 없이 이 파일만 고치면 된다.

### `site`

| 키 | 뜻 |
| --- | --- |
| `name` / `nameEn` | 사이트 이름 (게시판 제목, `<title>`) |
| `description` | 검색·공유 미리보기 설명 |
| `dial` / `connect` | 접속 화면 문구 (`ATDT 01443`, `CONNECT …`) |
| `welcome` / `boardName` | (현재 화면에 쓰지 않음) / 게시판 이름 |
| `sample` / `notice` | `true`면 "예시" 표시와 노란 안내문을 보여 주고, **검색 색인을 막는다**(`noindex` · robots.txt `Disallow`). **실제 내용으로 바꾼 뒤 `false`로** |
| `url` | 배포 주소 (예: `https://example.com`). 넣으면 canonical · OG 이미지 · 구조화 데이터가 절대 주소가 되고 `sitemap.xml`이 채워진다 |
| `pageSize` | 게시판 한 쪽에 보일 글 수 (넘치면 `F`/`B`로 쪽 넘김) |

### `profile` · `contact`

- `profile.lines`: `["항목", "내용"]` 쌍의 목록 → `/about`
- `contact.email`, `contact.links`(`{ "label", "url" }`), `contact.notice` → `/contact` (M)

### `posts`

```json
{
  "no": 6,
  "slug": "my-new-work",
  "title": "새 작업",
  "category": "웹",
  "period": "2026.01-03",
  "hits": 10,
  "summary": "한 줄 요약",
  "role": "맡은 역할",
  "tools": ["도구1", "도구2"],
  "result": "결과",
  "links": [{ "label": "사이트", "url": "https://…" }],
  "images": [{ "src": "/images/my-new-work.png", "alt": "화면 설명" }]
}
```

- `no`는 게시판 번호이자 명령어(`6` Enter). 겹치지 않게.
- `slug`는 주소(`/work/my-new-work`). 영문 소문자·숫자·`-`.
- 이미지는 `static/images/`에 넣고 `src`를 `/images/…`로. 3D 패널과 HTML 본문에 함께 나온다.
- 글 수가 늘면 게시판 쪽 넘김과 사이버 공간 패널 배치가 자동으로 늘어난다 (12건으로 확인).

## 글방 · 음악감상실 (시삽 글쓰기)

작업실(`/bbs`)은 `content/portfolio.json`에서 나오고, **글방(`/board/article`) · 음악감상실(`/board/music`)** 은 Neon Postgres(Vercel 마켓플레이스, `DATABASE_URL`)에 저장한다. 표는 처음 쓸 때 저절로 만들어진다.

1. 비밀번호 정하기(8자 이상, 흔한 단어는 피하기): `vercel env add ADMIN_PASSWORD` (production · preview · development 모두), 로컬은 `.env.local`에 `ADMIN_PASSWORD='...'` 한 줄(**작은따옴표로 감쌀 것**: 감싸지 않으면 `#` 뒤가 주석으로 잘린다)
2. 게시판 화면 명령줄에서 `LOGIN` → 비밀번호 → 로그인 30일 유지(`LOGOUT`으로 해제)
3. 글방 · 음악감상실 아래 `L 시삽 로그인` 단추(또는 `L`) → 비밀번호. 로그인하면 `W 글쓰기` · `O 로그아웃` 단추가 나온다.
   글쓰기는 `W` → 편집기 화면
   - 글방: 제목 · 분류(예: 글, 회고 — 자유롭게, 쓴 적 있는 분류는 목록에서 고름) · 본문을 쓰고 `Ctrl+Enter`(또는 `Ctrl+S`) 저장
   - 음악감상실: 유튜브 주소를 붙여 넣으면 제목 · 가수가 채워진다(고쳐도 됨) → 한마디(선택) → `Ctrl+Enter`
   - `Esc` 취소(쓴 내용이 있으면 한 번 더 눌러야 버림)
4. 글을 읽다가 `D` → `Y` 로 지우기, `N` 다음 글, `P` 목록

목록 위 단추로 작업실 · 글방은 **분류별**, 음악감상실은 **가수별**로 골라 본다(주소 `?c=회고` · `?artist=가수`). 글 번호는 게시판마다 1부터.

게시판 이동: 명령줄에 `작업실` · `글방` · `음악`(또는 `WORK` · `BLOG` · `MUSIC`), 위쪽 메뉴 클릭.
음악감상실 플레이어는 재생을 누르기 전에는 유튜브에 아무 요청도 하지 않고(youtube-nocookie), 누르면 연결 → 버퍼링 화면 뒤에서 320×180 작은 플레이어로 받아 낮은 화질로 늘려 보여 준다.

## 에셋 다시 만들기

| 명령 | 하는 일 |
| --- | --- |
| `npm run assets` | 받은 에셋(`assets/vendor/`, 출처는 `docs/assets.md`)으로 책상 씬 재조립 → `static/models/desk.glb` · `cyber.glb` (Blender 5.x 필요, PATH에 `blender`) |
| `npm run assets -- -- --render` | 위 + 검수용 프리뷰 렌더 `assets/previews/*.png` |
| `npm run draco` | `three` 패키지의 Draco 디코더를 `static/draco/`로 복사 (three 버전을 올린 뒤 실행) |
| `npm run og` | `assets/previews/01_desk_hero.png` → `static/og-image.png` (1200×630) |

에셋 출처·라이선스는 [`docs/assets.md`](docs/assets.md), 설계 결정은 [`docs/decisions.md`](docs/decisions.md).

## 조작

| 키 | 동작 |
| --- | --- |
| `⏻ 접속` 버튼 · 모니터 클릭 · `Enter` | 접속 |
| 숫자 + `Enter` | 글 열기 |
| `A` / `M` / `H` | 자기소개 / 편지 보내기 / 도움말 |
| `N` | 다음 글 |
| `F` / `B` | 게시판 다음 쪽 / 이전 쪽 (글이 한 쪽을 넘을 때) |
| `P` · `Esc` · 브라우저 뒤로 | 이전 화면 |
| 아무 키 | 전환 연출 건너뛰기 |
| 화면 양옆 ◀ / ▶ (모바일은 아래 줄 아이콘) | 사이버 공간에서 이전 글 / 다음 글 |
| 먼 패널에 마우스 올리기 · 클릭 | 제목이 뜨고, 누르면 그 글로 이동 |

## 폴더

```
content/portfolio.json     내용 (단일 원천)
src/lib/content.ts         내용 → 문서 모델
src/lib/director.svelte.ts 화면 상태 · 전환 · 명령 처리
src/lib/three/             room(책상) · crt(화면 셰이더) · cyber(사이버 공간) · engine
src/lib/audio/synth.ts     Web Audio 합성음
src/lib/components/        게시판 · 명령줄 · HUD · 본문(Reader) · SEO
static/                    models · draco · fonts · og-image
scripts/                   build_scene.py · build_cyber.py (Blender) · make_textures.py · make-og.mjs
```
