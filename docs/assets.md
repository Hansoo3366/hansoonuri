# 에셋 목록 및 라이선스 기록 (`docs/assets.md`)

> 2026-12-11 개편: 책상 장면을 코드로 만든 도형에서 **받은 3D 모델 · 스캔 텍스처**로 바꿨다.
> 같은 날 사이버 공간의 복셀 캐릭터 · 상자 빌딩도 받은 모델(`static/models/cyber.glb`, `scripts/build_cyber.py`)로 바꿨다.
> 원본은 `assets/vendor/`(git 제외), 조립은 `scripts/build_scene.py` · `scripts/build_cyber.py`, 글씨 텍스처는 `scripts/make_textures.py`.

## 1. 3D 모델

| 장면 속 이름 | 에셋 | 저작자 | 라이선스 | 출처 | 수정 |
| --- | --- | --- | --- | --- | --- |
| `Monitor_Root` · `DesktopCase_Root` · `Keyboard_Root` · `Mouse_Root` | Retro CRT Computer (1990s Desktop PC) | MadeByYeshe | CC BY 4.0 | https://sketchfab.com/3d-models/retro-crt-computer-1990s-desktop-pc-ea9faf1298d24497b916c27a4ea38636 | 화면 유리를 어두운 유리로 바꾸고, 그 곡면을 따라 `Screen` 격자(4:3)를 새로 만듦. 원래 화면 그림(스톡 사진)은 제외. 앞면에 7세그먼트 표시창 · 빛나는 LED 2개 추가, 가상 상표 글씨(ELECTRO .CO)를 텍스처에서 지움 |
| `Modem_Root`(전화기) | Office Phone | maxdragonn | CC BY 4.0 | https://sketchfab.com/3d-models/office-phone-4176a01b6d0b4d13ad165c0df278a6b5 | 크기 조정 · 배치만 |
| `Season_Xmas`(12월 · 산타 모자) | Santa Hat | 3d-Pauer | CC BY 4.0 | https://sketchfab.com/3d-models/santa-hat-73e47e8d858f4d5992508da5987951b2 | 크기 · 기울기 조정 |
| `Season_Xmas`(12월 · 꼬마전구) | Christmas Lights | tronk | CC BY 4.0 | https://sketchfab.com/3d-models/christmas-lights-6413f8ee17ed46199feca4ca4efe761b | 전선 면 수 줄임 · 전구를 색 묶음 셋으로 합침(색은 코드가 입힘) |
| `Season_NewYear`(1월 · 소 인형) | Toy Cow | Kai Christmann | CC BY 4.0 | https://sketchfab.com/3d-models/toy-cow-c358ec319c124e99a7cdbff63c98704a | 면 수 16%로 줄임(1997 정축년) |
| `Season_NewYear`(1월 · 연하장) | Blank Greeting Card with Envelope | Rodrigo E. Maranzana | CC BY 4.0 | https://sketchfab.com/3d-models/free-blank-greeting-card-with-envelope-e254e330d9d0439da7367587ddb4d085 | 속지를 근하신년 텍스처로 교체 |
| `Mug_Root` | Coffee Mug (School Project) | Ole Gunnar Isager (FrenchBaguette) | CC BY 4.0 | https://sketchfab.com/3d-models/coffee-mug-school-project-5f5ccee1514c440887c072fae8e0d699 | 크기 조정 |
| `Corkboard_Root` | Corkboard | Sousinho | CC BY 4.0 | https://sketchfab.com/3d-models/corkboard-1e5469eaf8b54337aacfc42a713b3a98 | 압정 3개만 남겨 메모 위로 옮김 |
| `FloppyBox_Root` · 사이버 `Floppy_Root` | Floppy Disk 3.5" | Kyan0s | CC BY 4.0 | https://sketchfab.com/3d-models/floppy-disk-35-4a7138b7a3054d83ab47eedd89d9952e | 라벨을 손글씨 라벨(사이버 공간은 얼굴 라벨)로 교체 |
| 사이버 `Guide_Root`(누리봇) | Robot Television | Cupencil Productions | CC BY 4.0 | https://sketchfab.com/3d-models/robot-television-3b870ac6f99d462a88baca5ab27ebc82 | 걷기 애니메이션 그대로, 화면에 초록 인광 얼굴(코드가 그림) |
| 사이버 `Cat_Root` | Toon Cat FREE | Omabuarts Studio | CC BY 4.0 | https://sketchfab.com/3d-models/toon-cat-free-b2bd1ee7858444bda366110a2d960386 | 걷기 애니메이션 그대로 |
| 사이버 `Bldg_00..12` | Low Poly Night City Building Skyline | 99.Miles | CC BY 4.0 | https://sketchfab.com/3d-models/low-poly-night-city-building-skyline-b0035b8713b048bb8ddf311ee67c28c8 | 한 덩어리를 건물 13채로 나눔, 창문 발광 강화 |
| 사이버 `Disc_Root`(비밀 표지) | CD + Jewel Case | blue man group | CC BY 4.0 | https://sketchfab.com/3d-models/cd-jewel-case-f6c8386e76e54918b551ebdd276479dd | 케이스는 빼고 원판만 |
| `Desk_Root` | Wooden Table 02 | Poly Haven | CC0 | https://polyhaven.com/a/wooden_table_02 | 1.28×0.72×0.74 m 로 늘림 |
| `DeskLamp_Root` | Desk Lamp Arm 01 | Kuutti Siitonen · Yann Kervran | CC0 | https://polyhaven.com/a/desk_lamp_arm_01 | 전구 발광 색 |
| `Notebook_Root` · `StickyPad_Root` | Office Notepads | Poly Haven | CC0 | https://polyhaven.com/a/office_notepads | 리갈패드 · 포스트잇 묶음만 사용 |
| `PenHolder_Root` · `Pencil_Root` | Stationery Supplies | Poly Haven | CC0 | https://polyhaven.com/a/stationery_supplies | 펜을 컵에 꽂음 |
| `Plant_Root` | Potted Plant 04 | Poly Haven | CC0 | https://polyhaven.com/a/potted_plant_04 | — |
| `Clock_Root` | Alarm Clock 01 | Poly Haven | CC0 | https://polyhaven.com/a/alarm_clock_01 | — |
| `Cassette_Root` | Portable Cassette Player | Poly Haven | CC0 | https://polyhaven.com/a/portable_cassette_player | 테이프 제외, 눕힘 |

Sketchfab 모델은 다운로드에 로그인이 필요하다. 받은 파일은 `assets/vendor/sketchfab/<이름>/` 에 둔다.
Poly Haven 은 2K glTF 를 `assets/vendor/polyhaven/<id>/` 에 받는다(각 폴더의 `SOURCE.json` 에 출처).

## 2. 질감 · 글꼴

| 용도 | 에셋 | 라이선스 | 출처 |
| --- | --- | --- | --- |
| 벽 | Beige Wall 001 | CC0 | https://polyhaven.com/a/beige_wall_001 |
| 바닥 | Laminate Floor 02 | CC0 | https://polyhaven.com/a/laminate_floor_02 |
| 메모 · 달력 · 라벨 종이 | Paper 001 | CC0 | https://ambientcg.com/a/Paper001 |
| 메모 손글씨(텍스처에 굽기만 함) | 나눔손글씨 펜 (Nanum Pen Script) | SIL OFL 1.1 | https://github.com/google/fonts/tree/main/ofl/nanumpenscript |
| 달력 인쇄체(텍스처에 굽기만 함) | Gothic A1 | SIL OFL 1.1 | https://github.com/google/fonts/tree/main/ofl/gothica1 |
| 화면 글꼴(웹폰트) | Galmuri11 · GalmuriMono11(숨은 터미널 출력) v2.40.3 | SIL OFL 1.1 | https://github.com/quiple/galmuri |

## 3. 소리

| 파일 | 원본 | 라이선스 |
| --- | --- | --- |
| `static/sounds/key1–5.mp3` · `space.mp3` · `return.mp3` | Freesound: exterminat #164807, yottasounds #380138, ramsamba #318687 · #318686 (`static/sounds/CREDITS.md`) | CC0 |
| 모뎀 접속음 · CRT 전원음 · 사이버 앰비언스 | `src/lib/audio/synth.ts` 합성 | 자체 |

## 4. 코드와의 약속(오브젝트 이름)

- 좌표: 1 unit = 1 m, glTF Y-up, 앞(카메라 쪽)이 +Z. 책상 윗면 y = 0.74.
- `Screen`: 4:3 곡면 격자, UV 0..1(좌하단 원점). three.js 가 CRT 셰이더로 덮는다.
- `Monitor_Root` 아래 재질 이름에 `Cream` 이 들어가면 호버 강조 대상.
- `Case_TurboDisplay`: 코드가 66/33 텍스처를 `map` · `emissiveMap` 으로 입힌다.
- `DeskLamp_Bulb`: 스포트라이트 위치. 스탠드의 발광 재질은 켜기/끄기에 따라 밝기가 바뀐다.
- `ModemLED_0`(전원, 늘 켜짐) · `ModemLED_2`(데이터, 다이얼업 중 빠르게 깜빡임): 본체 앞 패널. 번호가 역할이라 없는 번호는 건너뛴다.
- `Modem_Root`(전화기 → 다이얼업) · `Mug_Root` · `FloppyBox_Root`/`FloppyInBox_2` · `Keyboard_Root` · `Notebook_Root`(춤판): 이스터에그.
- 텍스처 예산: 대부분 512px, 크게 보이는 것(책상 · 본체 · 모니터 · 키보드 · 벽 · 달력)만 1024px(`budget_textures`). `desk.glb` 약 1.9 MB(철 소품 포함, 철 소품 텍스처는 256px).
- 철 소품: 12월 `Season_Xmas` · 1월 `Season_NewYear` + `Calendar_Sheet_Jan`(1997년 1월). 코드가 방문자의 달로 켠다. `?season=xmas|newyear|off` 로 미리 보기.
- 자명종 바늘은 `Clock_Center` · `Clock_Front`(축)와 바늘별 `extras.rest`(구울 때 각도)로 실제 시각을 가리킨다.
- `cyber.glb`: `Guide_Root`(애니메이션 `Guide_Walk`, 재질 `Guide_Screen`) · `Cat_Root`(`Cat_Walk`) · `Floppy_Root` · `Disc_Root` · `Bldg_NN`(키 1, 바닥 가운데 원점). 읽는 곳은 `src/lib/three/cyberModels.ts`.

## 5. 사이트 크레딧

CC BY 표기는 `src/lib/content.ts` 의 `credits`(도움말 화면)에 있다.
