"""
HANSOONURI (한수누리) — 1990년대 중반 한국 가정용 PC 책상 3D 에셋 생성 스크립트
재현 명령:
    blender --background --python scripts/build_assets.py
프리뷰 렌더 포함:
    blender --background --python scripts/build_assets.py -- --render

산출물:
    - assets/blender/desk_scene.blend  (원본 Blender 파일)
    - static/models/desk.glb           (Draco + WebP 압축 glTF 2.0)
    - assets/previews/*.png            (--render 옵션 시 검수용 렌더)

치수 기준: docs/asset-references.md (1 Blender Unit = 1 Meter)
좌표계: Blender Z-up, 전면 = -Y (glTF Y-up 변환 시 전면 = +Z, 위 = +Y)
"""

from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

# =============================================================================
# 1. 실측 치수 상수 (docs/asset-references.md 기준, 단위: m)
# =============================================================================
# 책상
DESK_W = 1.280
DESK_H = 0.740
DESK_D = 0.720
DESK_TOP_T = 0.030
DESK_TOP_Z = DESK_H  # 상판 윗면 높이

# 데스크톱 본체 (Baby AT 가로형)
CASE_W = 0.420
CASE_H = 0.150
CASE_D = 0.400
CASE_POS = Vector((0.0, 0.080, DESK_TOP_Z))
CASE_TOP_Z = DESK_TOP_Z + CASE_H  # 0.890

# CRT 모니터 (15인치 4:3)
MON_W = 0.375
MON_H = 0.335       # 본체 높이 (받침 제외)
MON_STAND_H = 0.050 # 회전 받침 높이 (전체 0.385m)
MON_D = 0.405
SCREEN_W = 0.280
SCREEN_H = 0.210    # 정확히 4:3
MON_POS = Vector((0.0, 0.070, CASE_TOP_Z))

# 키보드 (101/106키 풀사이즈)
KB_W = 0.455
KB_H = 0.042
KB_D = 0.180
KB_POS = Vector((-0.040, -0.220, DESK_TOP_Z))

# 마우스 패드 & 볼 마우스
PAD_W = 0.220
PAD_H = 0.004
PAD_D = 0.185
PAD_POS = Vector((0.330, -0.220, DESK_TOP_Z))

MOUSE_W = 0.063
MOUSE_H = 0.038
MOUSE_D = 0.114
MOUSE_POS = Vector((0.330, -0.210, DESK_TOP_Z + PAD_H))

# 외장 모뎀 (1.15x Hero Prop 가독성 보정 적용)
MODEM_W = 0.190
MODEM_H = 0.041
MODEM_D = 0.132
MODEM_POS = Vector((0.360, 0.080, DESK_TOP_Z))
MODEM_ROT_Z = math.radians(-10.0)

# 스탠드
LAMP_BASE_R = 0.075
LAMP_POS = Vector((-0.490, 0.185, DESK_TOP_Z))

# 3.5인치 디스켓 (ANSI 표준) & 보관함
FLOPPY_W = 0.090
FLOPPY_H = 0.0035
FLOPPY_D = 0.094
FLOPPY_BOX_W = 0.105
FLOPPY_BOX_H = 0.105
FLOPPY_BOX_D = 0.135
FLOPPY_BOX_POS = Vector((-0.330, 0.165, DESK_TOP_Z))

# 머그컵
MUG_R = 0.041
MUG_H = 0.095
MUG_POS = Vector((-0.375, -0.215, DESK_TOP_Z))

# 벽면 기준
WALL_Y = 0.430

# =============================================================================
# 2. 경로 설정
# =============================================================================
SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
BLEND_OUT = PROJECT_ROOT / "assets" / "blender" / "desk_scene.blend"
GLB_OUT = PROJECT_ROOT / "static" / "models" / "desk.glb"
PREVIEW_DIR = PROJECT_ROOT / "assets" / "previews"


# =============================================================================
# 3. 초소형 픽셀 비트맵 폰트 (외부 폰트 의존성 없이 100% 재현 가능)
# =============================================================================
FONT_5X7: dict[str, list[str]] = {
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    "D": ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    "J": ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "01010", "01010", "00100"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    "g": ["00000", "01111", "10001", "10001", "01111", "00001", "01110"],
    "o": ["00000", "00000", "01110", "10001", "10001", "10001", "01110"],
    ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
    "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
    ">": ["10000", "01000", "00100", "00010", "00100", "01000", "10000"],
    "~": ["00000", "00000", "01001", "10110", "00000", "00000", "00000"],
    ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}

# 9x9 한글 픽셀 글리프 (메모지·라벨 전용)
FONT_KO_9X9: dict[str, list[str]] = {
    "밤": [
        "100010100",
        "100010100",
        "111110111",
        "100010100",
        "111110100",
        "000000000",
        "011111110",
        "010000010",
        "011111110",
    ],
    "시": [
        "001000010",
        "001000010",
        "010100010",
        "010100010",
        "100010010",
        "100010010",
        "000000010",
        "000000010",
        "000000010",
    ],
    "이": [
        "001100010",
        "010010010",
        "100001010",
        "100001010",
        "010010010",
        "001100010",
        "000000010",
        "000000010",
        "000000010",
    ],
    "후": [
        "000111000",
        "011111110",
        "000111000",
        "001000100",
        "000111000",
        "111111111",
        "000010000",
        "000010000",
        "000010000",
    ],
    "전": [
        "111110010",
        "001000010",
        "010101110",
        "100010010",
        "000000010",
        "010000000",
        "010000000",
        "011111110",
        "000000000",
    ],
    "다": [
        "111100100",
        "100000100",
        "100000111",
        "100000100",
        "100000100",
        "111100100",
        "000000100",
        "000000100",
        "000000000",
    ],
    "음": [
        "001110000",
        "010001000",
        "001110000",
        "000000000",
        "111111111",
        "000000000",
        "011111110",
        "010000010",
        "011111110",
    ],
    "백": [
        "100101010",
        "111101010",
        "100101110",
        "111101010",
        "000001010",
        "011111110",
        "000000010",
        "000000010",
        "000000010",
    ],
    "업": [
        "011000100",
        "100100100",
        "100101100",
        "011000100",
        "000000100",
        "010000010",
        "011111110",
        "010000010",
        "011111110",
    ],
    "통": [
        "011111100",
        "010000000",
        "011111100",
        "010000000",
        "011111100",
        "000100000",
        "111111111",
        "001111100",
        "001000100",
    ],
    "신": [
        "001000010",
        "010100010",
        "100010010",
        "000000010",
        "000000010",
        "010000000",
        "010000000",
        "011111110",
        "000000000",
    ],
    "자": [
        "111110100",
        "001000100",
        "010100111",
        "100010100",
        "000000100",
        "000000100",
        "000000100",
        "000000000",
        "000000000",
    ],
    "료": [
        "011111100",
        "000000100",
        "011111100",
        "010000000",
        "011111100",
        "001001000",
        "001001000",
        "111111111",
        "000000000",
    ],
}


def draw_text(
    buf: np.ndarray,
    text: str,
    x: int,
    y: int,
    color: tuple[float, float, float, float],
    scale: int = 2,
) -> None:
    """RGBA numpy 버퍼(위->아래 y 기준)에 픽셀 텍스트를 그린다."""
    h, w, _ = buf.shape
    cx = x
    for ch in text:
        if ch in FONT_KO_9X9:
            glyph = FONT_KO_9X9[ch]
            gw, gh = 9, 9
            y_off = -scale  # 한글이 영문과 베이스라인이 맞도록 보정
        else:
            glyph = FONT_5X7.get(ch, FONT_5X7.get(ch.upper(), FONT_5X7[" "]))
            gw, gh = 5, 7
            y_off = 0
        for r, row in enumerate(glyph):
            for c, bit in enumerate(row):
                if bit == "1":
                    y0 = y + y_off + r * scale
                    x0 = cx + c * scale
                    y1 = min(h, y0 + scale)
                    x1 = min(w, x0 + scale)
                    if y0 < h and x0 < w and y1 > 0 and x1 > 0:
                        buf[max(0, y0):y1, max(0, x0):x1] = color
        cx += (gw + 1) * scale


def buf_to_blender_image(name: str, rgba_top_down: np.ndarray) -> bpy.types.Image:
    """위->아래 기준 RGBA float32 [0..1] 배열을 Blender 이미지로 만들고 pack한다."""
    h, w, _ = rgba_top_down.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    # Blender 이미지는 아래->위 순서
    flipped = np.flipud(rgba_top_down).astype(np.float32)
    img.pixels.foreach_set(flipped.ravel())
    img.pack()
    return img


# =============================================================================
# 4. 절차적 텍스처 생성
# =============================================================================
def make_wood_image() -> bpy.types.Image:
    """월넛/체리톤 컴퓨터 책상 나무 무늬목 텍스처 (512x512)."""
    w, h = 512, 512
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # 결 방향: 가로
    u = xx / w
    v = yy / h
    wave = (
        np.sin(v * 58.0 + np.sin(u * 6.0) * 1.6) * 0.5
        + np.sin(v * 140.0 + u * 8.0) * 0.25
        + np.sin(v * 22.0 + np.cos(u * 3.0) * 2.0) * 0.25
    )
    rng = np.random.default_rng(42)
    fine = rng.normal(0.0, 0.04, (h, w)).astype(np.float32)
    grain = np.clip(0.5 + wave * 0.22 + fine, 0.0, 1.0)
    # 기본 #6A4731 ~ #4D3120
    r = 0.24 + grain * 0.22
    g = 0.14 + grain * 0.14
    b = 0.09 + grain * 0.09
    a = np.ones((h, w), dtype=np.float32)
    buf = np.stack([r, g, b, a], axis=-1)
    return buf_to_blender_image("Tex_WoodDesk", buf)


def make_wallpaper_image() -> bpy.types.Image:
    """90년대 밤의 방 은은한 세로 줄무늬 미드나잇 블루-그레이 벽지 (256x256)."""
    w, h = 256, 256
    xx = np.arange(w, dtype=np.float32)[None, :]
    stripe = ((xx // 16) % 2) * 0.022
    rng = np.random.default_rng(7)
    noise = rng.normal(0.0, 0.006, (h, w)).astype(np.float32)
    r = np.clip(0.085 + stripe + noise, 0.0, 1.0)
    g = np.clip(0.098 + stripe + noise, 0.0, 1.0)
    b = np.clip(0.165 + stripe * 1.4 + noise, 0.0, 1.0)
    a = np.ones((h, w), dtype=np.float32)
    return buf_to_blender_image("Tex_Wallpaper", np.stack([r, g, b, a], axis=-1))


def make_cork_image() -> bpy.types.Image:
    """코르크 보드 텍스처 (256x256)."""
    w, h = 256, 256
    rng = np.random.default_rng(99)
    base = rng.uniform(0.0, 1.0, (h // 2, w // 2)).astype(np.float32)
    base = np.repeat(np.repeat(base, 2, axis=0), 2, axis=1)
    speck = rng.uniform(-0.12, 0.12, (h, w)).astype(np.float32)
    val = np.clip(base * 0.6 + 0.2 + speck, 0.0, 1.0)
    r = 0.42 + val * 0.24
    g = 0.28 + val * 0.18
    b = 0.16 + val * 0.10
    a = np.ones((h, w), dtype=np.float32)
    return buf_to_blender_image("Tex_Cork", np.stack([r, g, b, a], axis=-1))


def make_sticky_note_image() -> bpy.types.Image:
    """모니터 베젤용 '01443 / 밤 11시 이후' 노란 메모지 (256x256)."""
    w, h = 256, 256
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = (0.95, 0.89, 0.36, 1.0)
    # 상단 접착부 약간 어둡게
    buf[:24, :] = (0.89, 0.82, 0.30, 1.0)
    # 테두리 미세 음영
    buf[-6:, :] *= 0.92
    ink = (0.12, 0.12, 0.16, 1.0)
    accent = (0.68, 0.14, 0.14, 1.0)
    draw_text(buf, "01443", 30, 62, ink, scale=6)
    # 밑줄
    buf[114:119, 28:226] = accent
    draw_text(buf, "밤 11시 이후", 22, 152, ink, scale=3)
    return buf_to_blender_image("Tex_StickyNote", buf)


def make_memo_image(name: str, bg: tuple[float, float, float], lines: list[tuple[str, int]]) -> bpy.types.Image:
    """코르크 보드용 메모지 텍스처 (256x256)."""
    w, h = 256, 256
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = (*bg, 1.0)
    buf[:16, :] = (bg[0] * 0.9, bg[1] * 0.9, bg[2] * 0.9, 1.0)
    ink = (0.13, 0.14, 0.18, 1.0)
    y = 48
    for text, scale in lines:
        draw_text(buf, text, 20, y, ink, scale=scale)
        y += 14 * scale + 18
    return buf_to_blender_image(name, buf)


def make_calendar_image() -> bpy.types.Image:
    """90년대풍 1996 / 12 벽걸이 달력 (256x320, 저작권 없는 기하 그래픽)."""
    w, h = 256, 320
    buf = np.ones((h, w, 4), dtype=np.float32)
    buf[:, :] = (0.93, 0.92, 0.87, 1.0)
    # 상단 기하 일러스트 배너 (90년대 미드나잇 블루 + 시안 격자)
    buf[0:108, :] = (0.07, 0.12, 0.34, 1.0)
    for gx in range(0, w, 16):
        buf[16:100, gx:gx + 1] = (0.20, 0.55, 0.72, 1.0)
    for gy in range(16, 104, 16):
        buf[gy:gy + 1, :] = (0.20, 0.55, 0.72, 1.0)
    draw_text(buf, "1996", 20, 26, (0.98, 0.95, 0.35, 1.0), scale=4)
    draw_text(buf, "12", 184, 26, (0.35, 0.95, 0.95, 1.0), scale=5)
    # 요일 바
    buf[118:136, 14:w - 14] = (0.18, 0.22, 0.32, 1.0)
    days = ["S", "M", "T", "W", "T", "F", "S"]
    for i, d in enumerate(days):
        col = (0.95, 0.35, 0.35, 1.0) if i == 0 else ((0.45, 0.72, 1.0, 1.0) if i == 6 else (0.95, 0.95, 0.95, 1.0))
        draw_text(buf, d, 22 + i * 32, 121, col, scale=2)
    # 날짜 격자 (1996년 12월 1일은 일요일)
    for day in range(1, 32):
        idx = day - 1
        row = idx // 7
        col_i = idx % 7
        dx = 18 + col_i * 32
        dy = 148 + row * 32
        col = (0.78, 0.16, 0.16, 1.0) if col_i == 0 else ((0.16, 0.30, 0.72, 1.0) if col_i == 6 else (0.16, 0.16, 0.20, 1.0))
        draw_text(buf, f"{day:2d}", dx, dy, col, scale=2)
    # 12월 9일에 빨간 테두리 표시
    yy = np.abs(np.arange(176, 198)[:, None] - 187) > 8
    xx = np.abs(np.arange(48, 76)[None, :] - 62) > 11
    mask = (yy | xx)[..., None]
    buf[176:198, 48:76] = np.where(mask, (0.85, 0.18, 0.18, 1.0), buf[176:198, 48:76])
    return buf_to_blender_image("Tex_Calendar", buf)


def make_floppy_label_image(name: str, label_text: str, stripe_col: tuple[float, float, float]) -> bpy.types.Image:
    """3.5인치 디스켓 흰 종이 라벨 텍스처 (256x192)."""
    w, h = 256, 192
    buf = np.ones((h, w, 4), dtype=np.float32)
    buf[:, :] = (0.92, 0.90, 0.85, 1.0)
    buf[0:28, :] = (*stripe_col, 1.0)
    # 노트 줄
    for ly in (72, 108, 144):
        buf[ly:ly + 2, 16:w - 16] = (0.68, 0.72, 0.78, 1.0)
    draw_text(buf, label_text, 24, 44, (0.12, 0.14, 0.22, 1.0), scale=3)
    return buf_to_blender_image(name, buf)


def make_notebook_page_image() -> bpy.types.Image:
    """스프링 노트 줄노트 텍스처 (256x256)."""
    w, h = 256, 256
    buf = np.ones((h, w, 4), dtype=np.float32)
    buf[:, :] = (0.94, 0.92, 0.86, 1.0)
    for ly in range(28, h - 12, 16):
        buf[ly:ly + 1, 14:w - 14] = (0.58, 0.72, 0.86, 1.0)
    buf[:, 32:34] = (0.85, 0.55, 0.55, 1.0)
    # 간단한 메모 흔적
    draw_text(buf, "01443", 44, 34, (0.20, 0.22, 0.30, 1.0), scale=2)
    draw_text(buf, "go WORK", 44, 66, (0.20, 0.22, 0.30, 1.0), scale=2)
    return buf_to_blender_image("Tex_NotebookPage", buf)


def make_turbo_display_image() -> bpy.types.Image:
    """Baby AT 전면 2자리 7-세그먼트 '66' 클럭 표시기 (128x64)."""
    w, h = 128, 64
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = (0.04, 0.05, 0.04, 1.0)
    draw_text(buf, "66", 26, 10, (0.25, 1.0, 0.35, 1.0), scale=6)
    return buf_to_blender_image("Tex_Turbo66", buf)


def make_crt_preview_screen_image() -> bpy.types.Image:
    """GLB 단독 확인 및 블렌더 프리뷰용 CRT 초기 화면 텍스처 (512x384).
    실제 웹 앱에서는 Three.js가 'Screen' 오브젝트에 라이브 CanvasTexture + CRT 셰이더를 입힌다.
    """
    w, h = 512, 384
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = (0.0, 0.0, 0.66, 1.0)  # #0000A8
    dim = (0.54, 0.55, 0.75, 1.0)
    hi = (1.0, 1.0, 0.33, 1.0)
    cyan = (0.33, 1.0, 1.0, 1.0)
    txt = (0.83, 0.84, 0.92, 1.0)
    black = (0.0, 0.0, 0.0, 1.0)

    draw_text(buf, "ATDT 01443", 28, 22, dim, scale=2)
    draw_text(buf, "CONNECT 14400/ARQ/V32BIS", 28, 42, dim, scale=2)
    # 타이틀 그림자 + 본문
    draw_text(buf, "HANSOONURI", 32, 78, black, scale=6)
    draw_text(buf, "HANSOONURI", 28, 74, hi, scale=6)
    # 시안 바
    buf[144:172, 28:484] = cyan
    draw_text(buf, "GO WORK", 40, 151, black, scale=2)
    # 목록 라인 암시
    for i in range(5):
        y = 190 + i * 24
        draw_text(buf, f"{5 - i}  PROJECT #{5 - i}", 40, y, txt, scale=2)
    buf[318:321, 28:484] = txt
    draw_text(buf, ">", 28, 336, cyan, scale=3)
    buf[336:356, 54:68] = hi
    # 주사선
    buf[::3, :, :3] *= 0.82
    return buf_to_blender_image("Tex_CRT_Preview", buf)


# =============================================================================
# 5. 머티리얼 헬퍼
# =============================================================================
def srgb_to_linear(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))

    def conv(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (conv(r), conv(g), conv(b), 1.0)


def make_mat(
    name: str,
    color_hex: str,
    roughness: float = 0.65,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb_to_linear(color_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission_hex and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = srgb_to_linear(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
    return mat


def make_textured_mat(
    name: str,
    image: bpy.types.Image,
    roughness: float = 0.65,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.location = (-320, 260)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_strength > 0:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


# =============================================================================
# 6. 메시 생성 헬퍼 (베벨 + 스무스 셰이딩)
# =============================================================================
def get_or_create_collection(name: str) -> bpy.types.Collection:
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj: bpy.types.Object, col_name: str, parent: bpy.types.Object | None = None) -> bpy.types.Object:
    col = get_or_create_collection(col_name)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def set_smooth_weighted(obj: bpy.types.Object) -> None:
    if obj.type != "MESH":
        return
    mesh = obj.data
    # Blender 5.x 호환: 폴리곤 단위 부드러운 셰이딩 + 모서리 각도 기반 분할
    n_polys = len(mesh.polygons)
    if n_polys > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * n_polys)


def add_bevel(obj: bpy.types.Object, width: float = 0.004, segments: int = 2) -> None:
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32.0)
    mod.harden_normals = False
    # glTF 내보내기 전 apply로 메시 통일
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def make_box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    col: str,
    bevel: float = 0.003,
    segments: int = 2,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    link_obj(obj, col, parent)

    # 자동 박스 UV 투영 (간단한 평면/박스 UV)
    assign_box_uv(mesh)
    if bevel > 0.0:
        add_bevel(obj, width=bevel, segments=segments)
    set_smooth_weighted(obj)
    return obj


def make_cylinder(
    name: str,
    radius1: float,
    radius2: float,
    depth: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    col: str,
    verts: int = 24,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.0,
    cap_ends: bool = True,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=verts,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    link_obj(obj, col, parent)
    if bevel > 0.0:
        add_bevel(obj, width=bevel, segments=2)
    set_smooth_weighted(obj)
    return obj


def make_plane(
    name: str,
    width: float,
    height: float,
    loc: tuple[float, float, float],
    mat: bpy.types.Material,
    col: str,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """정면(+Z 노멀, UV 0..1) 평면. -Y를 향하게 하려면 rot=(pi/2, 0, 0)."""
    mesh = bpy.data.meshes.new(name)
    hw, hh = width * 0.5, height * 0.5
    verts = [(-hw, -hh, 0.0), (hw, -hh, 0.0), (hw, hh, 0.0), (-hw, hh, 0.0)]
    faces = [(0, 1, 2, 3)]
    mesh.from_pydata(verts, [], faces)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop_idx, uv in enumerate(uvs):
        uv_layer.data[loop_idx].uv = uv
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    link_obj(obj, col, parent)
    return obj


def make_cable(
    name: str,
    points: list[tuple[float, float, float]],
    radius: float,
    mat: bpy.types.Material,
    col: str,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    curve_data = bpy.data.curves.new(name=name, type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 10
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 4

    spline = curve_data.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for idx, pt in enumerate(points):
        spline.points[idx].co = (pt[0], pt[1], pt[2], 1.0)
    spline.use_endpoint_u = True

    obj = bpy.data.objects.new(name, curve_data)
    obj.data.materials.append(mat)
    link_obj(obj, col, parent)

    # 커브를 메시로 변환해 glTF 호환성 확보
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.select_set(False)
    set_smooth_weighted(obj)
    return obj


def assign_box_uv(mesh: bpy.types.Mesh) -> None:
    """간단한 직교 박스 투영 UV를 부여한다."""
    uv_layer = mesh.uv_layers.new(name="UVMap")
    verts = mesh.vertices
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            co = verts[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv = (co.x + 0.5, co.y + 0.5)
            elif ay >= ax and ay >= az:
                uv = (co.x + 0.5, co.z + 0.5)
            else:
                uv = (co.y + 0.5, co.z + 0.5)
            uv_layer.data[li].uv = uv


def make_empty(name: str, loc: tuple[float, float, float], col: str) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    link_obj(obj, col)
    return obj


# =============================================================================
# 7. 소품별 빌더
# =============================================================================
def build_materials() -> dict[str, bpy.types.Material]:
    mats: dict[str, bpy.types.Material] = {}
    # 90년대 베이지 PC 팔레트 (docs/asset-references.md §1, 야간 조명 아래 따뜻한 황변 베이지 보정)
    mats["beige"] = make_mat("Mat_PC_Beige", "#D8CCA9", roughness=0.64)
    mats["beige_dark"] = make_mat("Mat_PC_BeigeDark", "#BCB092", roughness=0.70)
    mats["beige_chassis"] = make_mat("Mat_PC_Chassis", "#CEC3A4", roughness=0.54, metallic=0.10)
    mats["beige_warm"] = make_mat("Mat_PC_BeigeWarm", "#D2C39C", roughness=0.65)
    mats["gray_trim"] = make_mat("Mat_PC_GrayTrim", "#9B9586", roughness=0.70)
    mats["key_alpha"] = make_mat("Mat_Key_Alpha", "#E6E0CF", roughness=0.58)
    mats["key_mod"] = make_mat("Mat_Key_Mod", "#B7B09E", roughness=0.62)
    mats["dark_slot"] = make_mat("Mat_DarkSlot", "#1E1F25", roughness=0.75)
    mats["modem_body"] = make_mat("Mat_ModemBody", "#1F2026", roughness=0.55)
    mats["modem_face"] = make_mat("Mat_ModemFace", "#111218", roughness=0.22)
    mats["cable_beige"] = make_mat("Mat_CableBeige", "#BDB6A4", roughness=0.78)
    mats["cable_phone"] = make_mat("Mat_CablePhone", "#B5B2A8", roughness=0.75)
    mats["cable_dark"] = make_mat("Mat_CableDark", "#20222A", roughness=0.75)
    mats["pad_navy"] = make_mat("Mat_MousePad", "#1E2C58", roughness=0.92)
    mats["lamp_dark"] = make_mat("Mat_LampDark", "#282A32", roughness=0.42, metallic=0.35)
    mats["lamp_inner"] = make_mat("Mat_LampInner", "#FFE0B0", roughness=0.35, emission_hex="#FFC98A", emission_strength=2.2)
    mats["lamp_bulb"] = make_mat("Mat_LampBulb", "#FFF0D0", roughness=0.15, emission_hex="#FFE0A8", emission_strength=6.5)

    # LEDs
    mats["led_green"] = make_mat("Mat_LED_Green", "#4BFF5C", roughness=0.2, emission_hex="#4BFF5C", emission_strength=3.8)
    mats["led_amber"] = make_mat("Mat_LED_Amber", "#FFAE33", roughness=0.2, emission_hex="#FFAE33", emission_strength=3.2)
    mats["led_red"] = make_mat("Mat_LED_Red", "#FF3535", roughness=0.2, emission_hex="#FF3535", emission_strength=4.2)

    # 책상, 방, 소품
    mats["wood"] = make_textured_mat("Mat_WoodDesk", make_wood_image(), roughness=0.58)
    mats["wood_dark"] = make_mat("Mat_WoodDark", "#4E3322", roughness=0.66)
    mats["wall"] = make_textured_mat("Mat_Wallpaper", make_wallpaper_image(), roughness=0.92)
    mats["molding"] = make_mat("Mat_Molding", "#3B2920", roughness=0.65)
    mats["floor"] = make_mat("Mat_Floor", "#141520", roughness=0.85)
    mats["cork"] = make_textured_mat("Mat_Cork", make_cork_image(), roughness=0.92)
    mats["cork_frame"] = make_mat("Mat_CorkFrame", "#6A4830", roughness=0.62)

    # 디스켓 & 머그 & 문구
    mats["floppy_black"] = make_mat("Mat_FloppyBlack", "#1E1F24", roughness=0.52)
    mats["floppy_blue"] = make_mat("Mat_FloppyBlue", "#2649B2", roughness=0.52)
    mats["floppy_gray"] = make_mat("Mat_FloppyGray", "#C4BFAE", roughness=0.56)
    mats["metal_shutter"] = make_mat("Mat_MetalShutter", "#C8CCD2", roughness=0.28, metallic=0.88)
    mats["smoke_lid"] = make_mat("Mat_SmokeLid", "#3A3D48", roughness=0.18, alpha=0.42)
    mats["mug"] = make_mat("Mat_MugCeramic", "#DDDCE4", roughness=0.26)
    mats["coffee"] = make_mat("Mat_Coffee", "#2A1A10", roughness=0.14)
    mats["pen_cup"] = make_mat("Mat_PenCup", "#262B38", roughness=0.55)
    mats["pen_blue"] = make_mat("Mat_PenBlue", "#2850A8", roughness=0.42)
    mats["pen_red"] = make_mat("Mat_PenRed", "#B53030", roughness=0.42)
    mats["pen_yellow"] = make_mat("Mat_PenYellow", "#D8A534", roughness=0.55)
    mats["pin_red"] = make_mat("Mat_PinRed", "#D43B3B", roughness=0.35)
    mats["pin_blue"] = make_mat("Mat_PinBlue", "#3B7AD4", roughness=0.35)
    mats["pin_yellow"] = make_mat("Mat_PinYellow", "#E0BE38", roughness=0.35)
    mats["notebook_cover"] = make_mat("Mat_NotebookCover", "#2D3B56", roughness=0.72)

    # 텍스처 매핑 소품
    mats["sticky_note"] = make_textured_mat("Mat_StickyNote", make_sticky_note_image(), roughness=0.82)
    mats["memo_1"] = make_textured_mat(
        "Mat_Memo1",
        make_memo_image("Tex_Memo1", (0.95, 0.90, 0.50), [("ATDT 01443", 3), ("HANSOONURI", 3)]),
        roughness=0.85,
    )
    mats["memo_2"] = make_textured_mat(
        "Mat_Memo2",
        make_memo_image("Tex_Memo2", (0.72, 0.92, 0.88), [("go WORK", 3), ("go PROFILE", 3)]),
        roughness=0.85,
    )
    mats["memo_3"] = make_textured_mat(
        "Mat_Memo3",
        make_memo_image("Tex_Memo3", (0.96, 0.82, 0.82), [("P: 이전", 3), ("N: 다음", 3)]),
        roughness=0.85,
    )
    mats["calendar"] = make_textured_mat("Mat_Calendar", make_calendar_image(), roughness=0.80)
    mats["floppy_lbl_1"] = make_textured_mat(
        "Mat_FloppyLbl1",
        make_floppy_label_image("Tex_FloppyLbl1", "백업 #1", (0.20, 0.42, 0.78)),
        roughness=0.82,
    )
    mats["floppy_lbl_2"] = make_textured_mat(
        "Mat_FloppyLbl2",
        make_floppy_label_image("Tex_FloppyLbl2", "통신 #2", (0.78, 0.28, 0.24)),
        roughness=0.82,
    )
    mats["floppy_lbl_3"] = make_textured_mat(
        "Mat_FloppyLbl3",
        make_floppy_label_image("Tex_FloppyLbl3", "자료 #3", (0.22, 0.62, 0.36)),
        roughness=0.82,
    )
    mats["notebook_page"] = make_textured_mat("Mat_NotebookPage", make_notebook_page_image(), roughness=0.85)
    mats["turbo_66"] = make_textured_mat("Mat_Turbo66", make_turbo_display_image(), roughness=0.25, emission_strength=1.8)
    mats["crt_screen"] = make_textured_mat("Mat_CRT_Screen", make_crt_preview_screen_image(), roughness=0.18, emission_strength=1.45)
    # 화면은 자체 발광이 주가 되도록 베이스 반사율을 낮춰 진한 나우누리 블루(#0000A8) 유지
    crt_bsdf = mats["crt_screen"].node_tree.nodes.get("Principled BSDF")
    if crt_bsdf:
        crt_bsdf.inputs["Base Color"].default_value = (0.01, 0.01, 0.04, 1.0)
        for lnk in list(mats["crt_screen"].node_tree.links):
            if lnk.to_socket == crt_bsdf.inputs["Base Color"]:
                mats["crt_screen"].node_tree.links.remove(lnk)
    return mats


def build_room(mats: dict[str, bpy.types.Material]) -> None:
    col = "Room"
    # 바닥
    make_plane("Room_Floor", 4.8, 3.8, (0.0, -0.4, 0.0), mats["floor"], col)
    # 뒷벽 (-Y를 향함)
    make_plane("Room_Wall", 4.8, 2.8, (0.0, WALL_Y, 1.4), mats["wall"], col, rot=(math.pi / 2, 0.0, 0.0))
    # 바닥 걸레받이 몰딩 & 중간 몰딩
    make_box("Room_Baseboard", (4.8, 0.018, 0.090), (0.0, WALL_Y - 0.009, 0.045), mats["molding"], col, bevel=0.002)
    make_box("Room_ChairRail", (4.8, 0.014, 0.032), (0.0, WALL_Y - 0.007, 0.960), mats["molding"], col, bevel=0.002)


def build_desk(mats: dict[str, bpy.types.Material]) -> None:
    col = "Desk"
    root = make_empty("Desk_Root", (0.0, 0.0, 0.0), col)
    # 상판
    make_box(
        "Desk_Top",
        (DESK_W, DESK_D, DESK_TOP_T),
        (0.0, 0.0, DESK_TOP_Z - DESK_TOP_T * 0.5),
        mats["wood"],
        col,
        bevel=0.005,
        segments=3,
        parent=root,
    )
    # 좌측 패널 다리
    leg_h = DESK_H - DESK_TOP_T
    make_box(
        "Desk_Leg_Left",
        (0.030, DESK_D - 0.05, leg_h),
        (-DESK_W * 0.5 + 0.045, 0.01, leg_h * 0.5),
        mats["wood_dark"],
        col,
        bevel=0.003,
        parent=root,
    )
    # 우측 서랍장(2단, 90년대 학생/서재 컴퓨터 책상 형태)
    ped_w = 0.340
    ped_x = DESK_W * 0.5 - ped_w * 0.5 - 0.025
    make_box(
        "Desk_Pedestal",
        (ped_w, DESK_D - 0.08, leg_h - 0.04),
        (ped_x, 0.015, (leg_h - 0.04) * 0.5 + 0.04),
        mats["wood_dark"],
        col,
        bevel=0.004,
        parent=root,
    )
    # 서랍 앞판 2단 + 손잡이
    for i, dz in enumerate((0.52, 0.24)):
        dh = 0.16 if i == 0 else 0.34
        make_box(
            f"Desk_DrawerFront_{i}",
            (ped_w - 0.024, 0.020, dh),
            (ped_x, -DESK_D * 0.5 + 0.048, dz),
            mats["wood"],
            col,
            bevel=0.003,
            parent=root,
        )
        make_box(
            f"Desk_DrawerHandle_{i}",
            (0.095, 0.014, 0.014),
            (ped_x, -DESK_D * 0.5 + 0.033, dz + dh * 0.22),
            mats["dark_slot"],
            col,
            bevel=0.002,
            parent=root,
        )
    # 뒷면 가림판 (Modesty panel)
    make_box(
        "Desk_BackPanel",
        (DESK_W - ped_w - 0.09, 0.022, 0.42),
        (-ped_w * 0.5, DESK_D * 0.5 - 0.06, 0.48),
        mats["wood_dark"],
        col,
        bevel=0.002,
        parent=root,
    )
    # 우측 상판 배선 그로밋
    make_cylinder(
        "Desk_CableGrommet",
        0.026,
        0.026,
        0.004,
        (0.42, 0.28, DESK_TOP_Z + 0.001),
        mats["dark_slot"],
        col,
        verts=20,
        parent=root,
    )


def build_desktop_case(mats: dict[str, bpy.types.Material]) -> None:
    col = "DesktopCase"
    root = make_empty("DesktopCase_Root", tuple(CASE_POS), col)

    # 메인 철판 섀시 (상단/측면/후면)
    make_box(
        "Case_Chassis",
        (CASE_W, CASE_D - 0.022, CASE_H),
        (0.0, 0.011, CASE_H * 0.5),
        mats["beige_chassis"],
        col,
        bevel=0.004,
        segments=2,
        parent=root,
    )
    # 전면 플라스틱 베젤
    front_y = -CASE_D * 0.5 + 0.012
    make_box(
        "Case_FrontBezel",
        (CASE_W + 0.002, 0.024, CASE_H + 0.002),
        (0.0, front_y, CASE_H * 0.5),
        mats["beige"],
        col,
        bevel=0.005,
        segments=3,
        parent=root,
    )
    # 전면 장식 가로 홈(통풍 슬릿)
    for k in range(3):
        make_box(
            f"Case_FrontGroove_{k}",
            (0.145, 0.006, 0.005),
            (-0.115, -CASE_D * 0.5 - 0.001, 0.118 - k * 0.011),
            mats["gray_trim"],
            col,
            bevel=0.001,
            parent=root,
        )

    # 우측 5.25" CD-ROM 드라이브 베이 (148 x 42 mm)
    cd_x = 0.105
    cd_z = 0.106
    make_box("Case_CD_Bezel", (0.148, 0.008, 0.042), (cd_x, -CASE_D * 0.5 - 0.003, cd_z), mats["beige_dark"], col, bevel=0.002, parent=root)
    make_box("Case_CD_Tray", (0.130, 0.005, 0.018), (cd_x, -CASE_D * 0.5 - 0.006, cd_z + 0.006), mats["beige"], col, bevel=0.0015, parent=root)
    make_box("Case_CD_Eject", (0.018, 0.006, 0.007), (cd_x + 0.052, -CASE_D * 0.5 - 0.006, cd_z - 0.011), mats["gray_trim"], col, bevel=0.001, parent=root)
    make_box("Case_CD_LED", (0.008, 0.004, 0.004), (cd_x + 0.026, -CASE_D * 0.5 - 0.006, cd_z - 0.011), mats["led_green"], col, bevel=0.0, parent=root)

    # 우측 하단 3.5" 플로피 드라이브 (102 x 25.4 mm)
    fdd_x = 0.105
    fdd_z = 0.052
    make_box("Case_FDD_Bezel", (0.102, 0.008, 0.026), (fdd_x, -CASE_D * 0.5 - 0.003, fdd_z), mats["beige_dark"], col, bevel=0.002, parent=root)
    make_box("Case_FDD_Slot", (0.090, 0.006, 0.004), (fdd_x, -CASE_D * 0.5 - 0.006, fdd_z + 0.002), mats["dark_slot"], col, bevel=0.0, parent=root)
    make_box("Case_FDD_Notch", (0.018, 0.006, 0.009), (fdd_x, -CASE_D * 0.5 - 0.006, fdd_z - 0.001), mats["dark_slot"], col, bevel=0.0, parent=root)
    make_box("Case_FDD_Eject", (0.014, 0.007, 0.006), (fdd_x + 0.030, -CASE_D * 0.5 - 0.007, fdd_z - 0.007), mats["beige"], col, bevel=0.001, parent=root)

    # 좌측 컨트롤 클러스터 (전원, 터보, 리셋, LED, 7세그먼트 '66')
    # 전원 버튼 (큼직한 베이지 사각 푸시 스위치)
    make_box("Case_PowerBtnFrame", (0.028, 0.006, 0.028), (-0.168, -CASE_D * 0.5 - 0.002, 0.050), mats["gray_trim"], col, bevel=0.0015, parent=root)
    make_box("Case_PowerBtn", (0.020, 0.010, 0.020), (-0.168, -CASE_D * 0.5 - 0.006, 0.050), mats["beige_warm"], col, bevel=0.002, parent=root)
    # 터보 / 리셋 버튼
    make_box("Case_TurboBtn", (0.012, 0.008, 0.012), (-0.128, -CASE_D * 0.5 - 0.005, 0.058), mats["gray_trim"], col, bevel=0.0015, parent=root)
    make_box("Case_ResetBtn", (0.010, 0.007, 0.010), (-0.128, -CASE_D * 0.5 - 0.004, 0.041), mats["beige_dark"], col, bevel=0.0015, parent=root)
    # 7-세그먼트 '66' 클럭 표시기
    make_box("Case_TurboWindow", (0.032, 0.005, 0.020), (-0.088, -CASE_D * 0.5 - 0.002, 0.052), mats["dark_slot"], col, bevel=0.001, parent=root)
    make_plane("Case_TurboDisplay", 0.026, 0.014, (-0.088, -CASE_D * 0.5 - 0.005, 0.052), mats["turbo_66"], col, rot=(math.pi / 2, 0.0, 0.0), parent=root)
    # 전면 상태 LED (Power 녹색, HDD/Turbo 주황)
    make_box("Case_PowerLED", (0.007, 0.005, 0.007), (-0.054, -CASE_D * 0.5 - 0.004, 0.059), mats["led_green"], col, bevel=0.0, parent=root)
    make_box("Case_HDDLED", (0.007, 0.005, 0.007), (-0.054, -CASE_D * 0.5 - 0.004, 0.044), mats["led_amber"], col, bevel=0.0, parent=root)

    # 고무 받침대 4개 (미세 띄움 효과 방지용 2mm 높이)
    for sx in (-0.175, 0.175):
        for sy in (-0.155, 0.155):
            make_cylinder(f"Case_Foot_{sx:.2f}_{sy:.2f}", 0.014, 0.014, 0.004, (sx, sy, 0.002), mats["dark_slot"], col, verts=12, parent=root)


def build_curved_screen(
    center_y: float,
    center_z: float,
    mat: bpy.types.Material,
    col: str,
    parent: bpy.types.Object,
) -> bpy.types.Object:
    """살짝 볼록한 4:3 CRT 유리 메시 ('Screen' 고정 이름).
    전면이 -Y를 향하고, UV (0,0)=좌하단 ~ (1,1)=우상단.
    """
    nx, nz = 24, 18
    bulge = 0.011  # 중앙이 -Y(앞쪽)로 11mm 볼록

    mesh = bpy.data.meshes.new("Screen")
    verts: list[tuple[float, float, float]] = []
    uvs_per_vert: list[tuple[float, float]] = []

    for iz in range(nz + 1):
        v = iz / nz
        z_local = (v - 0.5) * SCREEN_H
        vn = (v - 0.5) * 2.0  # -1..1
        for ix in range(nx + 1):
            u = ix / nx
            x_local = (u - 0.5) * SCREEN_W
            un = (u - 0.5) * 2.0  # -1..1
            # 부드러운 쿠션형 CRT 곡면 (가장자리는 0에 수렴)
            pillow = (1.0 - 0.85 * un * un) * (1.0 - 0.85 * vn * vn)
            y_local = -bulge * max(0.0, pillow)
            verts.append((x_local, y_local, z_local))
            uvs_per_vert.append((u, v))

    faces: list[tuple[int, int, int, int]] = []
    stride = nx + 1
    for iz in range(nz):
        for ix in range(nx):
            a = iz * stride + ix
            b = a + 1
            c = a + stride + 1
            d = a + stride
            # -Y 노멀을 향하도록 와인딩 순서 지정 (a -> b -> c -> d 체크)
            # (b-a) = (+X, 0, 0), (d-a) = (0, 0, +Z) => (+X) x (+Z) = (0, -Y, 0)! 정확히 -Y!
            faces.append((a, b, c, d))

    mesh.from_pydata(verts, [], faces)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            uv_layer.data[li].uv = uvs_per_vert[vi]
    mesh.update()

    obj = bpy.data.objects.new("Screen", mesh)
    obj.location = (0.0, center_y, center_z)
    obj.data.materials.append(mat)
    link_obj(obj, col, parent)
    set_smooth_weighted(obj)
    return obj


def build_monitor(mats: dict[str, bpy.types.Material]) -> None:
    col = "Monitor"
    root = make_empty("Monitor_Root", tuple(MON_POS), col)

    # 1) 회전 받침 (Tilt-Swivel Stand)
    make_box("Monitor_StandBase", (0.240, 0.220, 0.022), (0.0, 0.015, 0.011), mats["beige_dark"], col, bevel=0.008, segments=3, parent=root)
    make_cylinder("Monitor_StandNeck", 0.068, 0.056, 0.032, (0.0, 0.010, 0.034), mats["beige_dark"], col, verts=24, bevel=0.003, parent=root)

    # 모니터 본체 중심 높이
    body_cz = MON_STAND_H + MON_H * 0.5  # 0.050 + 0.1675 = 0.2175 (월드 Z ≈ 1.1075)
    # 화면 중심은 하단 조절부 공간 때문에 약간 위쪽
    screen_cz = body_cz + 0.014
    front_face_y = -0.175

    # 2) 일체형 전면 베젤 + 전방 쉘 (이음새 없는 단일 사출 성형 프레임!)
    # 외곽: MON_W x MON_H, 내부 4:3 개구부: SCREEN_W x SCREEN_H (약간 안쪽으로 테이퍼)
    bezel_d = 0.040
    shell_d = 0.135
    y0 = front_face_y
    y1 = front_face_y + bezel_d
    y2 = front_face_y + shell_d

    ow, oh = MON_W * 0.5, MON_H * 0.5
    iw, ih = SCREEN_W * 0.5 + 0.004, SCREEN_H * 0.5 + 0.004
    iw_in, ih_in = SCREEN_W * 0.5 - 0.002, SCREEN_H * 0.5 - 0.002

    mesh_front = bpy.data.meshes.new("Monitor_FrontBezel")
    bm = bmesh.new()
    # 전면 외곽 링 (y0), 안쪽 개구부 앞링 (y0), 안쪽 개구부 뒷링 (y1), 후방 외곽 링 (y2)
    outer_f = [
        bm.verts.new((-ow, y0, body_cz - oh)),
        bm.verts.new((ow, y0, body_cz - oh)),
        bm.verts.new((ow, y0, body_cz + oh)),
        bm.verts.new((-ow, y0, body_cz + oh)),
    ]
    inner_f = [
        bm.verts.new((-iw, y0, screen_cz - ih)),
        bm.verts.new((iw, y0, screen_cz - ih)),
        bm.verts.new((iw, y0, screen_cz + ih)),
        bm.verts.new((-iw, y0, screen_cz + ih)),
    ]
    inner_b = [
        bm.verts.new((-iw_in, y1, screen_cz - ih_in)),
        bm.verts.new((iw_in, y1, screen_cz - ih_in)),
        bm.verts.new((iw_in, y1, screen_cz + ih_in)),
        bm.verts.new((-iw_in, y1, screen_cz + ih_in)),
    ]
    outer_b = [
        bm.verts.new((-ow, y2, body_cz - oh)),
        bm.verts.new((ow, y2, body_cz - oh)),
        bm.verts.new((ow, y2, body_cz + oh)),
        bm.verts.new((-ow, y2, body_cz + oh)),
    ]
    for i in range(4):
        j = (i + 1) % 4
        # 전면 베젤 테두리 면 (outer_f <-> inner_f)
        bm.faces.new((outer_f[i], outer_f[j], inner_f[j], inner_f[i]))
        # 안쪽 경사 베젤 벽면 (inner_f -> inner_b)
        bm.faces.new((inner_f[i], inner_f[j], inner_b[j], inner_b[i]))
        # 바깥쪽 하우징 측면 (outer_f -> outer_b)
        bm.faces.new((outer_f[j], outer_f[i], outer_b[i], outer_b[j]))
    # 내부 뒤막음 + 외곽 뒷면 닫기
    bm.faces.new(inner_b)
    bm.faces.new(list(reversed(outer_b)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh_front)
    bm.free()

    front_obj = bpy.data.objects.new("Monitor_FrontBezel", mesh_front)
    front_obj.data.materials.append(mats["beige"])
    link_obj(front_obj, col, root)
    add_bevel(front_obj, width=0.009, segments=3)
    set_smooth_weighted(front_obj)

    # 안쪽 어두운 테두리 링 (유리와 베젤 사이 미세 틈새 차광)
    make_box("Monitor_InnerMask", (SCREEN_W + 0.008, 0.010, SCREEN_H + 0.008), (0.0, front_face_y + 0.032, screen_cz), mats["dark_slot"], col, bevel=0.001, parent=root)

    # 3) 2단 테이퍼드 후면 몸통 (뒤로 갈수록 좁아지는 브라운관 특징)
    mesh_rear = bpy.data.meshes.new("Monitor_RearHousing")
    bm = bmesh.new()
    # 단면 3개 (앞 -> 중간 -> 뒤)
    sections = [
        (front_face_y + 0.135, MON_W * 0.47, MON_H * 0.47, body_cz),
        (front_face_y + 0.275, MON_W * 0.38, MON_H * 0.38, body_cz + 0.008),
        (front_face_y + MON_D, MON_W * 0.25, MON_H * 0.25, body_cz + 0.015),
    ]
    rings = []
    for y_pos, hw, hh, cz in sections:
        v0 = bm.verts.new((-hw, y_pos, cz - hh))
        v1 = bm.verts.new((hw, y_pos, cz - hh))
        v2 = bm.verts.new((hw, y_pos, cz + hh))
        v3 = bm.verts.new((-hw, y_pos, cz + hh))
        rings.append((v0, v1, v2, v3))
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(4):
            jn = (j + 1) % 4
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm.faces.new(rings[-1])  # 뒷면 닫기
    bm.faces.new(list(reversed(rings[0])))  # 앞면 닫기
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh_rear)
    bm.free()
    rear_obj = bpy.data.objects.new("Monitor_RearHousing", mesh_rear)
    rear_obj.data.materials.append(mats["beige_dark"])
    link_obj(rear_obj, col, root)
    add_bevel(rear_obj, width=0.012, segments=3)
    set_smooth_weighted(rear_obj)

    # 후면 상단 방열 슬릿
    for s in range(6):
        make_box(
            f"Monitor_Vent_{s}",
            (0.180, 0.008, 0.005),
            (0.0, front_face_y + 0.155 + s * 0.020, body_cz + MON_H * 0.435 - s * 0.004),
            mats["dark_slot"],
            col,
            bevel=0.0,
            rot=(-0.18, 0.0, 0.0),
            parent=root,
        )

    # 4) 볼록한 4:3 CRT 유리 ('Screen' 고정 이름!)
    build_curved_screen(front_face_y + 0.022, screen_cz, mats["crt_screen"], col, root)

    # 5) 하단 조절 다이얼 + 전원 버튼 + 전원 LED
    chin_z = body_cz - MON_H * 0.5 + 0.028
    # 우측 전원 버튼 + 녹색 LED
    make_box("Monitor_PowerBtn", (0.018, 0.010, 0.014), (0.140, front_face_y - 0.002, chin_z), mats["beige_warm"], col, bevel=0.002, parent=root)
    make_box("Monitor_PowerLED", (0.007, 0.006, 0.005), (0.118, front_face_y - 0.001, chin_z), mats["led_green"], col, bevel=0.0, parent=root)
    # 밝기/명암/수평 조절 다이얼 3개
    for idx, dx in enumerate((0.050, 0.072, 0.094)):
        make_cylinder(
            f"Monitor_Dial_{idx}",
            0.006,
            0.0055,
            0.008,
            (dx, front_face_y - 0.002, chin_z),
            mats["gray_trim"],
            col,
            verts=14,
            rot=(math.pi / 2, 0.0, 0.0),
            parent=root,
        )

    # 6) 좌측 하단 접속번호 '01443' 노란 메모지 (살짝 기울이고 하단 살짝 말림)
    note_mesh = bpy.data.meshes.new("Monitor_StickyNote")
    nw, nh = 0.056, 0.056
    # 2x3 그리드로 하단이 약간 들린(말린) 메모지 표현
    nverts = [
        (-nw * 0.5, -0.004, -nh * 0.5),
        (nw * 0.5, -0.005, -nh * 0.5),
        (-nw * 0.5, -0.001, 0.0),
        (nw * 0.5, -0.001, 0.0),
        (-nw * 0.5, 0.0, nh * 0.5),
        (nw * 0.5, 0.0, nh * 0.5),
    ]
    nfaces = [(0, 1, 3, 2), (2, 3, 5, 4)]
    nuvs = [(0.0, 0.0), (1.0, 0.0), (0.0, 0.5), (1.0, 0.5), (0.0, 1.0), (1.0, 1.0)]
    note_mesh.from_pydata(nverts, [], nfaces)
    uv_l = note_mesh.uv_layers.new(name="UVMap")
    for poly in note_mesh.polygons:
        for li in poly.loop_indices:
            uv_l.data[li].uv = nuvs[note_mesh.loops[li].vertex_index]
    note_mesh.update()
    note_obj = bpy.data.objects.new("Monitor_StickyNote", note_mesh)
    note_obj.location = (-0.125, front_face_y - 0.0025, chin_z + 0.006)
    note_obj.rotation_euler = (0.0, math.radians(-5.0), 0.0)
    note_obj.data.materials.append(mats["sticky_note"])
    link_obj(note_obj, col, root)
    set_smooth_weighted(note_obj)


def build_keyboard(mats: dict[str, bpy.types.Material]) -> None:
    col = "Keyboard"
    root = make_empty("Keyboard_Root", tuple(KB_POS), col)

    # 두꺼운 웨지형 경사 하우징 (뒤 42mm -> 앞 20mm)
    mesh = bpy.data.meshes.new("Keyboard_Body")
    bm = bmesh.new()
    hw, hd = KB_W * 0.5, KB_D * 0.5
    v_flb = bm.verts.new((-hw, -hd, 0.0))
    v_frb = bm.verts.new((hw, -hd, 0.0))
    v_brb = bm.verts.new((hw, hd, 0.0))
    v_blb = bm.verts.new((-hw, hd, 0.0))
    v_flt = bm.verts.new((-hw, -hd, 0.018))
    v_frt = bm.verts.new((hw, -hd, 0.018))
    v_brt = bm.verts.new((hw, hd, KB_H))
    v_blt = bm.verts.new((-hw, hd, KB_H))
    bm.faces.new((v_flb, v_blb, v_brb, v_frb))
    bm.faces.new((v_flt, v_frt, v_brt, v_blt))
    bm.faces.new((v_flb, v_frb, v_frt, v_flt))
    bm.faces.new((v_blb, v_blt, v_brt, v_brb))
    bm.faces.new((v_flb, v_flt, v_blt, v_blb))
    bm.faces.new((v_frb, v_brb, v_brt, v_frt))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    body = bpy.data.objects.new("Keyboard_Body", mesh)
    body.data.materials.append(mats["beige_dark"])
    link_obj(body, col, root)
    add_bevel(body, width=0.004, segments=2)
    set_smooth_weighted(body)

    # 경사각 (약 7.6도)
    slope = math.atan2(KB_H - 0.018, KB_D)

    def top_z_at(y: float) -> float:
        t = (y + hd) / KB_D
        return 0.018 + t * (KB_H - 0.018)

    # 키캡들을 하나의 합쳐진 bmesh 2개(문자키 / 기능키)로 생성 -> 드로우콜 최소화 + 입체 키캡 디테일!
    bm_alpha = bmesh.new()
    bm_mod = bmesh.new()

    def add_keycap(target_bm: bmesh.types.BMesh, cx: float, cy: float, kw: float, kd: float, kh: float = 0.0085) -> None:
        cz = top_z_at(cy) + kh * 0.45
        rot_m = Matrix.Rotation(slope, 4, "X")
        trans_m = Matrix.Translation((cx, cy, cz)) @ rot_m
        # 상단이 살짝 좁은 사다리꼴 키캡
        res = bmesh.ops.create_cube(target_bm, size=1.0)
        for v in res["verts"]:
            taper = 0.80 if v.co.z > 0 else 1.0
            v.co.x *= kw * taper
            v.co.y *= kd * taper
            v.co.z *= kh
            v.co = trans_m @ v.co

    # 1) 펑션키 줄 (y = +0.064)
    fy = 0.064
    add_keycap(bm_mod, -0.202, fy, 0.015, 0.014)  # Esc
    for grp in range(3):
        t_bm = bm_mod if grp == 1 else bm_alpha
        gx0 = -0.168 + grp * 0.082
        for k in range(4):
            add_keycap(t_bm, gx0 + k * 0.0175, fy, 0.015, 0.014)

    # 2) 메인 알파 블록 (5행, x: -0.205 .. +0.055)
    row_ys = (0.036, 0.017, -0.002, -0.021, -0.040)
    for r_idx, ry in enumerate(row_ys):
        if r_idx < 4:
            # 좌/우 모디파이어 + 중앙 문자키
            left_w = (0.015, 0.024, 0.028, 0.036)[r_idx]
            right_w = (0.032, 0.024, 0.034, 0.042)[r_idx]
            add_keycap(bm_mod, -0.208 + left_w * 0.5, ry, left_w - 0.002, 0.0155)
            add_keycap(bm_mod, 0.054 - right_w * 0.5, ry, right_w - 0.002, 0.0155)
            x_start = -0.208 + left_w + 0.009
            x_end = 0.054 - right_w - 0.009
            n_keys = max(1, int((x_end - x_start) / 0.0175) + 1)
            step = (x_end - x_start) / max(1, n_keys - 1)
            for k in range(n_keys):
                add_keycap(bm_alpha, x_start + k * step, ry, 0.015, 0.0155)
        else:
            # 하단 줄: Ctrl, Alt, Spacebar, 한/영, Alt, Ctrl
            add_keycap(bm_mod, -0.194, ry, 0.026, 0.0155)
            add_keycap(bm_mod, -0.158, ry, 0.024, 0.0155)
            add_keycap(bm_alpha, -0.075, ry, 0.118, 0.0155)  # Spacebar
            add_keycap(bm_mod, 0.002, ry, 0.024, 0.0155)
            add_keycap(bm_mod, 0.038, ry, 0.026, 0.0155)

    # 3) 네비게이션 + 역T 방향키 블록
    for ry in (0.036, 0.017):
        for kx in (0.076, 0.094, 0.112):
            add_keycap(bm_mod, kx, ry, 0.015, 0.015)
    add_keycap(bm_mod, 0.094, -0.021, 0.015, 0.015)  # Up
    for kx in (0.076, 0.094, 0.112):
        add_keycap(bm_mod, kx, -0.040, 0.015, 0.015)  # Left/Down/Right

    # 4) 우측 넘패드 블록
    for ry in row_ys:
        for idx, kx in enumerate((0.140, 0.158, 0.176, 0.194)):
            t_bm = bm_mod if (ry == row_ys[0] or idx == 3) else bm_alpha
            add_keycap(t_bm, kx, ry, 0.015, 0.015)

    for mesh_name, target_bm, mat in (
        ("Keyboard_Keys_Alpha", bm_alpha, mats["key_alpha"]),
        ("Keyboard_Keys_Mod", bm_mod, mats["key_mod"]),
    ):
        m = bpy.data.meshes.new(mesh_name)
        target_bm.to_mesh(m)
        target_bm.free()
        o = bpy.data.objects.new(mesh_name, m)
        o.data.materials.append(mat)
        link_obj(o, col, root)

    # 우측 상단 상태 LED 플레이트 + 3개 LED (Num Lock 점등)
    led_y = 0.066
    led_z = top_z_at(led_y) + 0.001
    make_box("Keyboard_LEDPlate", (0.054, 0.016, 0.003), (0.168, led_y, led_z), mats["dark_slot"], col, bevel=0.001, rot=(slope, 0.0, 0.0), parent=root)
    for idx, lx in enumerate((0.152, 0.168, 0.184)):
        m = mats["led_green"] if idx == 0 else mats["gray_trim"]
        make_box(f"Keyboard_LED_{idx}", (0.006, 0.004, 0.003), (lx, led_y, led_z + 0.0015), m, col, bevel=0.0, rot=(slope, 0.0, 0.0), parent=root)

    # 키보드 케이블 (뒤쪽에서 본체 뒤로 곡선)
    make_cable(
        "Keyboard_Cable",
        [
            (0.02, 0.088, 0.020),
            (0.02, 0.145, 0.012),
            (-0.08, 0.185, 0.008),
            (-0.14, 0.420, 0.008),
        ],
        radius=0.0035,
        mat=mats["cable_beige"],
        col=col,
        parent=root,
    )


def build_mouse_and_pad(mats: dict[str, bpy.types.Material]) -> None:
    col = "Mouse"
    # 마우스 패드
    make_box(
        "MousePad",
        (PAD_W, PAD_D, PAD_H),
        (PAD_POS.x, PAD_POS.y, PAD_POS.z + PAD_H * 0.5),
        mats["pad_navy"],
        col,
        bevel=0.0018,
        segments=2,
    )

    # 90년대 2버튼 볼 마우스 (둥글고 묵직한 비누/비둘기 실루엣)
    root = make_empty("Mouse_Root", tuple(MOUSE_POS), col)
    mesh = bpy.data.meshes.new("Mouse_Body")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1.0)
    for v in bm.verts:
        # 바닥 평평하게 자르고 비대칭 90년대 마우스 곡선 성형
        z = max(0.0, v.co.z)
        x = v.co.x * (MOUSE_W * 0.5)
        y = v.co.y * (MOUSE_D * 0.5)
        # 앞쪽(버튼부, +y)이 약간 낮고 뒤쪽(손바닥, -y)이 볼록함
        profile = 1.0 - 0.25 * max(0.0, v.co.y)
        z_scaled = (z ** 0.72) * MOUSE_H * profile
        v.co = Vector((x, y, z_scaled))
    bm.to_mesh(mesh)
    bm.free()

    mouse_obj = bpy.data.objects.new("Mouse_Body", mesh)
    mouse_obj.data.materials.append(mats["beige"])
    link_obj(mouse_obj, col, root)
    set_smooth_weighted(mouse_obj)

    # 2버튼 경계선 (세로 홈 + 가로 홈)
    make_box("Mouse_BtnSeamV", (0.0025, 0.044, 0.003), (0.0, 0.028, MOUSE_H * 0.77), mats["gray_trim"], col, bevel=0.0, rot=(-0.25, 0.0, 0.0), parent=root)
    make_box("Mouse_BtnSeamH", (MOUSE_W * 0.84, 0.0025, 0.003), (0.0, 0.006, MOUSE_H * 0.90), mats["gray_trim"], col, bevel=0.0, parent=root)

    # 마우스 선 (본체와 모뎀 사이 틈새 x≈0.235로 우회해 모뎀과 간섭 없이 뒤로 이어짐)
    make_cable(
        "Mouse_Cable",
        [
            (0.0, MOUSE_D * 0.48, 0.009),
            (-0.025, 0.115, 0.004),
            (-0.095, 0.195, 0.003),
            (-0.095, 0.365, 0.003),
            (-0.135, 0.480, 0.004),
        ],
        radius=0.0024,
        mat=mats["cable_beige"],
        col=col,
        parent=root,
    )


def build_modem(mats: dict[str, bpy.types.Material]) -> None:
    col = "Modem"
    root = make_empty("Modem_Root", tuple(MODEM_POS), col)
    root.rotation_euler = (0.0, 0.0, MODEM_ROT_Z)

    # 납작한 차콜 블랙 상자 본체
    make_box("Modem_Body", (MODEM_W, MODEM_D, MODEM_H), (0.0, 0.0, MODEM_H * 0.5), mats["modem_body"], col, bevel=0.005, segments=3, parent=root)
    # 상단 방열 홈 (슬릿 5개)
    for s in range(5):
        make_box(f"Modem_Vent_{s}", (0.120, 0.004, 0.002), (0.0, -0.025 + s * 0.015, MODEM_H + 0.0005), mats["modem_face"], col, bevel=0.0, parent=root)

    # 전면 유광 다크 스모크 LED 베젤
    face_y = -MODEM_D * 0.5 - 0.001
    make_box("Modem_Faceplate", (MODEM_W - 0.016, 0.006, MODEM_H - 0.010), (0.0, face_y, MODEM_H * 0.5), mats["modem_face"], col, bevel=0.0015, parent=root)

    # 개별 점멸 가능한 적색 상태 LED 7개 (ModemLED_0 ~ ModemLED_6)
    led_count = 7
    span = MODEM_W - 0.056
    for i in range(led_count):
        lx = -span * 0.5 + (span / (led_count - 1)) * i
        # 각 LED마다 독립 머티리얼 복제 -> Three.js에서 emissive 개별 제어 가능!
        led_mat = mats["led_red"].copy()
        led_mat.name = f"Mat_ModemLED_{i}"
        make_box(
            f"ModemLED_{i}",
            (0.008, 0.004, 0.006),
            (lx, face_y - 0.003, MODEM_H * 0.53),
            led_mat,
            col,
            bevel=0.0008,
            segments=1,
            parent=root,
        )

    # 모뎀 뒷면 -> 벽면 RJ-11 전화선 잭으로 이어지는 아이보리 전화선 (월드 좌표로 생성)
    world_rear = MODEM_POS + Euler((0.0, 0.0, MODEM_ROT_Z)).to_matrix() @ Vector((0.03, MODEM_D * 0.5, 0.016))
    make_cable(
        "Modem_PhoneCable",
        [
            tuple(world_rear),
            (world_rear.x + 0.04, 0.25, DESK_TOP_Z + 0.012),
            (0.45, 0.34, DESK_TOP_Z + 0.025),
            (0.47, 0.38, DESK_TOP_Z + 0.090),
            (0.47, WALL_Y - 0.014, 0.855),
        ],
        radius=0.0022,
        mat=mats["cable_phone"],
        col=col,
    )
    # 시리얼 케이블 (모뎀 뒤 -> 본체 뒤)
    world_ser = MODEM_POS + Euler((0.0, 0.0, MODEM_ROT_Z)).to_matrix() @ Vector((-0.03, MODEM_D * 0.5, 0.016))
    make_cable(
        "Modem_SerialCable",
        [
            tuple(world_ser),
            (world_ser.x - 0.03, 0.26, DESK_TOP_Z + 0.012),
            (0.24, 0.31, DESK_TOP_Z + 0.018),
            (0.14, 0.29, DESK_TOP_Z + 0.045),
        ],
        radius=0.0038,
        mat=mats["cable_dark"],
        col=col,
    )


def build_desk_lamp(mats: dict[str, bpy.types.Material]) -> None:
    col = "DeskLamp"
    root = make_empty("DeskLamp_Root", tuple(LAMP_POS), col)

    # 원형 묵직한 베이스 + 전원 스위치
    make_cylinder("DeskLamp_Base", LAMP_BASE_R, LAMP_BASE_R * 0.88, 0.026, (0.0, 0.0, 0.013), mats["lamp_dark"], col, verts=28, bevel=0.004, parent=root)
    make_box("DeskLamp_Switch", (0.016, 0.010, 0.008), (0.028, -0.042, 0.028), mats["pin_red"], col, bevel=0.001, parent=root)

    # 관절 암 (하단 암 -> 관절 -> 상단 암)
    p0 = Vector((0.0, 0.0, 0.026))
    p1 = Vector((-0.045, 0.045, 0.255))
    p2 = Vector((0.115, -0.075, 0.425))

    def add_arm_seg(name: str, a: Vector, b: Vector, r: float) -> None:
        diff = b - a
        mid = (a + b) * 0.5
        quat = diff.normalized().to_track_quat("Z", "Y")
        make_cylinder(name, r, r, diff.length, tuple(mid), mats["lamp_dark"], col, verts=14, rot=tuple(quat.to_euler()), parent=root)

    add_arm_seg("DeskLamp_ArmLower", p0, p1, 0.0085)
    make_cylinder("DeskLamp_Joint", 0.015, 0.015, 0.026, tuple(p1), mats["lamp_dark"], col, verts=16, rot=(0.0, math.pi / 2, 0.4), bevel=0.002, parent=root)
    add_arm_seg("DeskLamp_ArmUpper", p1, p2, 0.0075)

    # 원뿔형 갓 (책상 좌측/키보드 쪽으로 기울어짐)
    aim_target = Vector((0.26, -0.26, 0.0))  # root 로컬 기준 조준점
    aim_dir = (aim_target - p2).normalized()
    shade_quat = (-aim_dir).to_track_quat("Z", "Y")
    shade_rot = tuple(shade_quat.to_euler())
    shade_center = p2 + aim_dir * 0.052

    # 갓 바깥 (다크 메탈) + 안쪽 (따뜻한 반사면) + 목 캡
    make_cylinder("DeskLamp_ShadeNeck", 0.022, 0.026, 0.036, tuple(p2 + aim_dir * 0.005), mats["lamp_dark"], col, verts=20, rot=shade_rot, bevel=0.003, parent=root)
    make_cylinder("DeskLamp_ShadeOuter", 0.076, 0.025, 0.105, tuple(shade_center), mats["lamp_dark"], col, verts=28, rot=shade_rot, cap_ends=False, parent=root)
    make_cylinder("DeskLamp_ShadeInner", 0.073, 0.023, 0.100, tuple(shade_center + aim_dir * 0.002), mats["lamp_inner"], col, verts=24, rot=shade_rot, cap_ends=False, parent=root)

    # 발광 백열전구 (DeskLamp_Bulb)
    bulb_mesh = bpy.data.meshes.new("DeskLamp_Bulb")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=12, radius=0.024)
    bm.to_mesh(bulb_mesh)
    bm.free()
    bulb = bpy.data.objects.new("DeskLamp_Bulb", bulb_mesh)
    bulb.location = tuple(p2 + aim_dir * 0.056)
    bulb.data.materials.append(mats["lamp_bulb"])
    link_obj(bulb, col, root)
    set_smooth_weighted(bulb)


def make_single_floppy(
    name: str,
    loc: tuple[float, float, float],
    rot: tuple[float, float, float],
    body_mat: bpy.types.Material,
    label_mat: bpy.types.Material | None,
    mats: dict[str, bpy.types.Material],
    col: str,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """3.5인치 디스켓 (90 x 3.5 x 94 mm, 45도 우상단 모따기 + 은색 금속 셔터 + 종이 라벨)."""
    root = make_empty(name, loc, col)
    root.rotation_euler = rot
    if parent is not None:
        root.parent = parent

    # 우상단 45도 모따기 본체
    hw, hd, hh = FLOPPY_W * 0.5, FLOPPY_D * 0.5, FLOPPY_H * 0.5
    cham = 0.007
    mesh = bpy.data.meshes.new(f"{name}_Shell")
    bm = bmesh.new()
    pts_2d = [
        (-hw, -hd),
        (hw, -hd),
        (hw, hd - cham),
        (hw - cham, hd),
        (-hw, hd),
    ]
    bot = [bm.verts.new((x, y, -hh)) for x, y in pts_2d]
    top = [bm.verts.new((x, y, hh)) for x, y in pts_2d]
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    n = len(pts_2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    shell = bpy.data.objects.new(f"{name}_Shell", mesh)
    shell.data.materials.append(body_mat)
    link_obj(shell, col, root)
    add_bevel(shell, width=0.0006, segments=1)

    # 은색 금속 슬라이딩 셔터 (상단 +Y 쪽)
    make_box(f"{name}_Shutter", (0.044, 0.032, FLOPPY_H + 0.0008), (-0.006, hd - 0.017, 0.0), mats["metal_shutter"], col, bevel=0.0004, segments=1, parent=root)
    # 셔터 읽기 슬롯
    make_box(f"{name}_ShutterSlot", (0.011, 0.022, FLOPPY_H + 0.0011), (0.006, hd - 0.017, 0.0), mats["dark_slot"], col, bevel=0.0, parent=root)

    # 종이 라벨 (하단 -Y 쪽)
    if label_mat is not None:
        make_plane(f"{name}_Label", 0.068, 0.048, (0.0, -hd + 0.029, hh + 0.0004), label_mat, col, parent=root)
    return root


def build_floppies_and_box(mats: dict[str, bpy.types.Material]) -> None:
    col = "Floppies"

    # 1) 디스켓 보관함 (베이지 하단 + 반투명 스모크 뚜껑 약간 열림 + 내부 디스켓 5장)
    box_root = make_empty("FloppyBox_Root", tuple(FLOPPY_BOX_POS), col)
    box_root.rotation_euler = (0.0, 0.0, math.radians(14.0))

    bw, bd, bh = FLOPPY_BOX_W, FLOPPY_BOX_D, 0.056
    t = 0.004
    make_box("FloppyBox_Floor", (bw, bd, t), (0.0, 0.0, t * 0.5), mats["beige_dark"], col, bevel=0.001, parent=box_root)
    make_box("FloppyBox_Left", (t, bd, bh), (-bw * 0.5 + t * 0.5, 0.0, bh * 0.5), mats["beige_dark"], col, bevel=0.0015, parent=box_root)
    make_box("FloppyBox_Right", (t, bd, bh), (bw * 0.5 - t * 0.5, 0.0, bh * 0.5), mats["beige_dark"], col, bevel=0.0015, parent=box_root)
    make_box("FloppyBox_Front", (bw, t, bh), (0.0, -bd * 0.5 + t * 0.5, bh * 0.5), mats["beige_dark"], col, bevel=0.0015, parent=box_root)
    make_box("FloppyBox_Back", (bw, t, bh), (0.0, bd * 0.5 - t * 0.5, bh * 0.5), mats["beige_dark"], col, bevel=0.0015, parent=box_root)

    # 보관함 안에 세워진 디스켓 5장
    box_colors = [mats["floppy_black"], mats["floppy_blue"], mats["floppy_gray"], mats["floppy_black"], mats["floppy_blue"]]
    for i, fmat in enumerate(box_colors):
        fy = -0.044 + i * 0.017
        make_single_floppy(
            f"FloppyInBox_{i}",
            (0.0, fy, 0.050),
            (math.radians(82.0), 0.0, 0.0),
            fmat,
            None,
            mats,
            col,
            parent=box_root,
        )

    # 반투명 스모크 그레이 힌지 뚜껑 (뒤쪽 축 기준 28도 열림)
    lid_pivot = make_empty("FloppyBox_LidPivot", (0.0, bd * 0.5, bh), col)
    lid_pivot.parent = box_root
    lid_pivot.rotation_euler = (math.radians(-28.0), 0.0, 0.0)
    lh = 0.048
    make_box("FloppyBox_LidTop", (bw, bd, t), (0.0, -bd * 0.5, lh), mats["smoke_lid"], col, bevel=0.002, parent=lid_pivot)
    make_box("FloppyBox_LidL", (t, bd, lh), (-bw * 0.5 + t * 0.5, -bd * 0.5, lh * 0.5), mats["smoke_lid"], col, bevel=0.001, parent=lid_pivot)
    make_box("FloppyBox_LidR", (t, bd, lh), (bw * 0.5 - t * 0.5, -bd * 0.5, lh * 0.5), mats["smoke_lid"], col, bevel=0.001, parent=lid_pivot)
    make_box("FloppyBox_LidF", (bw, t, lh), (0.0, -bd + t * 0.5, lh * 0.5), mats["smoke_lid"], col, bevel=0.001, parent=lid_pivot)

    # 2) 책상 좌측에 비스듬히 쌓인 3.5인치 디스켓 3장
    loose_specs = [
        ("Floppy_0", (-0.465, -0.045, DESK_TOP_Z + FLOPPY_H * 0.5), math.radians(-8.0), mats["floppy_black"], mats["floppy_lbl_1"]),
        ("Floppy_1", (-0.455, -0.038, DESK_TOP_Z + FLOPPY_H * 1.55), math.radians(14.0), mats["floppy_blue"], mats["floppy_lbl_2"]),
        ("Floppy_2", (-0.462, -0.048, DESK_TOP_Z + FLOPPY_H * 2.60), math.radians(-22.0), mats["floppy_gray"], mats["floppy_lbl_3"]),
    ]
    for name, loc, rz, bmat, lmat in loose_specs:
        make_single_floppy(name, loc, (0.0, 0.0, rz), bmat, lmat, mats, col)


def build_mug(mats: dict[str, bpy.types.Material]) -> None:
    col = "Mug"
    root = make_empty("Mug_Root", tuple(MUG_POS), col)
    root.rotation_euler = (0.0, 0.0, math.radians(-28.0))

    # 속이 빈 도자기 머그컵 (선반/링 회전 프로파일)
    mesh = bpy.data.meshes.new("Mug_Body")
    bm = bmesh.new()
    segs = 28
    # (radius, z) 단면 프로파일 (바닥 중앙 -> 외벽 -> 림 -> 내벽 -> 내부 바닥)
    profile = [
        (0.0, 0.0),
        (MUG_R * 0.90, 0.0),
        (MUG_R * 0.96, 0.006),
        (MUG_R, MUG_H - 0.005),
        (MUG_R * 0.97, MUG_H),
        (MUG_R * 0.87, MUG_H),
        (MUG_R * 0.85, MUG_H - 0.006),
        (MUG_R * 0.83, 0.012),
        (0.0, 0.012),
    ]
    rings = []
    for r, z in profile:
        if r == 0.0:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            ring = []
            for i in range(segs):
                ang = (2.0 * math.pi * i) / segs
                ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
            rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        if len(r0) == 1:
            c = r0[0]
            for i in range(segs):
                bm.faces.new((c, r1[(i + 1) % segs], r1[i]))
        elif len(r1) == 1:
            c = r1[0]
            for i in range(segs):
                bm.faces.new((r0[i], r0[(i + 1) % segs], c))
        else:
            for i in range(segs):
                j = (i + 1) % segs
                bm.faces.new((r0[i], r0[j], r1[j], r1[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    body = bpy.data.objects.new("Mug_Body", mesh)
    body.data.materials.append(mats["mug"])
    link_obj(body, col, root)
    set_smooth_weighted(body)

    # C자형 손잡이
    make_cable(
        "Mug_Handle",
        [
            (-MUG_R + 0.003, 0.0, MUG_H * 0.74),
            (-MUG_R - 0.024, 0.0, MUG_H * 0.72),
            (-MUG_R - 0.028, 0.0, MUG_H * 0.48),
            (-MUG_R - 0.022, 0.0, MUG_H * 0.24),
            (-MUG_R + 0.003, 0.0, MUG_H * 0.24),
        ],
        radius=0.0065,
        mat=mats["mug"],
        col=col,
        parent=root,
    )

    # 내부 커피 액면
    make_cylinder("Mug_Coffee", MUG_R * 0.84, MUG_R * 0.84, 0.004, (0.0, 0.0, MUG_H * 0.78), mats["coffee"], col, verts=24, parent=root)


def build_stationery(mats: dict[str, bpy.types.Material]) -> None:
    """연필꽂이(볼펜 3자루) + 펼쳐진 스프링 노트 (docs/decisions.md #7)."""
    col = "Stationery"

    # 1) 연필꽂이 (책상 우측 뒤)
    cup_root = make_empty("PenHolder_Root", (0.535, 0.195, DESK_TOP_Z), col)
    make_cylinder("PenHolder_Cup", 0.035, 0.037, 0.092, (0.0, 0.0, 0.046), mats["pen_cup"], col, verts=20, bevel=0.002, parent=cup_root)
    make_cylinder("PenHolder_Inside", 0.031, 0.031, 0.004, (0.0, 0.0, 0.091), mats["dark_slot"], col, verts=20, parent=cup_root)
    pen_specs = [
        ("Pen_Blue", (-0.008, 0.006, 0.095), (0.14, -0.18, 0.0), mats["pen_blue"]),
        ("Pen_Red", (0.010, -0.005, 0.098), (-0.12, 0.16, 0.2), mats["pen_red"]),
        ("Pen_Yellow", (0.002, 0.010, 0.090), (0.18, 0.08, -0.3), mats["pen_yellow"]),
    ]
    for pname, ploc, prot, pmat in pen_specs:
        make_cylinder(pname, 0.004, 0.0035, 0.135, ploc, pmat, col, verts=10, rot=prot, parent=cup_root)

    # 2) 스프링 노트 (책상 우측 중간)
    nb_root = make_empty("Notebook_Root", (0.545, -0.055, DESK_TOP_Z), col)
    nb_root.rotation_euler = (0.0, 0.0, math.radians(-12.0))
    nw, nd, nh = 0.135, 0.185, 0.009
    make_box("Notebook_Cover", (nw, nd, 0.003), (0.0, 0.0, 0.0015), mats["notebook_cover"], col, bevel=0.001, parent=nb_root)
    make_box("Notebook_Pages", (nw - 0.006, nd - 0.006, nh - 0.003), (0.001, 0.0, 0.003 + (nh - 0.003) * 0.5), mats["key_alpha"], col, bevel=0.0005, parent=nb_root)
    make_plane("Notebook_TopPage", nw - 0.008, nd - 0.008, (0.001, 0.0, nh + 0.0003), mats["notebook_page"], col, parent=nb_root)
    # 좌측 금속 스프링 링
    for r in range(9):
        ry = -nd * 0.42 + r * (nd * 0.84 / 8)
        make_cylinder(f"Notebook_Ring_{r}", 0.005, 0.005, 0.003, (-nw * 0.5, ry, nh * 0.6), mats["metal_shutter"], col, verts=10, rot=(math.pi / 2, 0.0, 0.0), parent=nb_root)


def build_wall_props(mats: dict[str, bpy.types.Material]) -> None:
    """뒷벽 코르크 메모보드(메모지 3장), 90년대 달력(1996/12), 전화선 잭(RJ-11)."""
    col = "WallProps"

    # 1) 뒷벽 코르크 메모보드 (좌측 상단)
    cb_root = make_empty("Corkboard_Root", (-0.380, WALL_Y - 0.012, 1.320), col)
    cb_w, cb_h = 0.440, 0.300
    make_plane("Corkboard_Surface", cb_w - 0.024, cb_h - 0.024, (0.0, -0.005, 0.0), mats["cork"], col, rot=(math.pi / 2, 0.0, 0.0), parent=cb_root)
    # 나무 액자 프레임 4면
    ft, fd = 0.018, 0.018
    make_box("Corkboard_FrameT", (cb_w, fd, ft), (0.0, 0.0, cb_h * 0.5 - ft * 0.5), mats["cork_frame"], col, bevel=0.002, parent=cb_root)
    make_box("Corkboard_FrameB", (cb_w, fd, ft), (0.0, 0.0, -cb_h * 0.5 + ft * 0.5), mats["cork_frame"], col, bevel=0.002, parent=cb_root)
    make_box("Corkboard_FrameL", (ft, fd, cb_h), (-cb_w * 0.5 + ft * 0.5, 0.0, 0.0), mats["cork_frame"], col, bevel=0.002, parent=cb_root)
    make_box("Corkboard_FrameR", (ft, fd, cb_h), (cb_w * 0.5 - ft * 0.5, 0.0, 0.0), mats["cork_frame"], col, bevel=0.002, parent=cb_root)

    # 메모지 3장 + 압정
    memo_specs = [
        ("Wall_Memo_1", (-0.115, -0.008, 0.032), (math.pi / 2, math.radians(4.0), 0.0), mats["memo_1"], mats["pin_red"]),
        ("Wall_Memo_2", (0.015, -0.0085, -0.022), (math.pi / 2, math.radians(-3.5), 0.0), mats["memo_2"], mats["pin_blue"]),
        ("Wall_Memo_3", (0.125, -0.008, 0.025), (math.pi / 2, math.radians(5.0), 0.0), mats["memo_3"], mats["pin_yellow"]),
    ]
    for mname, mloc, mrot, mmat, pmat in memo_specs:
        make_plane(mname, 0.115, 0.115, mloc, mmat, col, rot=mrot, parent=cb_root)
        make_cylinder(f"{mname}_Pin", 0.0055, 0.0035, 0.008, (mloc[0], mloc[1] - 0.004, mloc[2] + 0.044), pmat, col, verts=12, rot=(math.pi / 2, 0.0, 0.0), parent=cb_root)

    # 2) 90년대 벽걸이 달력 (1996 / 12, 우측 상단)
    cal_root = make_empty("Calendar_Root", (0.425, WALL_Y - 0.008, 1.335), col)
    make_box("Calendar_Backing", (0.240, 0.005, 0.300), (0.0, 0.002, 0.0), mats["key_alpha"], col, bevel=0.001, parent=cal_root)
    make_plane("Calendar_Sheet", 0.236, 0.296, (0.0, -0.0012, 0.0), mats["calendar"], col, rot=(math.pi / 2, 0.0, 0.0), parent=cal_root)
    make_box("Calendar_TopBar", (0.244, 0.010, 0.012), (0.0, -0.001, 0.152), mats["dark_slot"], col, bevel=0.002, parent=cal_root)

    # 3) 벽면 RJ-11 전화선 잭 (모뎀 뒤쪽 벽)
    jack_root = make_empty("PhoneJack_Root", (0.470, WALL_Y - 0.006, 0.855), col)
    make_box("PhoneJack_Plate", (0.068, 0.010, 0.108), (0.0, 0.0, 0.0), mats["beige"], col, bevel=0.002, parent=jack_root)
    make_box("PhoneJack_Port", (0.016, 0.008, 0.016), (0.0, -0.004, 0.0), mats["dark_slot"], col, bevel=0.0, parent=jack_root)


# =============================================================================
# 8. 프리뷰 렌더링 (검수용 야간 조명 / 측면 / 클로즈업 샷)
# =============================================================================
def setup_preview_lighting_and_render() -> None:
    """검수용 프리뷰 이미지를 렌더링한다 (GLB에는 조명·카메라 미포함)."""
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene

    # 월드 배경 (깊은 밤)
    world = bpy.data.worlds.new("NightWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = srgb_to_linear("#080A18")
        bg.inputs["Strength"].default_value = 0.55

    light_col = get_or_create_collection("_PreviewRig")

    # 1) 좌측 스탠드 따뜻한 백열 스포트라이트 (~2750K)
    lamp_data = bpy.data.lights.new("Preview_DeskLampSpot", type="SPOT")
    lamp_data.color = (1.0, 0.72, 0.42)
    lamp_data.energy = 75.0
    lamp_data.spot_size = math.radians(82.0)
    lamp_data.spot_blend = 0.55
    lamp_data.shadow_soft_size = 0.08
    lamp_obj = bpy.data.objects.new("Preview_DeskLampSpot", lamp_data)
    lamp_obj.location = (-0.36, 0.09, 1.12)
    aim = Vector((-0.18, -0.15, DESK_TOP_Z)) - lamp_obj.location
    lamp_obj.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    light_col.objects.link(lamp_obj)

    # 2) 중앙 CRT 파란 인광빛 (화면 앞쪽에서 책상/키보드 방향으로만 비추어 화면 자체 백화 방지)
    crt_data = bpy.data.lights.new("Preview_CRTGlow", type="AREA")
    crt_data.shape = "RECTANGLE"
    crt_data.size = SCREEN_W * 0.9
    crt_data.size_y = SCREEN_H * 0.9
    crt_data.color = (0.18, 0.34, 1.0)
    crt_data.energy = 10.0
    crt_obj = bpy.data.objects.new("Preview_CRTGlow", crt_data)
    crt_obj.location = (0.0, -0.18, 1.12)
    crt_obj.rotation_euler = (math.radians(-90.0), 0.0, 0.0)  # -Y(카메라/키보드 쪽)으로 발산
    light_col.objects.link(crt_obj)

    # 3) 은은한 밤 방 보조 Fill Light (실루엣 가독성 확보)
    fill_data = bpy.data.lights.new("Preview_NightFill", type="AREA")
    fill_data.size = 1.8
    fill_data.color = (0.55, 0.62, 0.88)
    fill_data.energy = 12.0
    fill_obj = bpy.data.objects.new("Preview_NightFill", fill_data)
    fill_obj.location = (0.80, -1.25, 1.85)
    fill_aim = Vector((0.0, 0.05, 1.0)) - fill_obj.location
    fill_obj.rotation_euler = fill_aim.to_track_quat("-Z", "Y").to_euler()
    light_col.objects.link(fill_obj)

    # 카메라
    cam_data = bpy.data.cameras.new("Preview_Camera")
    cam_data.lens = 35.0
    cam_obj = bpy.data.objects.new("Preview_Camera", cam_data)
    light_col.objects.link(cam_obj)
    scene.camera = cam_obj

    # Cycles CPU (헤드리스 환경 안정성 최고, 48 samples + denoiser)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    shots = [
        ("01_desk_hero.png", (0.28, -1.52, 1.38), (0.0, 0.04, 1.02), 34.0),
        ("02_desk_angle_left.png", (-0.82, -0.98, 1.36), (0.05, 0.04, 0.96), 35.0),
        ("03_monitor_modem_closeup.png", (0.30, -0.82, 1.08), (0.14, 0.05, 0.94), 38.0),
    ]
    for filename, cam_pos, target, lens in shots:
        cam_data.lens = lens
        cam_obj.location = cam_pos
        direction = Vector(target) - Vector(cam_pos)
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(PREVIEW_DIR / filename)
        bpy.ops.render.render(write_still=True)

    # 프리뷰 리그 제거 (혹시 이후 저장 시 오염 방지)
    bpy.data.collections.remove(light_col)


# =============================================================================
# 9. 메인 빌드 파이프라인
# =============================================================================
def build_all() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)

    mats = build_materials()
    build_room(mats)
    build_desk(mats)
    build_desktop_case(mats)
    build_monitor(mats)
    build_keyboard(mats)
    build_mouse_and_pad(mats)
    build_modem(mats)
    build_desk_lamp(mats)
    build_floppies_and_box(mats)
    build_mug(mats)
    build_stationery(mats)
    build_wall_props(mats)

    # 통계 출력
    total_verts = sum(len(o.data.vertices) for o in bpy.data.objects if o.type == "MESH")
    total_polys = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    print(f"[HANSOONURI] Built {len(bpy.data.objects)} objects | {total_verts:,} verts | {total_polys:,} polys")
    assert "Screen" in bpy.data.objects, "필수 오브젝트 'Screen'이 없습니다!"

    # 1) .blend 원본 저장
    BLEND_OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT))
    print(f"[HANSOONURI] Saved Blender source: {BLEND_OUT}")

    # 2) Draco + WebP 압축 GLB 내보내기
    GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(GLB_OUT),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_cameras=False,
        export_lights=False,
    )
    glb_kb = GLB_OUT.stat().st_size / 1024.0
    print(f"[HANSOONURI] Exported GLB: {GLB_OUT} ({glb_kb:.1f} KB)")

    # 3) --render 플래그가 있으면 프리뷰 이미지 렌더링
    if "--render" in sys.argv:
        print("[HANSOONURI] Rendering preview shots...")
        setup_preview_lighting_and_render()
        print(f"[HANSOONURI] Previews saved to: {PREVIEW_DIR}")


if __name__ == "__main__":
    build_all()
