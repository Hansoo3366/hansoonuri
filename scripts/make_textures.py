"""
책상 장면의 글씨 텍스처(메모 · 포스트잇 · 달력 · 디스켓 라벨)를 만든다.

실제 종이 스캔 텍스처(ambientCG Paper001, CC0) 위에 OFL 폰트로 글씨를 얹는다.
- 손글씨: 나눔손글씨 펜(Nanum Pen Script, OFL)
- 인쇄체: Gothic A1 (OFL)
결과는 assets/build/tex/*.png 로 나오고, scripts/build_scene.py 가 읽어 GLB 에 넣는다.

    python3 scripts/make_textures.py
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
VENDOR = ROOT / 'assets' / 'vendor'
OUT = ROOT / 'assets' / 'build' / 'tex'
PAPER = VENDOR / 'ambientcg' / 'Paper001' / 'Paper001_2K-JPG_Color.jpg'
PEN = str(VENDOR / 'fonts' / 'NanumPenScript-Regular.ttf')
GOTHIC_B = str(VENDOR / 'fonts' / 'GothicA1-Bold.ttf')
GOTHIC_K = str(VENDOR / 'fonts' / 'GothicA1-Black.ttf')

INK = (34, 38, 64)
RED = (178, 40, 36)


def paper(size: tuple[int, int], tint: tuple[int, int, int], crop: tuple[int, int] = (0, 0)) -> Image.Image:
	"""종이 스캔을 잘라 색을 곱한다."""
	src = Image.open(PAPER).convert('RGB')
	w, h = size
	if w > src.width or h > src.height:
		src = src.resize((max(w, src.width), max(h, src.height)))
	x = min(crop[0], src.width - w)
	y = min(crop[1], src.height - h)
	base = src.crop((x, y, x + w, y + h))
	return ImageChops.multiply(base, Image.new('RGB', size, tint))


def ink(img: Image.Image, draw_fn, blur: float = 0.6, alpha: float = 0.9) -> Image.Image:
	"""글씨를 따로 그려 살짝 번지게 한 뒤 종이에 곱한다(잉크가 종이결을 따라 먹은 느낌)."""
	layer = Image.new('RGB', img.size, (255, 255, 255))
	draw_fn(ImageDraw.Draw(layer))
	if blur:
		layer = layer.filter(ImageFilter.GaussianBlur(blur))
	mixed = ImageChops.multiply(img, layer)
	return Image.blend(img, mixed, alpha)


def memo(name: str, tint, lines: list[str], size=512, crop=(0, 0), rot=0.0) -> None:
	img = paper((size, size), tint, crop)
	f = ImageFont.truetype(PEN, int(size * 0.2))

	def d(g: ImageDraw.ImageDraw) -> None:
		y = size * 0.2
		for t in lines:
			g.text((size * 0.1, y), t, font=f, fill=INK)
			y += size * 0.26

	img = ink(img, d)
	if rot:
		img = img.rotate(rot, resample=Image.BICUBIC, fillcolor=tint)
	img.save(OUT / f'{name}.png')


def sticky_01443() -> None:
	size = 512
	img = paper((size, size), (250, 228, 120), (600, 300))
	big = ImageFont.truetype(PEN, 190)
	small = ImageFont.truetype(PEN, 110)

	def d(g: ImageDraw.ImageDraw) -> None:
		g.text((56, 70), '01443', font=big, fill=INK)
		g.line((60, 270, 440, 262), fill=RED, width=9)
		g.text((70, 300), '밤 11시 이후', font=small, fill=INK)

	ink(img, d).save(OUT / 'sticky_01443.png')


def calendar() -> None:
	"""1996년 12월 달력(12월 1일 일요일). 9일에 빨간 동그라미."""
	w, h = 768, 960
	img = paper((w, h), (246, 243, 234), (200, 100))
	head = ImageFont.truetype(GOTHIC_K, 150)
	mon = ImageFont.truetype(GOTHIC_K, 190)
	dayf = ImageFont.truetype(GOTHIC_B, 46)
	numf = ImageFont.truetype(GOTHIC_B, 58)
	pen = ImageFont.truetype(PEN, 80)
	g = ImageDraw.Draw(img)
	# 상단: 군청 띠 + 연도 · 월
	g.rectangle((0, 0, w, 300), fill=(26, 44, 104))
	g.text((48, 60), '1996', font=head, fill=(244, 232, 170))
	g.text((w - 48, 30), '12', font=mon, fill=(255, 255, 255), anchor='ra')
	g.text((50, 222), 'DECEMBER', font=dayf, fill=(150, 176, 232))
	# 요일
	days = ['일', '월', '화', '수', '목', '금', '토']
	cw = (w - 60) / 7
	for i, t in enumerate(days):
		col = RED if i == 0 else (40, 74, 170) if i == 6 else (60, 60, 70)
		g.text((30 + cw * i + cw / 2, 350), t, font=dayf, fill=col, anchor='mm')
	g.line((30, 390, w - 30, 390), fill=(120, 120, 130), width=3)
	for d in range(1, 32):
		r, c = divmod(d - 1, 7)
		x = 30 + cw * c + cw / 2
		y = 450 + r * 108
		col = RED if c == 0 else (40, 74, 170) if c == 6 else (40, 40, 48)
		g.text((x, y), str(d), font=numf, fill=col, anchor='mm')
		if d == 9:
			g.ellipse((x - 50, y - 46, x + 50, y + 46), outline=RED, width=7)
	# 손글씨 메모
	img = ink(img, lambda g2: g2.text((470, 860), '접속!', font=pen, fill=RED), blur=0.5)
	img.save(OUT / 'calendar_1996_12.png')


def floppy_label(name: str, text: str, stripe) -> None:
	"""디스켓 라벨(가로가 긴 흰 종이 + 위쪽 색 띠 + 손글씨)."""
	w, h = 512, 384
	img = paper((w, h), (244, 242, 236), (900, 900))
	g = ImageDraw.Draw(img)
	g.rectangle((0, 0, w, 56), fill=stripe)
	for y in (170, 250, 330):
		g.line((24, y, w - 24, y), fill=(160, 176, 204), width=3)
	f = ImageFont.truetype(PEN, 130)
	ink(img, lambda g2: g2.text((40, 90), text, font=f, fill=INK)).save(OUT / f'{name}.png')


def floppy_face() -> None:
	"""사이버 공간의 떠돌이 디스켓 라벨: 매직으로 그린 얼굴."""
	w, h = 512, 384
	img = paper((w, h), (244, 242, 236), (300, 500))
	g = ImageDraw.Draw(img)
	g.rectangle((0, 0, w, 56), fill=(214, 60, 168))
	f = ImageFont.truetype(PEN, 64)

	def d(g2: ImageDraw.ImageDraw) -> None:
		for cx in (170, 342):
			g2.ellipse((cx - 26, 150, cx + 26, 222), fill=INK)
			g2.ellipse((cx - 8, 162, cx + 6, 180), fill=(250, 250, 250))
		g2.arc((206, 196, 306, 270), 20, 160, fill=RED, width=9)
		g2.text((350, 300), '떠돌이', font=f, fill=INK)

	ink(img, d).save(OUT / 'floppy_face.png')


def main() -> None:
	OUT.mkdir(parents=True, exist_ok=True)
	memo('memo_1', (250, 232, 140), ['ATDT 01443', 'HANSOONURI'], crop=(100, 100), rot=-2)
	memo('memo_2', (196, 236, 226), ['go WORK', 'go PROFILE'], crop=(700, 200), rot=1.5)
	memo('memo_3', (248, 210, 210), ['P: 이전', 'N: 다음'], crop=(300, 900), rot=-1)
	sticky_01443()
	calendar()
	floppy_label('floppy_1', '백업 #1', (52, 104, 200))
	floppy_label('floppy_2', '통신 #2', (200, 70, 60))
	floppy_label('floppy_3', '자료 #3', (56, 156, 92))
	floppy_face()
	print('textures ->', OUT)


if __name__ == '__main__':
	main()
