# 에셋 목록 및 라이선스 기록 (`docs/assets.md`)

> 프로젝트: **한수누리(HANSOONURI)** — 90년대 PC통신(나우누리 오마주) 3D 포트폴리오  
> 작성일: 2026-12-09 · 단계: 3단계 (에셋 확보) · 4단계에서 Draco·사운드·OG 이미지 갱신  
> 기준 문서: [docs/asset-references.md](./asset-references.md), [docs/decisions.md](./decisions.md)

---

## 1. 무료 에셋 선행 탐색 결과 (CC0 → CC BY → 자체 제작 순)

지시서 원칙에 따라 실물 레퍼런스(`docs/asset-references.md`)와 확정 톤(**스타일라이즈드 로우~미드폴리 + 베벨**)을 기준으로 무료 에셋을 먼저 탐색하고, 시대·비율·톤 적합성 및 라이선스 명확성을 검토했다.

### 1.1 3D 모델 탐색
| 출처 | 라이선스 | 검토 후보 | 판정 및 사유 |
| --- | --- | --- | --- |
| [Poly Haven](https://polyhaven.com/models) | CC0 | 책상·클램프 스탠드류 | **미채택** — CRT 모니터·가로형 Baby AT 본체·90년대 키보드/볼마우스·외장 모뎀·3.5" 디스켓 부재. 또한 4K 포토리얼 PBR 톤이라 확정된 스타일라이즈드 베벨 톤과 괴리가 큼. |
| [Kenney Furniture Kit](https://kenney.nl/assets) | CC0 | 현대식 책상·평면 모니터·키보드 | **미채택** — LCD 평면 모니터 등 현대 가구 중심이며 90년대 중반 한국 가정용 CRT/Baby AT/외장 모뎀 비례·디테일과 맞지 않음. |
| [Sketchfab](https://sketchfab.com/) / [Poly Pizza](https://poly.pizza/) | CC BY 4.0 등 | `Ps1 style crt Monitor` (Har V Studio), `Generic VGA PC CRT Model` (geoplex2022), `Computer 90s` / `Old Computer` / `Box of 3.5" Floppy Disks` | **미채택** — 제작자마다 폴리곤 밀도·베벨·색감·스케일이 제각각이라 책상 한 장면에 섞으면 톤이 깨짐. 또한 볼록한 별도 `Screen` 오브젝트, 개별 점멸 가능한 모뎀 LED 7개, `01443` 메모지·뒷벽 메모보드·90년대 달력·RJ-11 전화선 등 핵심 연출 요구를 한 번에 충족하는 조합이 없음. |
| **자체 제작 (Blender Python 스크립트)** | 프로젝트 자체 저작 (MIT/자체) | 책상 + 밤의 방 + 소품 전체 1식 | **채택** — `docs/asset-references.md`의 실측 mm 치수를 상수로 반영해 전체 소품의 비율·베벨·베이지 팔레트를 통일하고, 브랜드 로고·저작권 요소를 0%로 차단. `blender --background --python scripts/build_assets.py` 한 줄로 100% 재현 가능. |

### 1.2 사운드 탐색
| 출처 | 라이선스 | 검토 후보 | 판정 및 사유 |
| --- | --- | --- | --- |
| [Freesound](https://freesound.org/) | CC0 1.0 | `modem_dial.wav` (0ktober, #188828), `Dial-up_sound.mp3.flac` (thearchiveguy99, #660144), `Unicomp Buckling Spring` (SamsterBirdies), `Analog CRT TV Static` (grcekh) | **미채택** — 원본 파일 다운로드에 계정 로그인/API 인증이 필요하며, 모뎀 접속음이 실제 `01443` 다이얼 시퀀스 및 1.5초 전환 리듬과 맞지 않음. |
| [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Dial_up_modem_noises.ogg) | Public Domain (Userpd) | `Dial_up_modem_noises.ogg` (약 28초) | **미채택** — OGG Vorbis 포맷이라 Safari 호환성이 떨어지고 길이가 28초로 길며 일반 번호 다이얼링임. |
| **Web Audio API 절차적 합성 (4단계 구현)** | 프로젝트 자체 코드 | 모뎀 접속음(`01443` DTMF + V.32bis 핸드셰이크), 키 입력음, CRT 전원음, 사이버 공간 앰비언스 | **채택** — 외부 음원 전송 용량 **0 KB**, 모든 브라우저(Safari 포함) 호환, `01443` 접속 번호·1.5초 전환과 정확히 동기화. (지시서 및 `docs/decisions.md` ADR-004 확정 방침) |

### 1.3 폰트 탐색
| 출처 | 라이선스 | 검토 후보 | 판정 및 사유 |
| --- | --- | --- | --- |
| [quiple/galmuri](https://github.com/quiple/galmuri) (`galmuri@2.40.3`) | SIL OFL 1.1 | `Galmuri11.woff2`, `Galmuri11-Bold.woff2` | **채택 (셀프 호스팅)** — 프로토타입과 동일한 픽셀 한글 폰트. 외부 CDN 의존을 없애고 `static/fonts/`에 라이선스 전문(`OFL-Galmuri.txt`)과 함께 직접 포함. |

---

## 2. 최종 확보 에셋 상세 목록

| 구분 | 이름 | 파일 경로 | 크기 | 출처 URL | 저작자 | 라이선스 | 수정/생성 내용 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **3D 모델 (배포)** | 책상 씬 전체 GLB (CRT 모니터, Baby AT 본체, 101키 키보드, 볼 마우스·패드, 외장 모뎀, 책상, 스탠드, 3.5" 디스켓·보관함, 머그컵, 연필꽂이·노트, 뒷벽 메모보드·달력·전화선 잭) | `static/models/desk.glb` | 307.7 KB | 자체 제작 (`scripts/build_assets.py`) | Hansoo Kim (HANSOONURI) | 프로젝트 자체 저작 | `docs/asset-references.md` 실측 치수 기반 Blender 5.3.1 생성. glTF 2.0 바이너리, `KHR_draco_mesh_compression`(Lv.6) + `EXT_texture_webp`(Q82) 적용. |
| **3D 원본** | 책상 씬 Blender 원본 | `assets/blender/desk_scene.blend` | 886 KB | 자체 제작 (`scripts/build_assets.py`) | Hansoo Kim (HANSOONURI) | 프로젝트 자체 저작 | 모든 절차적 텍스처(14장) 패킹 포함. |
| **3D 프리뷰** | 검수용 Cycles 프리뷰 렌더 3장 | `assets/previews/01_desk_hero.png`, `02_desk_angle_left.png`, `03_monitor_modem_closeup.png` | - | 자체 제작 (`scripts/build_assets.py -- --render`) | Hansoo Kim (HANSOONURI) | 프로젝트 자체 저작 | 3단계 에셋 실루엣·비례·재질·텍스트 검수용 렌더(웹 배포 대상 제외). |
| **3D 빌드 스크립트** | 에셋 생성 자동화 스크립트 | `scripts/build_assets.py` | - | 자체 제작 | Hansoo Kim (HANSOONURI) | 프로젝트 자체 저작 | `blender --background --python scripts/build_assets.py`로 `.blend` 및 `.glb` 재현. `-- --render`로 검수 프리뷰 생성. |
| **폰트 (Regular)** | Galmuri11 Regular (`v2.40.3`) | `static/fonts/Galmuri11.woff2` | 493 KB | https://github.com/quiple/galmuri · https://cdn.jsdelivr.net/npm/galmuri@2.40.3/dist/Galmuri11.woff2 | Lee Minseo (`quiple@quiple.dev`) | SIL Open Font License 1.1 (OFL-1.1) | 원본 WOFF2 그대로 셀프 호스팅(무수정). |
| **폰트 (Bold)** | Galmuri11 Bold (`v2.40.3`) | `static/fonts/Galmuri11-Bold.woff2` | 163 KB | https://github.com/quiple/galmuri · https://cdn.jsdelivr.net/npm/galmuri@2.40.3/dist/Galmuri11-Bold.woff2 | Lee Minseo (`quiple@quiple.dev`) | SIL Open Font License 1.1 (OFL-1.1) | 원본 WOFF2 그대로 셀프 호스팅(무수정). |
| **폰트 라이선스** | Galmuri SIL OFL 1.1 전문 | `static/fonts/OFL-Galmuri.txt` | 4.3 KB | https://cdn.jsdelivr.net/npm/galmuri@2.40.3/dist/LICENSE.txt | Lee Minseo (`quiple@quiple.dev`) | SIL Open Font License 1.1 (OFL-1.1) | SIL OFL 재배포 조건 준수를 위해 폰트와 함께 포함. |
| **사운드** | 모뎀 접속음·키 입력음·CRT 전원음·사이버 앰비언스 | `src/lib/audio/synth.ts` (Web Audio API) | 0 KB (코드 합성) | 자체 합성 | Hansoo Kim (HANSOONURI) | 프로젝트 자체 저작 | 다이얼톤 → `01443` DTMF → 2100 Hz 응답음 → V.32bis 핸드셰이크 톤·노이즈, 기계식 키 클릭, CRT 전원(고음 휘슬+험), 워프 스윕, 사이버 패드. 첫 사용자 입력 뒤에만 `AudioContext` 생성. |
| **Draco 디코더** | Three.js Draco 디코더(WASM + JS 폴백) | `static/draco/draco_decoder.wasm` · `draco_wasm_wrapper.js` · `draco_decoder.js` | 187.9 KB · 57.1 KB · 500.5 KB (JS 판은 WASM 미지원 브라우저용 폴백, 보통 내려받지 않음) | https://github.com/google/draco (via `three@0.187.0`) | Google | Apache-2.0 | `npm run draco`로 `node_modules/three/examples/jsm/libs/draco/gltf/`에서 무수정 복사. |
| **OG 이미지** | 공유 미리보기 이미지 1200×630 | `static/og-image.png` | 202.3 KB | 자체 제작 (`assets/previews/01_desk_hero.png` 가공) | Hansoo Kim (HANSOONURI) | 프로젝트 자체 저작 | `npm run og`(sharp)로 프리뷰 렌더를 1200×630으로 잘라 생성. |

---

## 3. Blender 3D 에셋 기술 명세 (4단계 Three.js 연동 계약)

- **재현 명령**:
  ```bash
  blender --background --python scripts/build_assets.py
  # 검수용 프리뷰 렌더 포함 시:
  blender --background --python scripts/build_assets.py -- --render
  ```
- **단위 및 좌표계**:
  - `1 unit = 1 meter`, glTF 표준 **Y-up** (`export_yup=True`).
  - 정면(모니터 화면·키보드·모뎀 LED)이 **`+Z`** 방향을 바라보며, 바닥은 `Y = 0.0`, 책상 상판 윗면은 `Y = 0.740`.
- **코드에서 참조할 고정 오브젝트 이름**:
  - `Screen`: 볼록한 4:3 CRT 유리 메시 (`0.280 × 0.210 m`, 중앙 볼록도 `11 mm`, UV `0..1` 정규 매핑). Three.js에서 라이브 `CanvasTexture` + 커스텀 CRT 셰이더 머티리얼로 교체하고, 클릭 레이캐스트 및 줌인 타깃/베젤 마스크 투영 기준으로 사용.
  - `Monitor_Root` / `Monitor_PowerLED` / `Monitor_StickyNote`: 모니터 그룹 및 전원 LED·`01443` 메모지.
  - `ModemLED_0` ~ `ModemLED_6`: 개별 머티리얼(`Mat_ModemLED_0` ~ `6`)을 가진 7개 적색 LED. 대기 및 모뎀 접속 시 개별 점멸 애니메이션 적용.
  - `DeskLamp_Bulb`: 스탠드 내부 발광 전구 (Three.js 스포트라이트 위치 기준).
- **포함된 절차적/픽셀 텍스처 (14장, GLB 내 WebP 압축 패킹)**:
  - `Tex_WoodDesk`, `Tex_Wallpaper`, `Tex_Cork`, `Tex_StickyNote` (`01443 / 밤 11시 이후`), `Tex_Memo1` (`ATDT 01443`), `Tex_Memo2` (`go WORK / go PROFILE`), `Tex_Memo3` (`P: 이전 / N: 다음`), `Tex_Calendar` (`1996 / 12`), `Tex_FloppyLbl1~3`, `Tex_NotebookPage`, `Tex_Turbo66`, `Tex_CRT_Preview`.
  - 실제 기업 로고, 캐릭터, 저작권 포스터는 일절 포함하지 않음.

---

## 4. 사이트 크레딧 표기 항목 (4단계 도움말/크레딧 반영)

- **Galmuri11** — Copyright (c) 2019–2025 Lee Minseo (`quiple@quiple.dev`), SIL Open Font License 1.1 (https://galmuri.quiple.dev)
- **three.js** `0.187.0` — © three.js authors, MIT
- **pmndrs/postprocessing** `6.39.6` — © Raoul van Rüschen, Zlib
- **Draco 디코더** (three 0.187.0 동봉본) — © Google, Apache-2.0
- 사이트 도움말(`/help`)의 크레딧 목록은 `src/lib/content.ts`의 `credits`에서 나온다.
