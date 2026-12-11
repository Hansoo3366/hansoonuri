"""
책상 장면의 글씨 텍스처(메모 · 포스트잇 · 달력 · 연하장 · 디스켓 라벨)를 만든다.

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


def calendar(year: int = 1996, month: int = 12, name_en: str = 'DECEMBER', first: int = 0,
			 circle: int = 9, note: str = '접속!', out: str = 'calendar_1996_12') -> None:
	"""달력 한 장. first: 1일의 요일(0=일). circle 날에 빨간 동그라미 + 손글씨 메모."""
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
	g.text((48, 60), str(year), font=head, fill=(244, 232, 170))
	g.text((w - 48, 30), str(month), font=mon, fill=(255, 255, 255), anchor='ra')
	g.text((50, 222), name_en, font=dayf, fill=(150, 176, 232))
	# 요일
	days = ['일', '월', '화', '수', '목', '금', '토']
	cw = (w - 60) / 7
	for i, t in enumerate(days):
		col = RED if i == 0 else (40, 74, 170) if i == 6 else (60, 60, 70)
		g.text((30 + cw * i + cw / 2, 350), t, font=dayf, fill=col, anchor='mm')
	g.line((30, 390, w - 30, 390), fill=(120, 120, 130), width=3)
	for d in range(1, 32):
		r, c = divmod(d - 1 + first, 7)
		x = 30 + cw * c + cw / 2
		y = 450 + r * 108
		col = RED if c == 0 or (month == 1 and d == 1) else (40, 74, 170) if c == 6 else (40, 40, 48)
		g.text((x, y), str(d), font=numf, fill=col, anchor='mm')
		if d == circle:
			g.ellipse((x - 50, y - 46, x + 50, y + 46), outline=RED, width=7)
	# 손글씨 메모: 마지막 줄 빈칸에, 빈칸이 없으면(1일이 늦은 달) 군청 띠 위에 흰 펜으로
	if (31 + first) % 7 and (31 + first) % 7 <= 4:
		img = ink(img, lambda g2: g2.text((470, 860), note, font=pen, fill=RED), blur=0.5)
	else:
		ImageDraw.Draw(img).text((w - 52, 262), note, font=ImageFont.truetype(PEN, 64), fill=(255, 236, 160), anchor='rm')
	img.save(OUT / f'{out}.png')


def new_year_card() -> None:
	"""1997년 연하장 속지: 붉은 테두리 + 근하신년 + 손글씨 인사."""
	w, h = 760, 440
	img = paper((w, h), (250, 247, 240), (500, 300))
	g = ImageDraw.Draw(img)
	g.rectangle((14, 14, w - 14, h - 14), outline=(178, 40, 36), width=6)
	g.rectangle((26, 26, w - 26, h - 26), outline=(204, 160, 60), width=2)
	g.text((w / 2, 120), '근하신년', font=ImageFont.truetype(GOTHIC_K, 104), fill=(178, 40, 36), anchor='mm')
	g.text((w / 2, 210), '1997 정축년 · 소띠 해', font=ImageFont.truetype(GOTHIC_B, 40), fill=(150, 112, 40), anchor='mm')
	f = ImageFont.truetype(PEN, 66)
	ink(img, lambda g2: (g2.text((w / 2, 300), '새해 복 많이 받으세요!', font=f, fill=INK, anchor='mm'),
						g2.text((w - 70, 372), '- 한수 -', font=f, fill=INK, anchor='rm'))).save(OUT / 'new_year_card.png')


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
	calendar(1997, 1, 'JANUARY', first=3, circle=1, note='새해 첫 접속', out='calendar_1997_01')
	new_year_card()
	floppy_label('floppy_1', '백업 #1', (52, 104, 200))
	floppy_label('floppy_2', '통신 #2', (200, 70, 60))
	floppy_label('floppy_3', '자료 #3', (56, 156, 92))
	floppy_face()
	print('textures ->', OUT)


if __name__ == '__main__':
	main()
