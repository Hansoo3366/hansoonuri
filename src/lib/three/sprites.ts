/**
 * 사이버 공간의 오리지널 복셀(픽셀 블록) 캐릭터.
 * 특정 게임의 캐릭터를 흉내 내지 않고, 한수누리 소품(CRT 모니터 · 플로피 디스크)에서 따온 자체 디자인이다.
 * 픽셀 지도(문자열 배열)의 칸 하나가 정육면체 하나가 되고, 면마다 밝기를 달리해 입체감을 낸다.
 */
import * as THREE from 'three';

/** 문자 → [색, 밝기]. 밝기 1 초과는 블룸으로 번진다 */
type Palette = Record<string, [number, number]>;

// 면 밝기: +x, -x, +y(윗면), -y, +z(앞면), -z
const FACE_SHADE = [0.62, 0.62, 1.15, 0.4, 1.0, 0.5];
let cube: THREE.BoxGeometry | null = null;
let mat: THREE.MeshBasicMaterial | null = null;

function shared() {
	if (!cube) {
		cube = new THREE.BoxGeometry(1, 1, 1);
		const cols: number[] = [];
		for (const k of FACE_SHADE) for (let v = 0; v < 4; v++) cols.push(k, k, k);
		cube.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
		mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
	}
	return { cube, mat: mat! };
}

/** 픽셀 지도를 복셀 InstancedMesh 로. 발바닥이 y=0, 가운데가 x=0 */
function voxels(map: string[], pal: Palette, size: number, depth: number, only?: (ch: string) => boolean) {
	const { cube, mat } = shared();
	const h = map.length;
	const w = Math.max(...map.map((r) => r.length));
	const cells: [number, number, string][] = [];
	map.forEach((row, j) => {
		[...row].forEach((ch, i) => {
			if (pal[ch] && (!only || only(ch))) cells.push([i, j, ch]);
		});
	});
	const mesh = new THREE.InstancedMesh(cube, mat, cells.length);
	const m4 = new THREE.Matrix4();
	const c = new THREE.Color();
	cells.forEach(([i, j, ch], k) => {
		m4.compose(
			new THREE.Vector3((i - (w - 1) / 2) * size, (h - 1 - j) * size + size / 2, 0),
			new THREE.Quaternion(),
			new THREE.Vector3(size, size, size * depth)
		);
		mesh.setMatrixAt(k, m4);
		const [hex, k2] = pal[ch];
		mesh.setColorAt(k, c.set(hex).multiplyScalar(k2));
	});
	mesh.instanceMatrix.needsUpdate = true;
	if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
	return mesh;
}

// ---------------------------------------------------------------- 누리봇 (안내 로봇)
const GUIDE = [
	'.....R......',
	'.....A......',
	'.CCCCCCCCCC.',
	'.CBBBBBBBBC.',
	'.CBGGBBGGBC.',
	'.CBGGBBGGBC.',
	'.CBBBBBBBBC.',
	'.CBBMMMMBBC.',
	'.CBBBBBBBBC.',
	'.CCCCCCCCCC.',
	'....NNNN....',
	'..DDDDDDDD..',
	'HDDLDDDDDDDH',
	'HDDDDDDDDDDH',
	'H.DDDDDDDD.H',
	'...DD..DD...',
	'...DD..DD...',
	'..PPP..PPP..'
];
const GUIDE_PAL: Palette = {
	R: [0xff2a5a, 2.2],
	A: [0xb8b0a0, 1],
	C: [0xe8e0cc, 1],
	B: [0x0000a8, 1],
	G: [0x55ffff, 1.9],
	M: [0xffff55, 1.4],
	N: [0x9a9282, 1],
	D: [0x3a3f66, 1],
	L: [0x55ff55, 1.8],
	H: [0xe8e0cc, 1],
	P: [0xff3cf0, 1.5]
};

export interface Guide {
	group: THREE.Group;
	eyes: THREE.InstancedMesh;
	led: THREE.InstancedMesh;
}

export function makeGuide(size = 0.068): Guide {
	const group = new THREE.Group();
	const body = voxels(GUIDE, GUIDE_PAL, size, 3, (ch) => ch !== 'G' && ch !== 'R');
	const eyes = voxels(GUIDE, GUIDE_PAL, size, 3.2, (ch) => ch === 'G');
	const led = voxels(GUIDE, GUIDE_PAL, size, 1.2, (ch) => ch === 'R');
	group.add(body, eyes, led);
	return { group, eyes, led };
}

// ---------------------------------------------------------------- 떠돌이들
const FLOPPY = [
	'BBBBBBBBBBB.',
	'BBSSSSSSBBBB',
	'BBSSSKSSBBBB',
	'BBSSSKSSBBBB',
	'BBSSSSSSBBBB',
	'BBBBBBBBBBBB',
	'BLLLLLLLLLLB',
	'BLEELLLLEELB',
	'BLEELLLLEELB',
	'BLLLLMMLLLLB',
	'BLLLLLLLLLLB',
	'BBBBBBBBBBBB',
	'.FF......FF.'
];
const FLOPPY_PAL: Palette = {
	B: [0x2a3cd0, 1.05],
	S: [0xc8c8d8, 1],
	K: [0x20202a, 1],
	L: [0xf2f2ea, 1],
	E: [0x101018, 1],
	M: [0xff3cf0, 1.5],
	F: [0xff3cf0, 1.5]
};

const CAT = [
	'.P.........P.',
	'.PP.......PP.',
	'.PPPPPPPPPPP.',
	'PPPPPPPPPPPPP',
	'PPWWPPPPPWWPP',
	'PPWKPPPPPWKPP',
	'PPPPPPNPPPPPP',
	'PPPPPMPMPPPPP',
	'.PPPPPPPPPPP.',
	'..P.P...P.P..'
];
const CAT_PAL: Palette = {
	P: [0x40f0ff, 1.25],
	W: [0xffffff, 1.3],
	K: [0x101018, 1],
	N: [0xff3cf0, 1.6],
	M: [0x101018, 1]
};

export type CritterKind = 'floppy' | 'cat';

/** scale 1 은 사이버 공간 크기. 책상 위 춤판에서는 아주 작게 쓴다 */
export function makeCritter(kind: CritterKind, scale = 1): THREE.Object3D {
	return kind === 'floppy'
		? voxels(FLOPPY, FLOPPY_PAL, 0.09 * scale, 1.6)
		: voxels(CAT, CAT_PAL, 0.085 * scale, 2.2);
}

// ---------------------------------------------------------------- 비밀 표지(물음표 블록)
const QBLOCK = [
	'YYYYYYYYYY',
	'YOOOOOOOOY',
	'YOOKKKKOOY',
	'YOKKOOKKOY',
	'YOOOOOKKOY',
	'YOOOOKKOOY',
	'YOOOKKOOOY',
	'YOOOOOOOOY',
	'YOOOKKOOOY',
	'YYYYYYYYYY'
];
const QBLOCK_PAL: Palette = {
	Y: [0xff3cf0, 1.5],
	O: [0x2a0a40, 1],
	K: [0xffff55, 1.9]
};

export function makeQuestionBlock(size = 0.12): THREE.Object3D {
	return voxels(QBLOCK, QBLOCK_PAL, size, 2.5);
}

// ---------------------------------------------------------------- 말풍선 · 하트
/** 글자 말풍선 스프라이트(바닥 가운데가 기준점). 높이 h(월드 단위) */
export function makeBubble(text: string, font: string, h = 0.5): THREE.Sprite {
	const fs = 34;
	const pad = 22;
	const cv = document.createElement('canvas');
	const c = cv.getContext('2d')!;
	c.font = `${fs}px ${font}`;
	const w = Math.ceil(c.measureText(text).width) + pad * 2;
	cv.width = w;
	cv.height = fs + pad * 2 + 18;
	const bh = fs + pad * 2;
	c.fillStyle = '#0000a8';
	c.fillRect(0, 0, w, bh);
	c.strokeStyle = '#55ffff';
	c.lineWidth = 4;
	c.strokeRect(2, 2, w - 4, bh - 4);
	c.beginPath();
	c.moveTo(w / 2 - 12, bh - 2);
	c.lineTo(w / 2, cv.height);
	c.lineTo(w / 2 + 12, bh - 2);
	c.closePath();
	c.fillStyle = '#55ffff';
	c.fill();
	c.font = `${fs}px ${font}`;
	c.fillStyle = '#ffff55';
	c.textBaseline = 'middle';
	c.fillText(text, pad, bh / 2 + 2);
	const tex = new THREE.CanvasTexture(cv);
	tex.colorSpace = THREE.SRGBColorSpace;
	const sp = new THREE.Sprite(
		new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })
	);
	sp.center.set(0.5, 0);
	sp.scale.set((h * cv.width) / cv.height, h, 1);
	sp.renderOrder = 10;
	return sp;
}

let heartTex: THREE.CanvasTexture | null = null;
/** 픽셀 하트 스프라이트 */
export function makeHeart(size = 0.3): THREE.Sprite {
	if (!heartTex) {
		const m = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
		const cv = document.createElement('canvas');
		cv.width = 7;
		cv.height = 6;
		const c = cv.getContext('2d')!;
		c.fillStyle = '#ff3cf0';
		m.forEach((r, j) => [...r].forEach((ch, i) => ch === 'X' && c.fillRect(i, j, 1, 1)));
		heartTex = new THREE.CanvasTexture(cv);
		heartTex.magFilter = THREE.NearestFilter;
		heartTex.minFilter = THREE.NearestFilter;
		heartTex.colorSpace = THREE.SRGBColorSpace;
	}
	const sp = new THREE.Sprite(
		new THREE.SpriteMaterial({
			map: heartTex,
			color: new THREE.Color(1.8, 1.8, 1.8),
			transparent: true,
			depthWrite: false,
			toneMapped: false,
			fog: false
		})
	);
	sp.scale.set(size, (size * 6) / 7, 1);
	return sp;
}
