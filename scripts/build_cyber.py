"""
사이버 공간 캐릭터 · 건물 조립: 받은 3D 에셋(Sketchfab CC-BY)으로 static/models/cyber.glb 를 만든다.
원본은 assets/vendor/sketchfab/ (출처는 docs/assets.md).

    blender -b --python scripts/build_cyber.py [-- --render]

코드(src/lib/three/cyberModels.ts)가 찾는 이름:
  Guide_Root(애니메이션 Guide_Walk) · Guide_Screen(재질)  Cat_Root(Cat_Walk)
  Floppy_Root · Disc_Root · Bldg_00..  (모두 발바닥/바닥 가운데가 원점, 앞이 +Z)
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
SF = ROOT / 'assets' / 'vendor' / 'sketchfab'
TEX = ROOT / 'assets' / 'build' / 'tex'
GLB_OUT = ROOT / 'static' / 'models' / 'cyber.glb'
PREVIEW = ROOT / 'assets' / 'previews'


def imp(path: Path) -> list[bpy.types.Object]:
	before = set(bpy.data.objects)
	bpy.ops.import_scene.gltf(filepath=str(path))
	new = [o for o in bpy.data.objects if o not in before]
	# 뼈 표시용 도형(Icosphere 등)은 버린다
	for o in new:
		if o.type == 'ARMATURE':
			for pb in o.pose.bones:
				pb.custom_shape = None
	junk = [o for o in new if o.type == 'MESH' and not o.data.materials and o.parent is None]
	for o in junk:
		new.remove(o)
		bpy.data.objects.remove(o, do_unlink=True)
	return new


def world_bbox(objs) -> tuple[Vector, Vector]:
	bpy.context.view_layer.update()
	pts = []
	for o in objs:
		if o.type != 'MESH':
			continue
		dg = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
		pts += [o.matrix_world @ v.co for v in dg.data.vertices]
	mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
	mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
	return mn, mx


def rig_root(name: str, objs, height: float, rot_z: float = 0.0) -> bpy.types.Object:
	"""계층(뼈 · 애니메이션)은 그대로 두고 빈 루트 아래로 넣어 키를 height 에, 발바닥 가운데를 원점에 맞춘다."""
	tops = [o for o in objs if o.parent is None or o.parent not in objs]
	root = bpy.data.objects.new(name, None)
	bpy.context.scene.collection.objects.link(root)
	for o in tops:
		o.parent = root
	root.rotation_euler = (0, 0, rot_z)
	mn, mx = world_bbox(objs)
	k = height / (mx.z - mn.z)
	root.scale = (k, k, k)
	mn, mx = world_bbox(objs)
	c = (mn + mx) / 2
	root.location = (-c.x, -c.y, -mn.z)
	bpy.context.view_layer.update()
	return root


def bake_join(name: str, objs) -> bpy.types.Object:
	"""정적 소품: 메시만 남겨 변환을 굽고 하나로 합친다."""
	meshes = [o for o in objs if o.type == 'MESH']
	for o in meshes:
		mw = o.matrix_world.copy()
		o.parent = None
		if o.data.users > 1:
			o.data = o.data.copy()
		o.data.transform(mw)
		o.matrix_world = Matrix.Identity(4)
	for o in objs:
		if o.type != 'MESH':
			bpy.data.objects.remove(o, do_unlink=True)
	# 합칠 때 UV 가 이름으로 맞춰지므로 첫 UV 이름을 통일한다
	for o in meshes:
		uvs = o.data.uv_layers
		while len(uvs) > 1:
			uvs.remove(uvs[-1])
		if len(uvs):
			uvs[0].name = 'UVMap'
			uvs[0].active_render = True
	bpy.ops.object.select_all(action='DESELECT')
	for o in meshes:
		o.select_set(True)
	bpy.context.view_layer.objects.active = meshes[0]
	if len(meshes) > 1:
		bpy.ops.object.join()
	ob = bpy.context.view_layer.objects.active
	ob.name = name
	return ob


def fit_static(ob, size: float, axis: str, anchor: str = 'bottom') -> None:
	mn, mx = world_bbox([ob])
	d = mx - mn
	k = size / {'x': d.x, 'y': d.y, 'z': d.z}[axis]
	ob.data.transform(Matrix.Diagonal((k, k, k, 1)))
	mn, mx = world_bbox([ob])
	c = (mn + mx) / 2
	z = mn.z if anchor == 'bottom' else c.z
	ob.data.transform(Matrix.Translation(-Vector((c.x, c.y, z))))


def set_label(ob, img_path: Path) -> None:
	"""라벨 면(앞, -Y)의 UV 를 정면 투영으로 0..1 에 펴고 그림을 바꾼다(원본 UV 는 아틀라스 일부)."""
	me = ob.data
	uv = me.uv_layers[0].data
	faces = [p for p in me.polygons if me.materials[p.material_index].name.startswith('etiquette') and abs(p.normal.y) > 0.5]  # 원본 법선이 뒤집혀 있어 방향은 보지 않는다
	vs = [me.vertices[i].co for p in faces for i in p.vertices]
	x0, x1 = min(v.x for v in vs), max(v.x for v in vs)
	z0, z1 = min(v.z for v in vs), max(v.z for v in vs)
	for p in faces:
		for li, vi in zip(p.loop_indices, p.vertices):
			co = me.vertices[vi].co
			uv[li].uv = ((co.x - x0) / (x1 - x0), (co.z - z0) / (z1 - z0))
	# 원본 라벨 면은 뒤를 보고 있어(앞에서 보면 뒷면 컬링) 감는 방향을 뒤집는다
	if 'custom_normal' in me.attributes:
		me.attributes.remove(me.attributes['custom_normal'])
	bm = bmesh.new()
	bm.from_mesh(me)
	flip = [f for f in bm.faces if me.materials[f.material_index].name.startswith('etiquette') and f.normal.y > 0.5]
	bmesh.ops.reverse_faces(bm, faces=flip)
	bm.to_mesh(me)
	bm.free()
	img = bpy.data.images.load(str(img_path), check_existing=True)
	for m in ob.data.materials:
		if not (m and m.name.startswith('etiquette')):
			continue
		b = m.node_tree.nodes.get('Principled BSDF')
		link = next((l for l in m.node_tree.links if l.to_socket == b.inputs['Base Color']), None)
		if link and link.from_node.type == 'TEX_IMAGE':
			link.from_node.image = img
		else:
			t = m.node_tree.nodes.new('ShaderNodeTexImage')
			t.image = img
			m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])


def shrink(max_px: int, keep: tuple[str, ...] = ()) -> None:
	"""keep 재질이 쓰는 그림은 원본 해상도 그대로 둔다."""
	kept = set()
	for m in bpy.data.materials:
		if m.name in keep and m.node_tree:
			kept |= {n.image.name for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image}
	for img in bpy.data.images:
		if img.name in kept:
			continue
		if img.size[0] and max(img.size) > max_px:
			k = max_px / max(img.size)
			img.scale(int(img.size[0] * k), int(img.size[1] * k))


# ---------------------------------------------------------------------------
def build_guide() -> None:
	"""누리봇: TV 머리 로봇(걷기 애니메이션 포함). 화면은 코드가 얼굴 텍스처로 덮는다."""
	objs = imp(SF / 'robot_television' / 'robot_television.glb')
	rig_root('Guide_Root', objs, 1.25)
	for o in objs:
		for s in o.material_slots:
			if s.material and s.material.name.endswith('M_Screen'):
				s.material.name = 'Guide_Screen'
	for a in bpy.data.actions:
		if a.name == 'Walk Cycle':
			a.name = 'Guide_Walk'


def build_cat() -> None:
	objs = imp(SF / 'toon_cat_free' / 'toon_cat_free.glb')
	rig_root('Cat_Root', objs, 0.62)  # 원본이 이미 -Y(앞)를 본다
	for a in bpy.data.actions:
		if a.name == 'Scene':
			a.name = 'Cat_Walk'


def build_floppy() -> None:
	"""떠돌이 디스켓: 서 있는 3.5인치 디스켓(라벨이 앞)."""
	objs = imp(SF / 'floppy_disk' / 'floppy_disk_3.5.glb')
	ob = bake_join('Floppy_Body', objs)
	# 넓은 면의 법선(PCA 최소축)을 -Y 로, 셔터가 위로
	me = ob.data
	pts = [v.co for v in me.vertices]
	c = sum(pts, Vector()) / len(pts)
	cov = Matrix(((0.0,) * 3,) * 3)
	for p in pts:
		d = p - c
		for i in range(3):
			for j in range(3):
				cov[i][j] += d[i] * d[j]
	# 거듭제곱법으로 최대 · 최소 축
	def power(m, it=60):
		v = Vector((1, 0.3, 0.2))
		for _ in range(it):
			v = (m @ v).normalized()
		return v
	a1 = power(cov)
	lam = (cov @ a1).dot(a1)
	shifted = Matrix(cov)
	for i in range(3):
		shifted[i][i] -= lam * 1.01
	n = power(shifted)  # 가장 작은 분산 = 두께 방향
	# 라벨 쪽을 앞으로
	lab = [p.index for p in me.polygons if me.materials[p.material_index].name.startswith('etiquette')]
	if lab:
		lc = sum((me.polygons[i].center for i in lab), Vector()) / len(lab)
		if (lc - c).dot(n) < 0:
			n = -n
	r = n.rotation_difference(Vector((0, -1, 0))).to_matrix().to_4x4()
	me.transform(Matrix.Translation(-c))
	me.transform(r)
	# 셔터(알루미늄)가 위로
	al = [p.center for p in me.polygons if me.materials[p.material_index].name.startswith('Allu')]
	if al:
		ac = sum(al, Vector()) / len(al)
		ang = math.atan2(ac.x, ac.z)
		me.transform(Matrix.Rotation(ang + math.pi, 4, 'Y'))  # 눈으로 확인: 셔터가 위, 라벨이 아래
	fit_static(ob, 0.78, 'x')
	set_label(ob, TEX / 'floppy_face.png')
	root = bpy.data.objects.new('Floppy_Root', None)
	bpy.context.scene.collection.objects.link(root)
	ob.parent = root


def build_disc() -> None:
	"""비밀 표지: 빙글 도는 CD."""
	objs = imp(SF / 'cd_jewel_case' / 'cd__jewel_case.glb')
	disc = [o for o in objs if o.type == 'MESH' and o.parent and o.parent.name.startswith('CD')]
	rest = [o for o in objs if o not in disc and o.type == 'MESH']
	keep = disc + [o for o in objs if o.type != 'MESH']
	for o in rest:
		bpy.data.objects.remove(o, do_unlink=True)
	ob = bake_join('Disc_Body', keep)
	# 원판 법선(X)을 -Y 로
	ob.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'Z'))
	fit_static(ob, 0.8, 'z', anchor='center')
	root = bpy.data.objects.new('Disc_Root', None)
	bpy.context.scene.collection.objects.link(root)
	ob.parent = root


def build_buildings() -> None:
	"""밤의 빌딩 12채: 한 메시를 건물별로 나눠 각각 바닥 가운데를 원점으로."""
	objs = imp(SF / 'low_poly_night_city_building_skyline' / 'low_poly_night_city_building_skyline.glb')
	ob = bake_join('Skyline', objs)
	bm = bmesh.new()
	bm.from_mesh(ob.data)
	bm.faces.ensure_lookup_table()
	# 연결 조각 → xy 가 겹치는 조각끼리 한 건물로
	seen = set()
	parts = []
	for f in bm.faces:
		if f.index in seen:
			continue
		stack = [f]
		seen.add(f.index)
		comp = []
		while stack:
			g = stack.pop()
			comp.append(g.index)
			for e in g.edges:
				for h in e.link_faces:
					if h.index not in seen:
						seen.add(h.index)
						stack.append(h)
		vs = {v.co.copy().freeze() for i in comp for v in bm.faces[i].verts}
		mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
		mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
		parts.append([comp, mn, mx])
	# 합치기(xy 겹침)
	merged = True
	while merged:
		merged = False
		for i in range(len(parts)):
			for j in range(i + 1, len(parts)):
				a, b = parts[i], parts[j]
				if a[1].x <= b[2].x and b[1].x <= a[2].x and a[1].y <= b[2].y and b[1].y <= a[2].y:
					a[0] += b[0]
					a[1] = Vector((min(a[1].x, b[1].x), min(a[1].y, b[1].y), min(a[1].z, b[1].z)))
					a[2] = Vector((max(a[2].x, b[2].x), max(a[2].y, b[2].y), max(a[2].z, b[2].z)))
					parts.pop(j)
					merged = True
					break
			if merged:
				break
	parts.sort(key=lambda p: -(p[2].z - p[1].z))
	print(f'[cyber] buildings: {len(parts)}', [round(p[2].z - p[1].z, 1) for p in parts])
	bm.free()
	src = ob.data
	for k, (comp, mn, mx) in enumerate(parts):
		bm2 = bmesh.new()
		bm2.from_mesh(src)
		bm2.faces.ensure_lookup_table()
		keep = set(comp)
		bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.index not in keep], context='FACES')
		me = bpy.data.meshes.new(f'Bldg_{k:02d}')
		bm2.to_mesh(me)
		bm2.free()
		for m in src.materials:
			me.materials.append(m)
		c = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
		me.transform(Matrix.Translation(-c))
		# 키를 1 로 정규화(코드에서 높이를 곱한다)
		h = mx.z - mn.z
		me.transform(Matrix.Diagonal((1 / h, 1 / h, 1 / h, 1)))
		o = bpy.data.objects.new(f'Bldg_{k:02d}', me)
		bpy.context.scene.collection.objects.link(o)
		o.location = (k * 0.6, 3, 0)
	bpy.data.objects.remove(ob, do_unlink=True)


def export() -> None:
	GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
	bpy.ops.export_scene.gltf(
		filepath=str(GLB_OUT),
		export_format='GLB',
		export_yup=True,
		export_apply=False,
		export_texcoords=True,
		export_normals=True,
		export_materials='EXPORT',
		export_image_format='WEBP',
		export_image_quality=82,
		export_animations=True,
		export_animation_mode='ACTIONS',
		export_draco_mesh_compression_enable=True,
		export_draco_mesh_compression_level=6,
		export_draco_position_quantization=14,
		export_draco_normal_quantization=10,
		export_draco_texcoord_quantization=12,
		export_cameras=False,
		export_lights=False,
	)
	print(f'[cyber] GLB {GLB_OUT.stat().st_size / 1024 / 1024:.2f} MB')


def render_preview() -> None:
	sc = bpy.context.scene
	for name, x in (('Guide_Root', -1.2), ('Cat_Root', 0.0), ('Floppy_Root', 1.0), ('Disc_Root', 2.0)):
		o = bpy.data.objects.get(name)
		if o:
			o.location.x += x
	d = bpy.data.objects.get('Disc_Root')
	if d:
		d.location.z += 0.6
	cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
	sc.collection.objects.link(cam)
	sc.camera = cam
	look = Vector((1.5, 1.5, 0.6))
	cam.location = look + Vector((0.5, -7.5, 1.3))
	cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
	cam.data.lens = 32
	w = bpy.data.worlds.new('W')
	sc.world = w
	w.use_nodes = True
	w.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.03, 0.12, 1)
	sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
	sun.data.energy = 3
	sun.rotation_euler = (math.radians(55), 0, math.radians(-25))
	sc.collection.objects.link(sun)
	sc.render.engine = 'BLENDER_EEVEE'
	sc.render.resolution_x, sc.render.resolution_y = 1600, 900
	PREVIEW.mkdir(parents=True, exist_ok=True)
	sc.render.filepath = str(PREVIEW / 'cyber_cast.png')
	bpy.ops.render.render(write_still=True)


def main() -> None:
	bpy.ops.wm.read_factory_settings(use_empty=True)
	build_guide()
	build_cat()
	build_floppy()
	build_disc()
	build_buildings()
	shrink(1024, keep=('Background_Night_Buildings',))  # 빌딩은 가까이서도 보여 2K 유지
	n = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
	print(f'[cyber] {len(bpy.data.objects)} objects, {n:,} faces, actions', [a.name for a in bpy.data.actions])
	if '--render' in sys.argv:
		render_preview()
	export()


if __name__ == '__main__':
	main()
