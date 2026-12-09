# 5단계 검증 기록

> 2026-12-09 · `npm run build` → `npm run preview`(프로덕션 빌드) + Chrome(DevTools 에뮬레이션)에서 직접 실행.
> 일부 항목은 개발 서버(`npm run dev`)에서 먼저 확인한 뒤 프로덕션 빌드에서 다시 확인했다.

## 완료 기준

| # | 기준 | 결과 | 확인 방법 |
| --- | --- | --- | --- |
| 1 | 마우스만 / 키보드만으로 책상 → 게시판 → 사이버 → 게시판 → 책상 한 바퀴 | 확인 | 키보드: `Enter` → `1` `Enter` → `n` `Enter` → `p` `Enter` → `Esc` (실제 키 입력). 마우스: 접속 버튼 → 글 행 클릭 → HUD `N` → HUD `P` → `P 책상으로 나가기` (실제 클릭). 모니터 3D 클릭·먼 패널 클릭은 개발 서버에서 확인 |
| 2 | 모든 명령이 프로토타입과 같게 동작 | 확인 | 번호, `A`, `M`, `H`, `N`, `P`, `Esc`, 없는 번호(`99`) 메시지, 초기화면에서 `P` 메시지. `M`의 메일 링크(`mailto:`)와 주소 복사 |
| 3 | 글 고유 URL로 바로 들어오면 그 글에서 시작, 브라우저 뒤로 가기 동작 | 확인 | `/work/weather-alert` 직접 진입 → 사이버 공간 해당 패널에서 시작. 사이트 안: `/` → `/bbs` → 글 → 뒤로 → `/bbs` → 뒤로 → `/` |
| 4 | WebGL 끔 · `prefers-reduced-motion`에서 모든 글 읽기 | 확인 (WebGL 끔은 흉내) | reduced-motion 에뮬레이션: 3D 파일 요청 0건, 리더로 시작, `n`으로 5개 글 + A/M/H 모두 열람. WebGL 끔: `getContext('webgl*')`가 `null`을 돌려주게 막아 흉내 → 게시판으로 시작, GLB/Draco 요청 0건. 실제로 WebGL이 꺼진 브라우저에서는 확인하지 못함 |
| 5 | 모바일 세로 390px에서 모든 글 읽고 조작 | 확인 (에뮬레이션) | 390×844 DPR3 터치 에뮬레이션: lite 자동 적용, 전체 화면 게시판(글자 16px), 세로 패널 + HUD 버튼, 일반 텍스트 리더. 실기기에서는 확인하지 못함 |
| 6 | 데스크톱에서 끊김 없음, 모바일은 가벼운 모드/폴백 | 확인 (모바일은 에뮬레이션) | 데스크톱(이 Mac의 Chrome) 워프 중 rAF 306프레임/4초, 평균 13.4ms, 최대 40ms. 모바일 lite 모드(dpr 1.5, 그림자 끔)는 에뮬레이션으로만 확인. 저프레임 폴백: rAF마다 70ms 바쁜 대기를 끼워 실제로 약 13fps로 떨어뜨리자 5.7초에 가벼운 모드 전환 안내, 11초에 "3D 화면이 계속 느립니다" 안내 표시 → 실제 마우스 클릭으로 "게시판(텍스트)으로 보기" → 3D 정지, 같은 글을 텍스트 리더로 표시 (CPU 감속만으로는 GPU 렌더라 프레임이 떨어지지 않아 이 방법을 씀) |
| 7 | 첫 화면까지 로딩 시간·전송 용량 측정 | 확인 | 아래 표 |
| 8 | `docs/assets.md`에 모든 에셋 출처·라이선스 | 확인 | Draco·사운드·OG 이미지 행 추가, 크레딧 버전 기입 |
| 9 | 콘텐츠 파일 하나로 게시판·패널·HTML이 함께 바뀜 | 확인 (개발 서버) | `portfolio.json`을 글 12건 + 이미지로 임시 변경 → 게시판 1/2쪽(10행), `F`/`B` 쪽 넘김, "마지막 쪽입니다.", 12번 패널에 이미지 표시, HTML 리더에도 이미지 표시. 12건 상태로 `npm run build`도 실행: 글 페이지 12개 프리렌더, 게시판 HTML 10행 · "총 12건 · 1/2쪽", 도움말 "1 ~ 12" · F/B 안내 자동 추가, 이미지 태그 포함. 확인 뒤 원래 내용으로 되돌림 |
| 10 | 린트·타입 검사·빌드 오류 없음 | 확인 | `npm run lint` → No issues, `npm run check` → 0 errors 0 warnings, `npm run build` → 프리렌더 10페이지 |

## 첫 화면 측정 (프로덕션 빌드, 캐시 없음, 1440×900)

| 조건 | 첫 그림(FCP) | 화면 준비 | 전송량 | 요청 수 |
| --- | --- | --- | --- | --- |
| `/` 3D, 제한 없음(localhost) | 0.10초 | – | 1,099 KB | 24 |
| `/` 3D, Fast 4G | 0.68초 | 로더 사라짐(책상 렌더) **2.39초** | 1,099 KB | 24 |
| `/bbs` 3D, Fast 4G | 0.68초 (게시판 HTML 텍스트 0.64초) | CRT 화면 안 게시판 맞춤 2.09초 | 1,120 KB | 25 |
| `/work/…` 모바일 390px + reduced-motion, Fast 4G | 0.67초 | 리더 즉시 | 560 KB | 21 |

전송량 큰 순서 (`/`): Galmuri11 글꼴 493 KB · desk.glb 308 KB · three 코어 JS 160 KB(gzip, 원본 649 KB) · Draco WASM 62 KB · 기타 JS/CSS.
`/` 첫 화면에는 사이버 공간 모듈이 포함되지 않는다(요청 목록에서 확인). 측정은 localhost 서버 + DevTools 회선 제한이라 실제 호스팅에서는 달라질 수 있다.

## 스크린샷

| 파일 | 장면 |
| --- | --- |
| `screenshots/01_room_desktop.jpg` | 책상 (데스크톱) |
| `screenshots/02_board_in_crt.jpg` | CRT 베젤 안 HTML 게시판 |
| `screenshots/04_cyber_panel.jpg` | 사이버 공간 글 패널 (신스웨이브: 하늘 · 해 · 산 · 격자, Bloom) |
| `screenshots/05_cyber_contact_M.jpg` | M 편지 보내기 패널 + 메일/복사 버튼 |
| `screenshots/06_reader_help_credits.jpg` | H 도움말, 일반 텍스트 리더 |
| `screenshots/07_mobile_room.jpg` | 모바일 책상 (lite) |
| `screenshots/08_mobile_board_fullscreen.jpg` | 모바일 전체 화면 게시판 |
| `screenshots/09_mobile_reduced_motion_reader.jpg` | 모바일 + reduced-motion 리더 |
| `screenshots/10_mobile_cyber_panel.jpg` | 모바일 세로 패널 |
| `screenshots/11_no_webgl_board.jpg` | WebGL 없음 → 게시판으로 시작 |
| `screenshots/12_slow_fps_fallback.jpg` | 저프레임: 가벼운 모드 안내 + 텍스트 전환 안내 |
| `screenshots/13_slow_fps_text_mode.jpg` | 저프레임 안내에서 텍스트로 전환한 결과 |

워프(게시판 → 사이버) 전환 중간 장면은 스크린샷 도구 지연 때문에 담지 못했다.
