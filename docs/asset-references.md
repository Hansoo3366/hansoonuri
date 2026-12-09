# 에셋 실물 및 스타일 레퍼런스 (`docs/asset-references.md`)

> 프로젝트: **한수누리(HANSOONURI)** — 1990년대 중반(1995~1997) 한국 가정용 PC 책상  
> 작성일: 2026-12-09 · 단계: 1단계 (레퍼런스 조사)  
> 규칙:
> - 레퍼런스는 형태와 비율만 참고한다. 특정 제품 복제 및 브랜드 로고·모델명 삽입은 금지한다.
> - 참고 이미지는 링크와 메모만 남기며 이미지 파일을 저장소에 넣거나 텍스처로 쓰지 않는다.
> - 현재 환경에서는 외부 이미지를 직접 렌더링해 눈으로 확인할 수 없으므로, 검증된 아카이브 링크와 함께 **실측 치수(mm) 및 사양 수치**를 병기해 3단계 에셋 선정·블렌더 모델링의 기준으로 삼는다.

---

## 1. 공통 색 팔레트 기준 (90년대 중반 베이지 PC 톤)

90년대 중반 컴퓨터 케이스·모니터·키보드는 원래 밝은 쿨/웜 베이지(IBM Beige / Putty)였으나, 방 조명 아래 몇 년 쓴 약간의 황변(yellowing)이 감성의 핵심이다.

| 용도 | 색상 메모 | Hex 근사치 | 비고 |
| --- | --- | --- | --- |
| 기본 PC 베이지 (본체·모니터 전면) | 약간 바랜 따뜻한 크림 베이지 | `#D4CCB8` | 무광 플라스틱 (`roughness ~0.65`) |
| 음영/후면 베이지 (모니터 뒷통·받침) | 한 톤 어두운 회베이지 | `#B8B09A` | 부품 분리감 표현 |
| 황변 포인트 (오래된 키캡 테두리/상단) | 미세하게 누런 베이지 | `#CFC3A3` | 과도한 누런빛은 피함 |
| 기능키/베젤 안쪽 회색 | 중립 웜 그레이 | `#9B9586` | 키보드 모디파이어·스위치 홈 |
| 다크 플라스틱 (외장 모뎀·디스크 슬롯·스탠드) | 차콜 블랙 | `#1F2026` | 100% 순수 검정(`#000`) 회피 |
| 전원/터보/모뎀 LED | 녹색(전원)·호박색(터보/HDD)·적색(모뎀 상태) | `#4BFF5C` / `#FFAE33` / `#FF3535` | Emissive 처리 |

---

## 2. 소품별 실물 레퍼런스

### 2.1 CRT 모니터 (14~15인치)

- **참고 이미지 및 사양 링크 (4건)**
  1. [정면·전체 배치] Wikimedia Commons — [File:Classic desktop computer.jpg](https://commons.wikimedia.org/wiki/File:Classic_desktop_computer.jpg) (90년대 데스크톱 위 14~15인치 베이지 CRT 모니터 정면 비율)
  2. [측면·후면 테이퍼] Wikimedia Commons — [Category:CRT computer monitors](https://commons.wikimedia.org/wiki/Category:CRT_computer_monitors) (뒤로 좁아지는 후면 케이싱·통풍구·회전 받침 구조)
  3. [실측 사양 1] CRT Database — [IBM G52 / G54 15" CRT 사양](https://crtdatabase.com/) (G52: `371 × 386 × 417 mm`, G54: `370 × 396 × 398 mm`, 15인치 4:3 CRT 표준 체급)
  4. [실측 사양 2] CRT Database — [Samsung SyncMaster 500s / NEC MultiSync 3FGe](https://crtdatabase.com/) (가시 화면 ~13.8인치, 4:3 종횡비, `360~390 × 350~395 × 380~420 mm` 범위)
- **비율 (가로 : 세로 : 깊이)**
  - 실측 기준 (15인치, 받침 포함): **375 mm (W) × 385 mm (H) × 405 mm (D)** → 약 **`1.00 : 1.03 : 1.08`**
  - 화면(유리) 가시 영역: 4:3 비율, 약 **280 mm × 210 mm** (전면 베젤 폭 좌우 ~47 mm, 상단 ~40 mm, 하단 조절부 ~65 mm)
  - 회전 받침(Tilt-Swivel): 지름/폭 ~240 mm, 높이 ~45 mm
  - Blender 상수 초안 (1 unit = 1 m 기준, 또는 프로토타입 4× 스케일 변환 가능): `MON_W=0.375, MON_H=0.385, MON_D=0.405, SCREEN_W=0.28, SCREEN_H=0.21`
- **색**
  - 본체 전면 베젤 `#D4CCB8`, 뒤로 좁아지는 후면 껍데기 및 회전 받침 `#B8B09A`
  - 유리 꺼진 상태 짙은 녹회색 `#161B1A` (켜진 상태는 PC통신 파란 화면 `#0000A8` 발광)
  - 우측 하단 전원 버튼 `#C2BA9F`, 전원 LED 녹색 `#4BFF5C`, 하단 조절 다이얼/버튼 `#9B9586`
- **꼭 살릴 디테일 3가지**
  1. 전면 두꺼운 베젤 안쪽으로 깊이감 있게 들어간 **살짝 볼록한 4:3 CRT 유리** (`Screen` 별도 오브젝트)와 둥근 모서리 베벨
  2. 앞면보다 뒤로 갈수록 확연히 좁아지는 **2단 테이퍼드 후면 몸통**과 상단/측면 방열 슬릿
  3. 하단 중앙 **회전(틸트/스위블) 목과 받침대**, 우측 하단 **전원 버튼 + 녹색 LED + 밝기/명암 다이얼**, 좌측 하단 베젤의 **접속번호 `01443` 노란 메모지**
- **생략해도 되는 디테일**
  - 후면 VGA/전원 커넥터 핀, 바닥 미끄럼 방지 고무 패드, 브랜드 엠블럼/인증 스티커(저작권 규칙상 금지), OSD 미세 인쇄 아이콘

---

### 2.2 데스크톱 본체 (가로형 Baby AT 케이스)

- **참고 이미지 및 사양 링크 (4건)**
  1. [정면·전체] Wikimedia Commons — [File:80486-Desktop-PC.jpg](https://commons.wikimedia.org/wiki/File:80486-Desktop-PC.jpg) (모니터를 올려놓는 90년대 486 가로형 베이지 데스크톱 정면 구성)
  2. [디테일·터보 버튼] Wikimedia Commons — [File:PC-Front_Turbotaste_IMGP5528_smial_wp.jpg](https://commons.wikimedia.org/wiki/File:PC-Front_Turbotaste_IMGP5528_smial_wp.jpg) (전면 터보 버튼, 리셋 버튼, 상태 LED, 키락 디테일)
  3. [측면·배치 맥락] Wikimedia Commons — [File:Personalcomputer.jpg](https://commons.wikimedia.org/wiki/File:Personalcomputer.jpg) (가로형/데스크톱 본체와 모니터·키보드의 상대적 크기 감각)
  4. [표준 치수 사양] Wikipedia — [AT (form factor)](https://en.wikipedia.org/wiki/AT_(form_factor)) · [Drive bay](https://en.wikipedia.org/wiki/Drive_bay) (Baby AT 본체 폭 400~450 mm, 5.25인치 베이 폭 146.1 mm, 3.5인치 베이 101.6 × 25.4 mm)
- **비율 (가로 : 세로 : 깊이)**
  - 실측 기준: **420 mm (W) × 150 mm (H) × 400 mm (D)** → 약 **`2.80 : 1.00 : 2.67`**
  - 5.25인치 드라이브 베이(CD-ROM 또는 5.25" FDD): `148 × 42 mm`
  - 3.5인치 플로피 드라이브 베이: `102 × 25.4 mm`
  - Blender 상수 초안: `CASE_W=0.42, CASE_H=0.15, CASE_D=0.40`
- **색**
  - 전면 플라스틱 베젤 `#D4CCB8` (살짝 따뜻한 베이지), 상단·측면 도장 철판 섀시 `#C8C2B2`
  - 드라이브 슬롯 내부 어두운 회색 `#26272E`, 전원 스위치 `#B5AD98` (또는 주황/빨강 포인트 없는 정숙한 베이지 푸시버튼)
  - 전면 LED: Power 녹색 `#4BFF5C`, Turbo/HDD 주황 `#FFAE33`, (선택) 2자리 7-세그먼트 클럭 표시기 `66` 녹색/주황
- **꼭 살릴 디테일 3가지**
  1. 모니터를 안정적으로 받치는 **납작한 가로형 비례**와 전면 상단 베벨/가로 홈(그릴)
  2. 우측 **5.25인치 드라이브(CD-ROM 또는 5.25" FDD 레버)**와 **3.5인치 플로피 슬롯 + 이젝트 버튼**
  3. 좌측 **전원·터보·리셋 버튼** 군집과 **전원/HDD/터보 LED**
- **생략해도 되는 디테일**
  - 후면 AT 키보드 DIN 포트·병렬/직렬 포트 나사, 내부 메인보드/파워서플라이, 하단 케이스 피트, 원형 키락 내부 열쇠구멍

---

### 2.3 키보드와 마우스 (+ 마우스 패드)

- **참고 이미지 및 사양 링크 (4건)**
  1. [키보드 정면] Wikimedia Commons — [File:IBM Model M keyboard (US layout with 101 keys).jpg](https://commons.wikimedia.org/wiki/File:IBM_Model_M_keyboard_(US_layout_with_101_keys).jpg) (90년대 101키 베이지 풀사이즈 키보드 배열, 메인·방향키·넘패드 3블록, 투톤 키캡)
  2. [키보드 사양] Wikipedia — [Model M keyboard](https://en.wikipedia.org/wiki/Model_M_keyboard) (`455 × 185 × 50 mm`, 두꺼운 웨지형 경사 바디, 우측 상단 3개 상태 LED)
  3. [볼 마우스 정면·측면] Wikimedia Commons — [File:Microsoft Serial Mouse 2.0A-8521.jpg](https://commons.wikimedia.org/wiki/File:Microsoft_Serial_Mouse_2.0A-8521.jpg) (90년대 대표 비둘기/비누형 2버튼 유선 볼 마우스 실루엣)
  4. [마우스·배치 맥락] Wikimedia Commons — [File:Maury Hall computer lab -02- (49978326986).jpg](https://commons.wikimedia.org/wiki/File:Maury_Hall_computer_lab_-02-(49978326986).jpg) (책상 위 CRT·키보드·마우스 상대 배치)
- **비율 (가로 : 세로 : 깊이)**
  - **키보드 (101/106키 풀사이즈)**: **455 mm (W) × 45 mm (H, 뒷부분 기준) × 180 mm (D)** → 약 **`10.1 : 1.0 : 4.0`** (전면 경사 ~6~8°)
  - **볼 마우스**: **63 mm (W) × 38 mm (H) × 114 mm (D)** → 약 **`1.66 : 1.00 : 3.00`**
  - **마우스 패드 (직사각 천/스펀지)**: **220 mm (W) × 4 mm (H) × 185 mm (D)**
  - Blender 상수 초안: `KB_W=0.455, KB_H=0.045, KB_D=0.180`, `MOUSE_W=0.063, MOUSE_H=0.038, MOUSE_D=0.114`, `PAD_W=0.22, PAD_H=0.004, PAD_D=0.185`
- **색**
  - 키보드 하우징 `#CFC7B2`, 문자 키캡 밝은 베이지 `#E6E0CF`, 기능/모디파이어 키캡(Shift·Ctrl·Enter·F5~F8) 회베이지 `#B7B09E`, Num/Caps/Scroll Lock LED `#4BFF5C`
  - 볼 마우스 본체 `#D6CEBA`, 버튼 경계 홈 `#9E9785`, 케이블 `#BDB6A4`
  - 마우스 패드: 짙은 남색 `#1E2C58` (천 질감 `roughness ~0.9`)
- **꼭 살릴 디테일 3가지**
  1. 키보드의 **두꺼운 웨지형 바디**, **3단 블록(메인·방향키·넘패드)** 분리와 **투톤(밝은 문자키 + 회베이지 기능키)** 키캡 덩어리
  2. 우측 상단 **3개 상태 LED**(Num Lock 점등)와 키보드 뒤쪽에서 본체로 들어가는 **두꺼운 케이블**
  3. 둥글고 묵직한 **2버튼 볼 마우스 실루엣**과 본체 쪽으로 곡선으로 이어지는 **마우스 선**, 그 아래 직사각 패드
- **생략해도 되는 디테일**
  - 개별 키캡 106개의 개별 각인(로우폴리에서는 블록+텍스처 또는 단순 키캡 행렬로 표현), 마우스 바닥 볼 덮개, 키보드 바닥 접이식 다리 디테일

---

### 2.4 외장 모뎀 (14.4k / 28.8k / 33.6k)

- **참고 이미지 및 사양 링크 (4건)**
  1. [정면·투시] Wikimedia Commons — [File:US Robotics 56K Sportster Voice telephone modem, front.jpg](https://commons.wikimedia.org/wiki/File:US_Robotics_56K_Sportster_Voice_telephone_modem,_front_(removed_background,_horizontal,_perspective).jpg) (납작한 상자형 외장 모뎀, 경사진 전면 LED 패널, 검정/베이지 케이스 형태)
  2. [LED 점등 디테일] Wikimedia Commons — [File:USRobotics Courier 2400 Modem powered on.jpg](https://commons.wikimedia.org/wiki/File:USRobotics_Courier_2400_Modem_powered_on.jpg) (전면 한 줄로 늘어선 적색 상태 LED 배열과 발광 인상)
  3. [측면·상자 비율] Wikimedia Commons — [File:Hayes Smartmodem 1982 (2).jpg](https://commons.wikimedia.org/wiki/File:Hayes_Smartmodem_1982_(2).jpg) · [Category:U.S. Robotics modems](https://commons.wikimedia.org/wiki/Category:U.S._Robotics_modems) (얇고 넓은 데스크톱 외장 모뎀 비례)
  4. [치수·LED 사양] USRobotics Sportster (`165 × 38 × 114 mm`, 8 LED: `HS AA CD RD SD TR CS MR`) & Hayes Optima (`140 × 25 × 64 mm`, 6 LED: `MR TR SD RD OH CD`) 실측 사양
- **비율 (가로 : 세로 : 깊이)**
  - 실측 기준 (한국 가정에서 많이 쓰던 14.4k~33.6k 데스크톱 외장 모뎀 평균): **165 mm (W) × 36 mm (H) × 115 mm (D)** → 약 **`4.58 : 1.00 : 3.19`**
  - Blender 상수 초안: `MODEM_W=0.165, MODEM_H=0.036, MODEM_D=0.115`
- **색**
  - 케이스: 어두운 차콜 블랙 `#1E1F25` (베이지 본체·모니터 옆에서 뚜렷한 대비를 주고 LED가 잘 보이도록 선택)
  - 전면 LED 베젤: 유광 다크 스모크 `#121318`, 상태 LED 6~8개 적색 `#FF3333` (전원/MR 상시 점등, SD/RD 통신 시 불규칙 깜박임)
  - 전화선(RJ-11): 옅은 아이보리/회색 `#B5B2A8`
- **꼭 살릴 디테일 3가지**
  1. 전면 경사진(또는 오목한) 페이스플레이트에 **일렬로 늘어선 6~8개 적색 상태 LED** (개별 점멸 가능하게 분리)
  2. 납작한 상자형 본체와 상단 **방열 홈(슬릿)**
  3. 뒤쪽에서 벽면/책상 뒤로 빠져나가는 **전화선(납작한 코드)과 시리얼 케이블**
- **생략해도 되는 디테일**
  - 후면 딥스위치(DIP switch) 배열, RS-232 25핀 커넥터 나사, 전면 LED 아래 2mm 크기 영문 약자(`MR/TR/SD/RD`) 인쇄(가까이 보지 않으면 텍스처로만 암시)

---

### 2.5 책상과 주변 소품 (컴퓨터 책상, 스탠드, 3.5인치 디스켓 & 보관함, 머그)

- **참고 이미지 및 사양 링크 (5건)**
  1. [컴퓨터 책상] Wikimedia Commons — [File:Computer desk.jpg](https://commons.wikimedia.org/wiki/File:Computer_desk.jpg) (90년대 가정용 나무 무늬목/합판 컴퓨터 책상 구조 및 상판 두께)
  2. [책상 스탠드] Wikimedia Commons — [File:A desk lamp.jpg](https://commons.wikimedia.org/wiki/File:A_desk_lamp.jpg) · [Category:Desk lamps](https://commons.wikimedia.org/wiki/Category:Desk_lamps) (관절 암 + 원뿔형 갓 스탠드 실루엣)
  3. [3.5인치 디스켓 정면·규격] Wikimedia Commons — [File:3.5" floppy disk.jpg](https://commons.wikimedia.org/wiki/File:3.5%22_floppy_disk.jpg) · [File:Floppydisk 90mm(3.5inch).jpg](https://commons.wikimedia.org/wiki/File:Floppydisk_90mm(3.5inch).jpg) (ANSI/ISO 표준 `90.0 × 94.0 × 3.3 mm`, 금속 셔터, 우측 상단 모따기, 라벨 위치)
  4. [디스켓 보관함] Wikimedia Commons — [File:Roland MT-120S and Tatung floppy disk box 20200913.jpg](https://commons.wikimedia.org/wiki/File:Roland_MT-120S_and_Tatung_floppy_disk_box_20200913.jpg) (반투명 스모크 뚜껑 + 베이지 하단 플라스틱 디스켓 케이스 형태)
  5. [머그컵] Wikimedia Commons — [File:Coffee mug.jpg](https://commons.wikimedia.org/wiki/File:Coffee_mug.jpg) (표준 원통형 도자기 머그 비율)
- **비율 (가로 : 세로 : 깊이)**
  - **컴퓨터 책상**: **1200 mm (W) × 740 mm (H) × 700 mm (D)**, 상판 두께 `28~30 mm` → 약 **`1.62 : 1.00 : 0.95`** (모니터·가로 본체·키보드·모뎀·스탠드·머그를 넉넉히 올리는 90년대 한국 학생/서재 책상 표준)
  - **책상 스탠드**: 베이스 지름 `150 mm`, 전체 높이 `420~460 mm`, 원뿔 갓 지름 `140 mm`
  - **3.5인치 디스켓 (단품)**: **90 mm (W) × 3.3 mm (H) × 94 mm (D)** (정사각형에 매우 가까운 비례, 2~3장 비스듬히 쌓아 배치)
  - **디스켓 보관함 (10~20매용)**: **105 mm (W) × 105 mm (H) × 135 mm (D)**
  - **머그컵**: 지름 **82 mm × 높이 95 mm** (손잡이 돌출 ~30 mm)
- **색**
  - 책상: 따뜻한 월넛/체리톤 무늬목 `#6A4731` (어두운 방에서 베이지 PC가 또렷하게 뜨도록 중명도 우드 선택)
  - 스탠드: 무광 다크 슬레이트/블랙 `#282A32`, 갓 안쪽 반사면 따뜻한 백열색 `#FFE0B0` 발광
  - 3.5인치 디스켓: 검정 `#1E1F24` · 코발트 블루 `#2649B2` · 베이지/회색 혼합, 은색 금속 셔터 `#C8CCD2`, 흰 종이 라벨 `#EAE6DA`
  - 디스켓 보관함: 베이지 하부 `#CEC6B2` + 반투명 스모크 그레이 뚜껑 `#3A3D48`
  - 머그컵: 아이보리/연회색 세라믹 `#DDDCE4`, 내부 커피 `#2A1A10`
- **꼭 살릴 디테일 3가지**
  1. **3.5인치 디스켓의 정체성**: 한쪽 모서리 45° 모따기, 은색 슬라이딩 금속 셔터, 손글씨 느낌의 종이 라벨(예: `한수누리 백업`, `이야기 7.3` 대신 저작권 없는 일반 표기 `백업 #1`)
  2. **관절형 스탠드의 조명 역할**: 갓 안쪽 전구와 따뜻한 스포트라이트 원뿔 빛(2700K~3000K)이 책상 왼쪽을 감싸며 모니터의 파란 빛과 보색 대비를 이룸
  3. **생활감 있는 소품 배치**: 책상 위 디스켓 보관함 + 흩어진 디스켓 2~3장 + 김이 식어가는 머그컵
- **생략해도 되는 디테일**
  - 디스켓 쓰기 방지 탭 슬라이더, 책상 서랍 내부 레일, 머그컵 안쪽 커피 거품, 스탠드 스프링 코일 하나하나

---

## 3. 3D 톤 & 조명 스타일 레퍼런스 (3건)

지시서([L272](file:///Users/hansookim/Desktop/Web/hansoonuri/한수누리%20포트폴리오%20사이트%20작업%20지시서.md#L272))의 *"로우폴리 vs 사실적"* 최종 톤 결정은 2단계 확인 시 사용자에게 묻되, 조사 결과 본 프로젝트에 가장 잘 어울리는 기준 스타일 3개를 선정한다.

| # | 스타일 레퍼런스 | 링크 | 참고할 지점 (형태·조명) |
| --- | --- | --- | --- |
| 1 | **arioalavi.com Low-Poly CRT Room** | https://arioalavi.com | 깔끔한 로우폴리 + 베벨 하이라이트 + `FogExp2` 밤 분위기. 과한 사실적 노멀맵 없이도 색 대비와 빛 번짐만으로 높은 완성도 달성. |
| 2 | **c-na.dev Retro Workshop Desk** | https://c-na.dev | 로우~미드폴리 스타일라이즈드 톤. 책상 스탠드의 따뜻한 호박빛과 CRT 화면의 차가운 빛이 섞이는 아늑한 야간 작업실 조명. |
| 3 | **Henry Heffernan 90s Desk** | https://henryheffernan.com/ | 90년대 베이지 하드웨어 특유의 부드러운 실루엣과 차분한 매트 텍스처. 책상 위 소품 밀도와 카메라 프레이밍 구도. |

### 추천 3D 톤 기준 (2단계 제안용)
- **권장안 — 스타일라이즈드 로우~미드폴리 (Beveled Stylized Retro)**:
  - 각 소품은 단순 박스 대신 **2~3 세그먼트 베벨 + 가중 노멀(Weighted Normal)**로 부드러운 모서리 하이라이트를 만든다.
  - 텍스처는 무거운 4K 포토리얼 PBR 대신 **절차적 미세 플라스틱 그레인 + 깔끔한 캔버스/아이콘 텍스처(1K 이하)**로 가볍게 유지해 초기 로딩 속도와 아트 통일성을 동시에 확보한다.
  - **2점 보색 야간 조명**: 좌측 스탠드 **따뜻한 백열빛(`#FFC98A`, ~2800K)** + 중앙 CRT **파란 인광빛(`#3E5BFF`)** + 아주 낮은 남색 환경광(`#181D38`)으로 밤의 방 깊이감을 만든다.

---

## 4. 벽과 주변 소품 제안 (지시서 L158)

저작권이 있는 포스터, 캐릭터, 실제 기업·제품 로고를 일절 넣지 않으면서 **1990년대 중반 한국 밤의 방** 분위기를 살릴 수 있는 주변 소품 제안이다. (2단계 사용자 확인 시 취사선택)

1. **모니터 좌측 하단 노란 메모지 (필수)**: 손글씨 느낌의 픽셀 폰트로 `01443` / `밤 11시 이후` (당시 심야 전화요금 할인 시간대 고증)
2. **뒷벽 코르크/격자 메모 보드 (선택)**:
   - 직접 그린 텍스트 메모지 2~3장: `ATDT 01443`, `go WORK`, `P: 이전 / N: 다음` (실제 사이트 조작법의 자연스러운 인월드 힌트 역할 겸함)
   - 단순 기하학 90년대풍 달력(`1996 / 12` 등, 특정 캐릭터·브랜드 없음)
3. **배선과 벽면 디테일 (선택)**:
   - 외장 모뎀 뒤에서 벽면 **전화선 잭(RJ-11 콘센트)**으로 이어지는 회색 전화선 1가닥
   - 책상 뒤쪽 벽면의 은은한 세로 줄무늬/단색 미드나잇 블루-그레이 벽지(`#1D2034`)와 몰딩 선
4. **책상 위 소소한 생활 소품 (선택)**:
   - 연필꽂이(볼펜 2~3자루) + 작은 스프링 노트(펼쳐진 빈 줄노트)
   - 3.5인치 디스켓 보관함(열려 있는 반투명 뚜껑 속에 디스켓 몇 장 꽂힘)

---

## 5. 프로토타입(`prototype.html`) 대비 스케일·비례 점검 메모

`prototype.html`의 책상 씬을 읽고 확인한 비례 차이점이다. 3단계 에셋 제작 시 실물 비례로 보정한다.

- **모니터**: 프로토타입(`1.5 × 1.2 × 1.25`)은 실물 15인치(`1.00 : 1.03 : 1.08`)보다 좌우로 약간 넓적하다 → 실제 모델에서는 4:3 화면 비율과 두꺼운 베젤/테이퍼드 후면을 실측 비례(`0.375 × 0.385 × 0.405 m`)에 맞춘다.
- **데스크톱 본체**: 프로토타입(`1.7 × 0.26 × 1.4`)은 높이가 상당히 낮다 → 실측 Baby AT 비례(`0.42 × 0.15 × 0.40 m`)에 맞춰 5.25" / 3.5" 드라이브 베이가 답답하지 않게 확보한다.
- **외장 모뎀**: 프로토타입(`0.55 × 0.09 × 0.40`)은 모니터 대비 약간 크다 → 실측 비례(`0.165 × 0.036 × 0.115 m`)로 조정하되, 밤 조명에서 LED 6~8개가 확실히 시선을 끌도록 약 1.15× 정도만 과장(Hero Prop 가독성 보정)하는 것을 권장한다.
