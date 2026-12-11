"""
책상 장면 조립: 받은 3D 에셋(Poly Haven CC0 · Sketchfab CC-BY · ambientCG CC0)을 배치해
static/models/desk.glb 를 만든다. 원본은 assets/vendor/ (출처는 docs/assets.md).

    python3 scripts/make_textures.py          # 메모 · 달력 · 라벨 글씨 텍스처
    blender -b --python scripts/build_scene.py [-- --render]

좌표: Blender Z-up, 앞(카메라 쪽) = -Y. glTF 로 내보내면 three.js 의 +Z 가 앞이 된다.
코드(src/lib/three/room.ts · roomEggs.ts)가 찾는 이름:
  Screen · Monitor_Root · DesktopCase_Root · Case_TurboDisplay · Keyboard_Root
  DeskLamp_Root · DeskLamp_Bulb · Mug_Root · FloppyBox_Root · FloppyInBox_2 · Notebook_Root
  Modem_Root(전화기 — 누르면 다이얼업) · ModemLED_0(전원) · ModemLED_2(HDD/데이터)
  Clock_Root 아래 houd_hand · minute_hand · second_hand(바늘, extras.rest = 지금 각도) · Clock_Center · Clock_Front(축)
  Cassette_Root(누르면 음악감상실) · Season_Xmas(XmasBulb_i) · Season_NewYear · Calendar_Sheet / Calendar_Sheet_Jan
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parent.parent
V = ROOT / 'assets' / 'vendor'
TEX = ROOT / 'assets' / 'build' / 'tex'
GLB_OUT = ROOT / 'static' / 'models' / 'desk.glb'
PREVIEW = ROOT / 'assets' / 'previews'

DESK_Z = 0.74  # 상판 윗면
WALL_Y = 0.43  # 뒷벽


# ---------------------------------------------------------------------------
# 가져오기 · 묶기 · 놓기
# ---------------------------------------------------------------------------
def imp(path: Path) -> list[bpy.types.Object]:
	"""glTF 를 가져와 메시만 남긴다(부모 변환은 메시에 굽는다)."""
	before = set(bpy.data.objects)
	bpy.ops.import_scene.gltf(filepath=str(path))
	new = [o for o in bpy.data.objects if o not in before]
	meshes = [o for o in new if o.type == 'MESH']
	for o in meshes:
		mw = o.matrix_world.copy()
		o.parent = None
		o.matrix_world = mw
	for o in new:
		if o.type != 'MESH':
			bpy.data.objects.remove(o, do_unlink=True)
	bake(meshes)
	return meshes


def bake(objs: list[bpy.types.Object]) -> None:
	"""오브젝트 변환을 메시 데이터에 적용한다(공유 메시는 복제 후)."""
	for o in objs:
		if o.data.users > 1:
			o.data = o.data.copy()
		o.data.transform(o.matrix_world)
		o.matrix_world = Matrix.Identity(4)


def meshes_of(objs) -> list[bpy.types.Object]:
	out = []
	for o in objs:
		if o.type == 'MESH':
			out.append(o)
		out += meshes_of(o.children)
	return out


def bbox(objs) -> tuple[Vector, Vector]:
	bpy.context.view_layer.update()
	pts = [o.matrix_world @ v.co for o in meshes_of(objs) for v in o.data.vertices]
	mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
	mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
	return mn, mx


def xform(objs, scale=1.0, rot_z=0.0, rot_x=0.0) -> None:
	"""원점 기준으로 크기 · 회전을 메시에 굽는다."""
	s = Vector(scale) if isinstance(scale, tuple) else Vector((scale, scale, scale))
	m = Matrix.Rotation(rot_z, 4, 'Z') @ Matrix.Rotation(rot_x, 4, 'X') @ Matrix.Diagonal((*s, 1.0))
	for o in objs:
		o.data.transform(m)


def place(objs, x: float, y: float, z: float, anchor: str = 'bottom') -> None:
	"""bbox 가운데(xy)를 (x, y) 에, 바닥(또는 뒤쪽 면)을 z 에 맞춘다."""
	mn, mx = bbox(objs)
	c = (mn + mx) / 2
	if anchor == 'bottom':
		d = Vector((x - c.x, y - c.y, z - mn.z))
	else:  # 'back': 벽에 붙는 물건. y 는 뒷면, z 는 가운데
		d = Vector((x - c.x, y - mx.y, z - c.z))
	for o in objs:
		o.data.transform(Matrix.Translation(d))


def group(name: str, objs, at: Vector | None = None) -> bpy.types.Object:
	"""빈 오브젝트 아래로 묶는다. 루트 위치는 bbox 바닥 가운데."""
	mn, mx = bbox(objs)
	loc = at if at is not None else Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
	e = bpy.data.objects.new(name, None)
	bpy.context.scene.collection.objects.link(e)
	e.location = loc
	for o in objs:
		if o.type == 'MESH':
			o.data.transform(Matrix.Translation(-loc))
		else:
			o.location -= loc
		o.parent = e
		o.matrix_parent_inverse = Matrix.Identity(4)
	return e


def by_name(objs, key: str) -> bpy.types.Object:
	return next(o for o in objs if key in o.name)


def by_mat(objs, key: str) -> bpy.types.Object:
	return next(o for o in objs if any(s.material and key in s.material.name for s in o.material_slots))


# ---------------------------------------------------------------------------
# 재질
# ---------------------------------------------------------------------------
def load_img(p: Path, max_px: int, non_color: bool = False) -> bpy.types.Image:
	img = bpy.data.images.load(str(p), check_existing=True)
	if non_color:
		img.colorspace_settings.name = 'Non-Color'
	if max(img.size) > max_px:
		k = max_px / max(img.size)
		img.scale(int(img.size[0] * k), int(img.size[1] * k))
	return img


def pbr(name: str, diff: Path, nor: Path | None = None, rough: Path | None = None, arm: Path | None = None,
		max_px: int = 1024, rough_val: float = 0.8) -> bpy.types.Material:
	m = bpy.data.materials.new(name)
	m.use_nodes = True
	nt = m.node_tree
	b = nt.nodes['Principled BSDF']
	t = nt.nodes.new('ShaderNodeTexImage')
	t.image = load_img(diff, max_px)
	nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
	if nor:
		tn = nt.nodes.new('ShaderNodeTexImage')
		tn.image = load_img(nor, max_px, True)
		nm = nt.nodes.new('ShaderNodeNormalMap')
		nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
		nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
	if arm or rough:
		tr = nt.nodes.new('ShaderNodeTexImage')
		tr.image = load_img(arm or rough, max_px, True)
		if arm:
			sep = nt.nodes.new('ShaderNodeSeparateColor')
			nt.links.new(tr.outputs['Color'], sep.inputs['Color'])
			nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
			nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
		else:
			nt.links.new(tr.outputs['Color'], b.inputs['Roughness'])
	else:
		b.inputs['Roughness'].default_value = rough_val
	return m


def paper_mat(name: str, tex: str, rough: float = 0.92) -> bpy.types.Material:
	p = V / 'ambientcg' / 'Paper001'
	return pbr(name, TEX / f'{tex}.png', nor=p / 'Paper001_2K-JPG_NormalGL.jpg', max_px=512, rough_val=rough)


def flat_mat(name: str, rgb, rough=0.6, metal=0.0, emit=None, strength=0.0) -> bpy.types.Material:
	m = bpy.data.materials.new(name)
	m.use_nodes = True
	b = m.node_tree.nodes['Principled BSDF']
	b.inputs['Base Color'].default_value = (*rgb, 1)
	b.inputs['Roughness'].default_value = rough
	b.inputs['Metallic'].default_value = metal
	if emit:
		b.inputs['Emission Color'].default_value = (*emit, 1)
		b.inputs['Emission Strength'].default_value = strength
	return m


def shrink_textures(objs, max_px: int) -> None:
	for o in objs:
		for s in o.material_slots:
			if not (s.material and s.material.use_nodes):
				continue
			for n in s.material.node_tree.nodes:
				if n.type == 'TEX_IMAGE' and n.image and max(n.image.size) > max_px:
					k = max_px / max(n.image.size)
					n.image.scale(int(n.image.size[0] * k), int(n.image.size[1] * k))


def set_image(objs, mat_key: str, img_path: Path, flip_v: bool = False) -> None:
	"""mat_key 가 이름에 든 재질의 Base Color 텍스처를 바꾼다."""
	img = load_img(img_path, 512)
	if flip_v and not img.get('flipped'):
		w, h = img.size
		px = list(img.pixels)
		row = w * 4
		img.pixels = [v for y in range(h - 1, -1, -1) for v in px[y * row:(y + 1) * row]]
		img['flipped'] = True
	for o in objs:
		for s in o.material_slots:
			m = s.material
			if not (m and mat_key in m.name):
				continue
			b = m.node_tree.nodes.get('Principled BSDF')
			link = next((l for l in m.node_tree.links if l.to_socket == b.inputs['Base Color']), None)
			if link and link.from_node.type == 'TEX_IMAGE':
				link.from_node.image = img
			else:
				t = m.node_tree.nodes.new('ShaderNodeTexImage')
				t.image = img
				m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])


# ---------------------------------------------------------------------------
# 기본 도형(벽 · 바닥 · 종이)
# ---------------------------------------------------------------------------
def plane(name: str, w: float, h: float, mat, loc, rot=(0.0, 0.0, 0.0), tile: float | None = None) -> bpy.types.Object:
	"""XY 평면(w×h). tile 이 있으면 UV 를 실제 크기(m)/tile 로 반복."""
	bm = bmesh.new()
	bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
	me = bpy.data.meshes.new(name)
	bm.to_mesh(me)
	bm.free()
	me.transform(Matrix.Diagonal((w, h, 1, 1)))
	uv = me.uv_layers.new(name='UVMap')
	for poly in me.polygons:
		for li in poly.loop_indices:
			co = me.vertices[me.loops[li].vertex_index].co
			u, v = co.x / w + 0.5, co.y / h + 0.5
			if tile:
				u, v = u * w / tile, v * h / tile
			uv.data[li].uv = (u, v)
	o = bpy.data.objects.new(name, me)
	bpy.context.scene.collection.objects.link(o)
	me.materials.append(mat)
	me.transform(Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
	me.transform(Matrix.Translation(Vector(loc)))
	return o


def wall_paper(name: str, w: float, h: float, mat, x: float, z: float, y: float, tilt: float = 0.0) -> bpy.types.Object:
	"""벽에 붙는 종이(앞이 -Y). tilt 는 시계 방향 기울기(도)."""
	o = plane(name, w, h, mat, (0, 0, 0), rot=(math.pi / 2, math.radians(tilt), 0.0))
	o.data.transform(Matrix.Translation(Vector((x, y, z))))
	sol = o.modifiers.new('thick', 'SOLIDIFY')
	sol.thickness = 0.0006
	return o


# ---------------------------------------------------------------------------
# 장면
# ---------------------------------------------------------------------------
def build_room() -> None:
	ph = V / 'polyhaven'
	wall = pbr('Wall', ph / 'beige_wall_001' / 'beige_wall_001_diff_2k.jpg',
			   nor=ph / 'beige_wall_001' / 'beige_wall_001_nor_gl_2k.jpg',
			   arm=ph / 'beige_wall_001' / 'beige_wall_001_arm_2k.jpg', max_px=1024)
	plane('Room_Wall', 4.0, 2.6, wall, (0, WALL_Y, 1.3), rot=(math.pi / 2, 0, 0), tile=1.6)
	floor = pbr('Floor', ph / 'laminate_floor_02' / 'laminate_floor_02_diff_2k.jpg',
				nor=ph / 'laminate_floor_02' / 'laminate_floor_02_nor_gl_2k.jpg',
				arm=ph / 'laminate_floor_02' / 'laminate_floor_02_arm_2k.jpg', max_px=1024)
	plane('Room_Floor', 4.0, 3.0, floor, (0, -1.0, 0), tile=1.8)


def build_desk() -> None:
	o = imp(V / 'polyhaven' / 'wooden_table_02' / 'wooden_table_02_2k.gltf')
	mn, mx = bbox(o)
	xform(o, scale=(1.28 / (mx.x - mn.x), 0.72 / (mx.y - mn.y), DESK_Z / (mx.z - mn.z)))
	place(o, 0, 0, 0)
	shrink_textures(o, 2048)
	group('Desk_Root', o)


def build_computer() -> None:
	"""MadeByYeshe 'Retro CRT Computer' (CC-BY). 앞이 +X → -Y 로 돌린다."""
	objs = imp(V / 'sketchfab' / 'retro_crt_computer' / 'source' / 'Retro Pc.glb')
	xform(objs, rot_z=-math.pi / 2)
	case = [o for o in objs if o.name.startswith('PC_') or o.name.startswith('NurbsPath')]
	body = [o for o in objs if o.name.startswith('PC_')]
	mn, mx = bbox(body)
	d = Vector((0.0 - (mn.x + mx.x) / 2, 0.11 - (mn.y + mx.y) / 2, DESK_Z - mn.z))
	for o in objs:
		o.data.transform(Matrix.Translation(d))

	monitor = by_name(objs, 'Monitor')
	keyboard = by_name(objs, 'KeyBoard')
	mouse = by_name(objs, 'Mouse')
	# 화면 유리 분리 → 코드의 CRT 셰이더가 덮을 Screen 메시를 유리 곡면에 맞춰 새로 만든다
	glass = split_by_material(monitor, 'Glass')
	glass.name = 'Monitor_Glass'
	glass.data.materials[0] = flat_mat('Glass_Dark', (0.01, 0.012, 0.016), rough=0.15)
	screen = make_screen(glass)
	sticky = make_monitor_sticky(monitor, screen)
	group('Monitor_Root', [monitor, glass, screen, sticky])
	front = by_name(objs, 'PC_004.005')
	turbo = make_turbo_display(front)
	leds = make_case_leds(front)
	remove_logos()
	group('DesktopCase_Root', case + [turbo, *leds])
	group('Keyboard_Root', [keyboard])
	group('Mouse_Root', [mouse])
	# 원래 화면 그림(스톡 사진)은 쓰지 않는다
	for img in list(bpy.data.images):
		if 'istockphoto' in img.name:
			bpy.data.images.remove(img)


def split_by_material(obj, key: str) -> bpy.types.Object:
	idx = next(i for i, s in enumerate(obj.material_slots) if s.material and key in s.material.name)
	bpy.ops.object.select_all(action='DESELECT')
	bpy.context.view_layer.objects.active = obj
	obj.select_set(True)
	bpy.ops.object.mode_set(mode='EDIT')
	bpy.ops.mesh.select_all(action='DESELECT')
	obj.active_material_index = idx
	bpy.ops.object.material_slot_select()
	bpy.ops.mesh.separate(type='SELECTED')
	bpy.ops.object.mode_set(mode='OBJECT')
	new = next(o for o in bpy.context.selected_objects if o is not obj)
	# 분리된 쪽엔 유리 재질 슬롯만 남긴다
	mat = new.material_slots[idx].material
	new.data.materials.clear()
	new.data.materials.append(mat)
	for p in new.data.polygons:
		p.material_index = 0
	return new


def make_screen(glass) -> bpy.types.Object:
	"""유리 곡면을 앞에서 레이캐스트해 그대로 따르는 4:3 격자(UV 0..1, 좌하단 원점)."""
	mn, mx = bbox([glass])
	bvh = BVHTree.FromObject(glass, bpy.context.evaluated_depsgraph_get())
	gw, gh = (mx.x - mn.x), (mx.z - mn.z)
	h = min(gh * 0.9, gw * 0.9 * 3 / 4)
	w = h * 4 / 3
	cx, cz = (mn.x + mx.x) / 2, (mn.z + mx.z) / 2
	nx, nz = 32, 24
	verts, uvs = [], []
	for iz in range(nz + 1):
		v = iz / nz
		for ix in range(nx + 1):
			u = ix / nx
			x, z = cx + (u - 0.5) * w, cz + (v - 0.5) * h
			hit = bvh.ray_cast(Vector((x, mn.y - 0.2, z)), Vector((0, 1, 0)))
			y = (hit[0].y if hit[0] else mn.y) - 0.0012
			verts.append((x, y, z))
			uvs.append((u, v))
	faces = []
	s = nx + 1
	for iz in range(nz):
		for ix in range(nx):
			a = iz * s + ix
			faces.append((a, a + 1, a + s + 1, a + s))
	me = bpy.data.meshes.new('Screen')
	me.from_pydata(verts, [], faces)
	uv = me.uv_layers.new(name='UVMap')
	for p in me.polygons:
		for li in p.loop_indices:
			uv.data[li].uv = uvs[me.loops[li].vertex_index]
	me.materials.append(flat_mat('Screen', (0, 0, 0.3), emit=(0.0, 0.0, 0.66), strength=1.0))
	for p in me.polygons:
		p.use_smooth = True
	o = bpy.data.objects.new('Screen', me)
	bpy.context.scene.collection.objects.link(o)
	print(f'[scene] Screen {w:.3f} x {h:.3f} m at x={cx:.3f} z={cz:.3f}')
	return o


def make_monitor_sticky(monitor, screen) -> bpy.types.Object:
	"""모니터 베젤 왼쪽 아래 '01443' 포스트잇(종이 스캔 + 손글씨)."""
	smn, smx = bbox([screen])
	mmn, _ = bbox([monitor])
	size = 0.056
	cx, cz = smn.x + 0.03, smn.z - 0.006 - size / 2
	hit = BVHTree.FromObject(monitor, bpy.context.evaluated_depsgraph_get()).ray_cast(
		Vector((cx, mmn.y - 0.3, cz)), Vector((0, 1, 0)))
	front = hit[0].y if hit[0] else mmn.y
	o = wall_paper('Monitor_StickyNote', size, size, paper_mat('Sticky_01443', 'sticky_01443'), cx, cz, front - 0.0012, -5)
	return o


def uv_point(obj, target: Vector) -> tuple[Vector, Vector, float]:
	"""색 텍스처 UV(좌하단 원점)가 target 인 표면 점 · 법선 · UV 1 당 미터."""
	me = obj.data
	mat = obj.material_slots[0].material
	# 색 텍스처가 실제로 쓰는 UV 맵(UV Map 노드)을 따른다
	uvname = next((n.uv_map for n in mat.node_tree.nodes if n.type == 'UVMAP' and n.uv_map), me.uv_layers.active.name)
	uv = me.uv_layers[uvname].data
	for p in me.polygons:
		lo = list(p.loop_indices)
		for i in range(1, len(lo) - 1):
			tri = [lo[0], lo[i], lo[i + 1]]
			a, b, c = (Vector(uv[k].uv) for k in tri)
			den = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
			if abs(den) < 1e-12:
				continue
			w1 = ((b.y - c.y) * (target.x - c.x) + (c.x - b.x) * (target.y - c.y)) / den
			w2 = ((c.y - a.y) * (target.x - c.x) + (a.x - c.x) * (target.y - c.y)) / den
			w3 = 1 - w1 - w2
			if min(w1, w2, w3) >= -1e-4:
				va, vb, vc = (me.vertices[me.loops[k].vertex_index].co for k in tri)
				k = math.sqrt(((vb - va).cross(vc - va)).length / max(1e-12, abs((b - a).x * (c - a).y - (b - a).y * (c - a).x)))
				return va * w1 + vb * w2 + vc * w3, p.normal.copy(), k
	raise LookupError(f'uv {tuple(target)} not on {obj.name}')


def make_turbo_display(front) -> bpy.types.Object:
	"""본체 앞면 TURBO 버튼 옆에 7세그먼트 표시창(코드가 66/33 텍스처를 입힌다)."""
	pos, nrm, _ = uv_point(front, Vector((0.395, 1 - 0.715)))  # 앞면 텍스처의 TURBO 패널 바로 위
	mat = flat_mat('Turbo_Display', (0.02, 0.0, 0.0), rough=0.3, emit=(1.0, 0.23, 0.12), strength=2.0)
	o = plane('Case_TurboDisplay', 0.026, 0.013, mat, (0, 0, 0), rot=(math.pi / 2, 0, 0))
	o.data.transform(Matrix.Translation(pos + nrm * 0.0008))
	return o


def make_case_leds(front) -> list[bpy.types.Object]:
	"""앞면 패널의 그려진 LED 두 칸(HDD · 전원)에 실제로 빛나는 LED 를 얹는다.
	코드(room.ts)는 ModemLED_i 의 i 로 역할을 정한다: 0 전원 상시, 2 데이터 깜빡임."""
	out = []
	for idx, (px, py) in ((2, (416.5, 863.5)), (0, (416.5, 898.5))):
		pos, nrm, k = uv_point(front, Vector((px / 1024, 1 - py / 1024)))
		w, h = 15 / 1024 * k, 7 / 1024 * k  # 텍스처에서 세로로 놓인 칸이 앞면에선 가로가 된다
		mat = flat_mat(f'LED_{idx}', (0.05, 0.0, 0.0), rough=0.25, emit=(1.0, 0.08 if idx else 0.5, 0.03 if idx else 0.06), strength=3.0)
		o = plane(f'ModemLED_{idx}', w, h, mat, (0, 0, 0), rot=(math.pi / 2, 0, 0))
		o.data.transform(Matrix.Translation(pos + nrm * 0.0006))
		out.append(o)
	return out


def scrub(img, box, mask=None, thresh: float = 0.07):
	"""텍스처의 box(1024px 기준, 좌상단 원점 x0, y0, x1, y1) 안 글자(어두운 칸)를 주변색으로 메운다.
	mask 를 주면 그 자리를, 'all' 이면 상자 전체를 메운다(노멀맵용). 쓴 mask 를 돌려준다."""
	import numpy as np

	W, H = img.size
	k = W / 1024
	x0, y0, x1, y1 = (int(round(v * k)) for v in box)
	a = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
	r0, r1 = H - y1, H - y0  # Blender 픽셀은 아래부터
	reg = a[r0:r1, x0:x1, :3].copy()
	if isinstance(mask, str):  # 'all': 테두리만 남기고 상자 전체를 메운다
		mask = np.zeros(reg.shape[:2], dtype=bool)
		mask[2:-2, 2:-2] = True
	elif mask is None:
		lum = reg @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
		mask = lum < np.median(lum) - thresh
		for _ in range(2):  # 글자 가장자리 번짐까지
			m = mask.copy()
			m[1:] |= mask[:-1]
			m[:-1] |= mask[1:]
			m[:, 1:] |= mask[:, :-1]
			m[:, :-1] |= mask[:, 1:]
			mask = m
	reg[mask] = reg[~mask].mean(0)
	for _ in range(400):  # 이웃 평균을 퍼뜨려 매끈하게 잇는다
		p = np.pad(reg, ((1, 1), (1, 1), (0, 0)), mode='edge')
		avg = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4
		reg[mask] = avg[mask]
	a[r0:r1, x0:x1, :3] = reg
	img.pixels = a.ravel()
	return mask


def remove_logos() -> None:
	"""모델에 그려진 가상 상표(ELECTRO .CO)를 색 · 노멀 텍스처에서 지운다."""
	imgs = bpy.data.images
	for color, normal, box in (
		('Ucupaint PC Creme Front Color', 'Ucupaint PC Creme Front Normal', (552, 64, 628, 348)),
		('Ucupaint Monitor Cream Color', 'Ucupaint Monitor White Normal', (243, 638, 274, 736)),
	):
		m = scrub(imgs[color], box)
		scrub(imgs[normal], box, mask='all')  # 양각 글자 자국까지
		print(f'[scene] logo scrubbed: {color} ({int(m.sum())} px)')


def build_lamp() -> None:
	"""Poly Haven 'Desk Lamp Arm 01' (CC0). 집게를 책상 뒤 왼쪽 모서리에 문다."""
	o = imp(V / 'polyhaven' / 'desk_lamp_arm_01' / 'desk_lamp_arm_01_2k.gltf')
	# 책상 왼쪽 모서리에 물리고 갓은 책상 안쪽(+X)을 보게
	xform(o, scale=0.78, rot_z=math.radians(-90))
	for m in o:
		m.data.transform(Matrix.Translation(Vector((-0.635, 0.1, DESK_Z))))
	lamp = o[0]
	# 전구 위치 = 발광 재질 면들의 가운데
	li = next(i for i, s in enumerate(lamp.material_slots) if 'light' in s.material.name)
	pts = [lamp.data.polygons[i].center for i in range(len(lamp.data.polygons)) if lamp.data.polygons[i].material_index == li]
	c = sum(pts, Vector()) / len(pts)
	lm = lamp.material_slots[li].material
	b = lm.node_tree.nodes['Principled BSDF']
	b.inputs['Emission Color'].default_value = (1.0, 0.82, 0.55, 1)
	b.inputs['Emission Strength'].default_value = 6.0
	root = group('DeskLamp_Root', o)
	bulb = bpy.data.objects.new('DeskLamp_Bulb', None)
	bpy.context.scene.collection.objects.link(bulb)
	bulb.location = c - root.location
	bulb.parent = root
	print(f'[scene] bulb at {tuple(round(v, 3) for v in c)}')


def build_mug() -> None:
	"""Sketchfab 'Coffee Mug (School Project)' (CC-BY)."""
	o = imp(V / 'sketchfab' / 'coffee_mug' / 'coffee_mug_school_project.glb')
	mn, mx = bbox(o)
	xform(o, scale=0.095 / (mx.z - mn.z), rot_z=math.radians(83))  # 손잡이가 왼쪽(스탠드 쪽), 살짝 앞으로
	place(o, -0.36, -0.2, DESK_Z)
	group('Mug_Root', o)


def lay_flat(objs, body, top) -> None:
	"""body 의 가장 얇은 축(PCA)을 +Z 로 돌리고, top(라벨)이 위를 보게 한다."""
	import numpy as np

	X = np.array([v.co[:] for v in body.data.vertices])
	X -= X.mean(0)
	_, vec = np.linalg.eigh(X.T @ X)
	n = Vector(vec[:, 0]).normalized()
	q = n.rotation_difference(Vector((0, 0, 1)))
	m = q.to_matrix().to_4x4()
	for o in objs:
		o.data.transform(m)
	if bbox([top])[0].z < bbox([body])[0].z + (bbox([body])[1].z - bbox([body])[0].z) / 2:
		xform(objs, rot_x=math.pi)


def build_floppies() -> None:
	"""Sketchfab 'Floppy Disk 3.5"' (CC-BY) 세 장. 라벨은 우리 손글씨로."""
	src = V / 'sketchfab' / 'floppy_disk' / 'floppy_disk_3.5.glb'
	specs = [('floppy_1', -8, 0), ('floppy_2', 14, 1), ('floppy_3', -20, 2)]
	allo = []
	for i, (tex, deg, lvl) in enumerate(specs):
		o = imp(src)
		lay_flat(o, by_mat(o, 'plastic'), by_mat(o, 'etiquette'))
		mn, mx = bbox(o)
		xform(o, scale=0.09 / (mx.x - mn.x), rot_z=math.radians(deg))
		mn, mx = bbox(o)
		place(o, -0.5 + 0.006 * i, -0.07 - 0.004 * i, DESK_Z + lvl * (mx.z - mn.z) * 0.98)
		for m in o:
			for s in m.material_slots:
				if s.material and 'etiquette' in s.material.name:
					s.material = s.material.copy()
		set_image(o, 'etiquette', TEX / f'{tex}.png', flip_v=True)  # 원본 라벨 UV 가 위아래로 뒤집혀 있다
		shrink_textures(o, 512)
		if i == 2:
			allo.append(group('FloppyInBox_2', o))
		else:
			allo += o
	group('FloppyBox_Root', allo)


def marker(name: str, co) -> bpy.types.Object:
	"""점 하나짜리 메시(변환을 같이 받는 위치 표식). 내보낼 때는 빈 노드처럼 쓰인다."""
	me = bpy.data.meshes.new(name)
	me.from_pydata([co], [], [])
	o = bpy.data.objects.new(name, me)
	bpy.context.scene.collection.objects.link(o)
	return o


def clock_hands(clock, center, front) -> list[bpy.types.Object]:
	"""바늘마다 지금 가리키는 각도(12시에서 시계 방향, 라디안)를 rest 로 적어 두고 → 코드가 실제 시각으로 돌린다.
	표식 점은 빈 오브젝트(축 위치)로 바꿔 돌려준다(면 없는 메시는 glTF 에서 빠지므로)."""
	c = center.data.vertices[0].co.copy()
	f = front.data.vertices[0].co.copy()
	n = (f - c).normalized()
	up = Vector((0, 0, 1))
	up = (up - n * up.dot(n)).normalized()
	right = up.cross(n)
	for o in clock:
		if not o.name.endswith('_hand'):
			continue
		tip = max((v.co for v in o.data.vertices), key=lambda v: ((v - c) - n * (v - c).dot(n)).length)
		d = tip - c
		o['rest'] = math.atan2(d.dot(right), d.dot(up))
		print(f'[scene] {o.name} rest {math.degrees(o["rest"]):.0f}°')
	out = []
	for mk, co in ((center, c), (front, f)):
		name = mk.name
		bpy.data.objects.remove(mk, do_unlink=True)
		e = bpy.data.objects.new(name, None)
		bpy.context.scene.collection.objects.link(e)
		e.location = co
		out.append(e)
	return out


def build_phone() -> None:
	"""Sketchfab 'Office Phone' (maxdragonn, CC-BY). 누르면 PC 통신 다이얼업(코드의 Modem_Root).
	원본 앞(번호판)이 +Y → 뒤집고, 카메라 쪽으로 조금 돌린다."""
	o = imp(V / 'sketchfab' / 'office_phone' / 'office_phone.glb')
	mn, mx = bbox(o)
	xform(o, scale=0.165 / (mx.x - mn.x), rot_z=math.pi + math.radians(22))
	place(o, -0.47, 0.215, DESK_Z)
	group('Modem_Root', o)


def build_desk_props() -> None:
	ph = V / 'polyhaven'
	# 노란 리갈패드(춤판) — Poly Haven 'Office Notepads' (CC0)
	pads = imp(ph / 'office_notepads' / 'office_notepads_2k.gltf')
	pad = by_name(pads, 'yellow_pad')
	sticky = by_name(pads, 'sticky_stack')
	for o in pads:
		if o not in (pad, sticky):
			bpy.data.objects.remove(o, do_unlink=True)
	xform([pad], rot_z=math.radians(78))
	place([pad], 0.5, -0.1, DESK_Z)
	shrink_textures([pad, sticky], 1024)
	group('Notebook_Root', [pad])
	xform([sticky], rot_z=math.radians(-12))
	place([sticky], -0.33, -0.34, DESK_Z)
	group('StickyPad_Root', [sticky])

	# 연필꽂이 + 펜 셋 — Poly Haven 'Stationery Supplies' (CC0)
	st = imp(ph / 'stationery_supplies' / 'stationery_supplies_2k.gltf')
	cup = by_name(st, 'pencilcup')
	pens = [by_name(st, k) for k in ('pencil_new_a', 'pen_blue', 'pen_fancy')]
	lying = by_name(st, 'pencil_used')
	for o in st:
		if o not in [cup, lying, *pens]:
			bpy.data.objects.remove(o, do_unlink=True)
	place([cup], 0.5, 0.24, DESK_Z)
	cmn, cmx = bbox([cup])
	cc = (cmn + cmx) / 2
	for i, p in enumerate(pens):
		mn, mx = bbox([p])
		# 길이 방향(X)을 세우고 컵 안에 살짝 기울여 꽂는다
		xform([p], rot_z=0)
		p.data.transform(Matrix.Translation(-(mn + mx) / 2))
		p.data.transform(Matrix.Rotation(math.radians(90 - 8 + i * 7), 4, 'Y'))
		p.data.transform(Matrix.Rotation(math.radians(i * 120), 4, 'Z'))
		a = math.radians(i * 120)
		pmn, pmx = bbox([p])
		p.data.transform(Matrix.Translation(Vector((cc.x + 0.012 * math.cos(a), cc.y + 0.012 * math.sin(a), cmn.z + 0.006 - pmn.z))))
	xform([lying], rot_z=math.radians(28))
	place([lying], 0.36, -0.06, DESK_Z)
	shrink_textures([cup, lying, *pens], 1024)
	group('PenHolder_Root', [cup, *pens])
	group('Pencil_Root', [lying])

	# 화분 — Poly Haven 'Potted Plant 04' (CC0)
	plant = imp(ph / 'potted_plant_04' / 'potted_plant_04_2k.gltf')
	place(plant, -0.31, 0.25, DESK_Z)
	shrink_textures(plant, 1024)
	group('Plant_Root', plant)

	# 자명종 — Poly Haven 'Alarm Clock 01' (CC0). 바늘 축(원본 원점 0,0,0.0646 · 앞 -Y)을 표식 점으로 따라간다
	clock = imp(ph / 'alarm_clock_01' / 'alarm_clock_01_2k.gltf')
	pin = [marker('Clock_Center', (0, 0, 0.0646)), marker('Clock_Front', (0, -0.03, 0.0646))]
	xform(clock + pin, scale=0.8, rot_z=math.radians(18))
	place(clock + pin, 0.33, 0.25, DESK_Z)
	pin = clock_hands(clock, *pin)
	# 유리: 원본은 알파를 따로 쓰는데 glTF 로 오면 불투명한 검은 판이 된다 → 맑은 유리로
	glass = flat_mat('Clock_Glass', (0.9, 0.93, 0.95), rough=0.04)
	glass.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0.12
	glass.blend_method = 'BLEND'
	for o in clock:
		for sl in o.material_slots:
			if sl.material and 'Glass' in sl.material.name:
				sl.material = glass
	group('Clock_Root', clock + pin)

	# 카세트 플레이어 — Poly Haven 'Portable Cassette Player' (CC0)
	cas = imp(ph / 'portable_cassette_player' / 'portable_cassette_player_2k.gltf')
	tape = by_name(cas, 'casette')
	cas = [o for o in cas if o is not tape]
	bpy.data.objects.remove(tape, do_unlink=True)
	# 눕혀 놓는다(앞판이 위로)
	xform(cas, rot_x=-math.pi / 2)
	xform(cas, rot_z=math.radians(-24))
	place(cas, 0.47, 0.08, DESK_Z)
	shrink_textures(cas, 1024)
	group('Cassette_Root', cas)


def mark_small(objs, keep: tuple[str, ...] = ()) -> None:
	"""작게 보이는(그리고 한 달만 나오는) 소품의 텍스처는 256px 로(budget_textures)."""
	for o in objs:
		for slot in getattr(o, 'material_slots', []):
			m = slot.material
			if not m or not m.use_nodes:
				continue
			for n in m.node_tree.nodes:
				if n.type == 'TEX_IMAGE' and n.image and not any(k in n.image.name for k in keep):
					n.image['small'] = True


def build_season() -> None:
	"""철 따라 보이는 소품(코드가 달로 켠다): 12월 Season_Xmas · 1월 Season_NewYear(+ 1997년 1월 달력)."""
	sk = V / 'sketchfab'
	# 산타 모자 — 'Santa Hat' (3d-Pauer, CC-BY): 모니터 왼쪽 위 모서리에 비스듬히
	hat = imp(sk / 'santa_hat' / 'santa_hat.glb')
	# 털 테두리(입구 고리)의 가장 얇은 축(PCA)을 위(+Z)로 → 테두리가 모니터 윗면에 수평으로 앉는다
	import numpy as np

	ring = by_mat(hat, 'Fell')
	X = np.array([v.co[:] for v in ring.data.vertices])
	ctr = X.mean(0)
	_, vec = np.linalg.eigh((X - ctr).T @ (X - ctr))
	n = Vector(vec[:, 0]).normalized()
	body = np.array([v.co[:] for v in by_mat(hat, 'material').data.vertices]).mean(0)
	if n.dot(Vector(body - ctr)) < 0:  # 모자 몸통이 위로
		n = -n
	q = n.rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4()
	for o in hat:
		o.data.transform(q)
	mn, mx = bbox(hat)
	xform(hat, scale=0.15 / max(mx.x - mn.x, mx.y - mn.y), rot_z=math.radians(-20))
	mmn, mmx = bbox([o for o in bpy.data.objects if o.parent and o.parent.name == 'Monitor_Root' and o.type == 'MESH' and o.name != 'Screen'])
	# 늘어진 방울이 아니라 털 테두리(입구)를 모니터 윗면 가운데에 걸친다
	fur = by_mat(hat, 'Fell')
	fmn, fmx = bbox([fur])
	amn, amx = bbox(hat)  # 가로는 모자 전체(늘어진 끝 포함) 가운데를 모니터 가운데에
	d = Vector(((mmn.x + mmx.x) / 2 - (amn.x + amx.x) / 2, (mmn.y + mmx.y) / 2 + 0.03 - (fmn.y + fmx.y) / 2, mmx.z - 0.012 - fmn.z))
	for o in hat:
		o.data.transform(Matrix.Translation(d))

	# 전구 줄 — 'Christmas Lights' (tronk, CC-BY): 코르크판 위 가장자리를 따라 늘어뜨린다
	lights = imp(sk / 'christmas_lights' / 'christmas_lights.glb')
	wire = by_name(lights, 'wire')
	dec = wire.modifiers.new('lite', 'DECIMATE')
	dec.ratio = 0.08
	xform(lights, rot_z=math.radians(-90))
	mn, mx = bbox(lights)
	xform(lights, scale=0.78 / (mx.x - mn.x))
	cb = bpy.data.objects['Corkboard_Root']
	cmn, cmx = bbox([cb])
	place(lights, (cmn.x + cmx.x) / 2, WALL_Y - 0.006, cmx.z - 0.06, anchor='back')
	# 전구를 색(재질)별로 묶어 코드가 번갈아 깜빡이게
	bulbs = {}
	for o in lights:
		if o is wire:
			continue
		m = o.material_slots[0].material
		if m.name.endswith('_2'):  # 소켓은 전선과 같이
			bulbs.setdefault('socket', []).append(o)
		else:
			bulbs.setdefault(m.name, []).append(o)
	parts = [wire]
	for i, (k, objs) in enumerate(sorted(bulbs.items())):
		bpy.ops.object.select_all(action='DESELECT')
		for o in objs:
			o.select_set(True)
		bpy.context.view_layer.objects.active = objs[0]
		bpy.ops.object.join()
		j = objs[0]
		if k == 'socket':
			j.name = 'Xmas_Sockets'
		else:
			j.name = f'XmasBulb_{i}'
			b = j.material_slots[0].material.node_tree.nodes['Principled BSDF']
			col = b.inputs['Base Color'].default_value
			b.inputs['Emission Color'].default_value = col
			b.inputs['Emission Strength'].default_value = 4.0
		parts.append(j)
	mark_small(hat + parts)
	group('Season_Xmas', hat + parts)

	# 소 인형 — 'Toy Cow' (Kai Christmann, CC-BY): 1997 정축년(소띠 해)
	cow = imp(sk / 'toy_cow' / 'toy_cow.glb')
	cow[0].modifiers.new('lite', 'DECIMATE').ratio = 0.16  # 스캔 5만 면 → 8천
	mn, mx = bbox(cow)
	xform(cow, scale=0.1 / (mx.x - mn.x), rot_z=math.radians(-35))
	place(cow, 0.265, 0.05, DESK_Z)
	# 연하장 — 'Blank Greeting Card with Envelope' (Rodrigo E. Maranzana, CC-BY): 속지에 근하신년
	card = imp(sk / 'greeting_card' / 'greeting_card.glb')
	letter = by_name(card, 'Letter')
	me = letter.data
	vs = [v.co for v in me.vertices]
	x0, x1 = min(v.x for v in vs), max(v.x for v in vs)
	z0, z1 = min(v.z for v in vs), max(v.z for v in vs)
	uv = me.uv_layers.active.data
	for poly in me.polygons:
		for li in poly.loop_indices:
			co = me.vertices[me.loops[li].vertex_index].co
			uv[li].uv = ((co.x - x0) / (x1 - x0), (co.z - z0) / (z1 - z0))
	letter.material_slots[0].material = paper_mat('NewYearCard', 'new_year_card', rough=0.85)
	xform(card, scale=0.72, rot_x=math.radians(-10), rot_z=math.radians(-12))
	place(card, 0.43, 0.335, DESK_Z)
	mark_small(cow + card, keep=('new_year_card',))
	group('Season_NewYear', cow + card)


def build_wall_props() -> None:
	"""코르크판(Sketchfab 'Corkboard', CC-BY) + 메모 셋, 1996년 12월 달력."""
	cb = imp(V / 'sketchfab' / 'corkboard' / 'corkboard.glb')
	board = next(o for o in cb if 'defaultMaterial.010' == o.name or len(o.data.polygons) < 200 and 'pin' not in o.name and bbox([o])[1].z - bbox([o])[0].z > 10)
	pins = [o for o in cb if o is not board]
	allo = cb
	# 앞이 +X → -Y
	xform(allo, scale=0.005, rot_z=-math.pi / 2)
	place(allo, -0.22, WALL_Y - 0.001, 1.4, anchor='back')
	shrink_textures(allo, 2048)
	bmn, bmx = bbox([board])
	front = bmn.y
	# 메모 세 장을 붙이고, 원래 압정 중 세 개를 메모 위로 옮긴다
	cx, cz = (bmn.x + bmx.x) / 2, (bmn.z + bmx.z) / 2
	specs = [('memo_1', -0.14, 0.035, -3), ('memo_2', -0.01, -0.01, 2), ('memo_3', 0.13, 0.045, -2)]
	memos = []
	for i, (tex, dx, dz, tilt) in enumerate(specs):
		m = wall_paper(f'Wall_Memo_{i + 1}', 0.1, 0.1, paper_mat(f'Memo{i + 1}', tex), cx + dx, cz + dz, front - 0.0015, tilt)
		memos.append(m)
		pin = pins[i]
		pmn, pmx = bbox([pin])
		pin.data.transform(Matrix.Translation(Vector((cx + dx - (pmn.x + pmx.x) / 2, front - 0.0025 - pmx.y + (pmx.y - pmn.y) * 0.25, cz + dz + 0.043 - (pmn.z + pmx.z) / 2))))
	for p in pins[3:]:
		bpy.data.objects.remove(p, do_unlink=True)
	group('Corkboard_Root', [board, *pins[:3], *memos])

	cal = wall_paper('Calendar_Sheet', 0.24, 0.30, paper_mat('Calendar', 'calendar_1996_12'), 0.43, 1.33, WALL_Y - 0.002)
	# 1월에는 코드가 이 장으로 바꿔 건다(넘긴 달력)
	jan = wall_paper('Calendar_Sheet_Jan', 0.24, 0.30, paper_mat('Calendar_Jan', 'calendar_1997_01'), 0.43, 1.33, WALL_Y - 0.0028)
	group('Calendar_Root', [cal, jan])


# 텍스처 예산: 대부분 512, 화면에서 크게 보이는 것만 1024
BIG_TEX = ('wooden_table_02_diff', 'Ucupaint PC Creme Front Color', 'Ucupaint Monitor Cream Color',
		   'Ucupaint Keyboard Creme.001 Color', 'beige_wall_001_diff', 'calendar')


def budget_textures() -> None:
	for img in bpy.data.images:
		if img.size[0] == 0:
			continue
		cap = 1024 if any(k in img.name for k in BIG_TEX) else 256 if img.get('small') else 512
		if max(img.size) > cap:
			k = cap / max(img.size)
			img.scale(max(1, int(img.size[0] * k)), max(1, int(img.size[1] * k)))


def export() -> None:
	budget_textures()
	for o in bpy.data.objects:
		if o.type == 'MESH':
			for p in o.data.polygons:
				p.use_smooth = p.use_smooth
	GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
	bpy.ops.export_scene.gltf(
		filepath=str(GLB_OUT),
		export_format='GLB',
		export_yup=True,
		export_apply=True,
		export_texcoords=True,
		export_normals=True,
		export_materials='EXPORT',
		export_extras=True,
		export_image_format='WEBP',
		export_image_quality=80,
		export_draco_mesh_compression_enable=True,
		export_draco_mesh_compression_level=6,
		export_draco_position_quantization=14,
		export_draco_normal_quantization=10,
		export_draco_texcoord_quantization=12,
		export_cameras=False,
		export_lights=False,
	)
	print(f'[scene] GLB {GLB_OUT.stat().st_size / 1024 / 1024:.2f} MB')


def render_preview() -> None:
	sc = bpy.context.scene
	cam = bpy.data.objects.new('PreviewCam', bpy.data.cameras.new('PreviewCam'))
	sc.collection.objects.link(cam)
	sc.camera = cam
	cam.data.lens_unit = 'FOV'
	cam.data.angle_y = math.radians(35)
	cam.data.sensor_fit = 'VERTICAL'
	look = Vector((0, 0.04, 1.0))
	d = Vector((0.28, -1.56, 0.36)).normalized() * 1.9
	cam.location = look + d
	cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
	w = bpy.data.worlds.new('W')
	sc.world = w
	w.use_nodes = True
	w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
	sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
	sun.data.energy = 3
	sun.rotation_euler = (math.radians(50), 0, math.radians(30))
	sc.collection.objects.link(sun)
	sc.render.engine = 'BLENDER_EEVEE'
	sc.render.resolution_x, sc.render.resolution_y = 1600, 900
	PREVIEW.mkdir(parents=True, exist_ok=True)
	sc.render.filepath = str(PREVIEW / 'scene_day.png')
	bpy.ops.render.render(write_still=True)
	look = Vector((-0.05, 0.05, 0.95))
	cam.location = look + Vector((-0.1, -0.75, 0.25))
	cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
	sc.render.filepath = str(PREVIEW / 'scene_close.png')
	bpy.ops.render.render(write_still=True)


def main() -> None:
	bpy.ops.wm.read_factory_settings(use_empty=True)
	build_room()
	build_desk()
	build_computer()
	build_lamp()
	build_mug()
	build_floppies()
	build_phone()
	build_desk_props()
	build_wall_props()
	build_season()
	n = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
	print(f'[scene] {len(bpy.data.objects)} objects, {n:,} faces')
	if '--render' in sys.argv:
		render_preview()
	export()


if __name__ == '__main__':
	main()
