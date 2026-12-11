/**
 * 장면 3: 사이버 공간(cyber). 게시판에 들어갈 때 동적 import() 로 불러온다.
 * 트론 · 신스웨이브 풍: 보랏빛 지평선 하늘과 별 · 줄무늬 해 · 와이어프레임 산 · 네온 격자 바닥 · 밤의 빌딩 · 글 패널 ·
 * 캐릭터 · 빌딩은 받은 3D 모델(cyber.glb, cyberModels.ts) ·
 * 복도 바깥 데이터 비(dataRain.ts) · 캐릭터 네온 림(neonRim.ts) · 캡처 없는 글은 지표 카드(postCard.ts) ·
 * pmndrs/postprocessing 블룸(mipmapBlur, luminanceThreshold 1.0 + HDR emissive) · 워프 진입.
 */
import * as THREE from 'three';
import {
	BloomEffect,
	ChromaticAberrationEffect,
	EffectComposer,
	EffectPass,
	RenderPass,
	VignetteEffect
} from 'postprocessing';
import { allDocs, postDocs, posts, site, type Doc } from '#lib/content.ts';
import { SECRET_KEY } from '#lib/eggs.svelte.ts';
import { FONT } from './crt';
import type { Pose } from './room';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { guideFace, loadCyberModels, type GuideModel, type Rigged } from './cyberModels';
import { makeBubble, makeHeart } from './sprites';
import { drawRichCard } from './postCard';
import { DataRain } from './dataRain';
import { addNeonRim } from './neonRim';
import { disposeScene } from './dispose';

type CritterKind = 'floppy' | 'cat';

const CYBER_FOV = 55;

/** 비밀 패널: 도움말 패널 뒤쪽 하늘에 떠 있다(글 목록 · 주소에는 없다) */
const SECRET_DOC: Doc = {
	key: SECRET_KEY,
	kind: 'help',
	path: '',
	where: '비밀 통로 (???)',
	title: '여기까지 오다니!',
	meta: '숨겨진 방을 찾았습니다',
	lines: [
		['축하', '당신은 진짜 PC통신 고수입니다.'],
		['힌트 1', '게시판 명령줄에 GAME 을 입력해 보세요.'],
		['힌트 2', 'CHAT 을 입력하면 누리봇과 수다를 떨 수 있어요.'],
		['힌트 3', '책상 위 소품들을 눌러 보세요. 키보드도요.'],
		['나가기', 'P 를 누르면 원래 자리로 돌아갑니다.']
	],
	links: [],
	images: [],
	description: ''
};
const SECRET_LIFT = 4.2;

/** 누리봇을 누르면 차례로 하는 말 */
const GUIDE_LINES = [
	'안녕! 나는 누리봇이야.',
	'패널을 누르면 그 글로 날아가.',
	'고양이는 쓰다듬으면 좋아해.',
	'도움말 패널 위 하늘을 봐.',
	'게시판에서 GAME 을 쳐 봐.',
	'CHAT 치면 나랑 수다 떨 수 있어.',
	'책상 위 키보드 눌러 봤어?',
	'삐빅. 간지러워!'
];
const WARP_FOV = 108;
const HDR = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k);

interface Panel {
	doc: Doc;
	group: THREE.Group;
	plane: THREE.Mesh;
	mat: THREE.ShaderMaterial;
	frameMat: THREE.MeshBasicMaterial;
	canvas: HTMLCanvasElement;
	tex: THREE.CanvasTexture;
	center: THREE.Vector3;
	ry: number;
	reveal: number;
	delay: number;
	focus: number;
	hover: number;
	image: HTMLImageElement | null;
}

// ---------------------------------------------------------------- 셰이더
const panelVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const panelFrag = /* glsl */ `
uniform sampler2D map;
uniform float uReveal;
uniform float uFocus;
varying vec2 vUv;
void main(){
	float cut = 1.0 - uReveal;
	if (vUv.y < cut) discard;
	vec3 col = texture2D(map, vUv).rgb * mix(0.5, 1.0, uFocus);
	float d = vUv.y - cut;
	col += vec3(0.4, 1.4, 1.5) * 2.2 * smoothstep(0.025, 0.0, d) * step(uReveal, 0.999);
	gl_FragColor = vec4(col, 1.0);
	#include <colorspace_fragment>
}`;

const gridVert = /* glsl */ `
varying vec3 vWorld;
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const gridFrag = /* glsl */ `
uniform float uTime;
uniform vec3 uCam;
uniform float uPulseZ;
varying vec3 vWorld;
float line(vec2 p, float size){
	vec2 g = abs(fract(p / size - 0.5) - 0.5) / fwidth(p / size);
	return 1.0 - min(min(g.x, g.y), 1.0);
}
float lineDist(vec2 p, float size){
	vec2 g = abs(fract(p / size - 0.5) - 0.5) / fwidth(p / size);
	return min(g.x, g.y);
}
void main(){
	vec2 p = vWorld.xz;
	float minor = line(p, 2.0);
	float dMajor = lineDist(p, 10.0);
	float major = 1.0 - min(dMajor, 1.0);
	float dist = length(vWorld.xz - uCam.xz);
	float fade = exp(-dist * 0.016);
	float near = exp(-dist * 0.05);
	// 트론/신스웨이브: 보라 잔선 + 시안 굵은 선, 굵은 선 둘레로 빛이 번진다
	vec3 col = vec3(0.5, 0.1, 0.95) * minor * 1.25;
	col += vec3(0.3, 1.0, 1.0) * (major * 2.6 + exp(-dMajor * 0.45) * 0.55 * near);
	// 바닥을 따라 흐르는 빛의 띠
	float pulse = exp(-abs(vWorld.z - uPulseZ) * 0.9) * (minor + major);
	col += vec3(0.4, 1.2, 1.3) * pulse * 1.6;
	col += vec3(0.01, 0.0, 0.05);
	// 멀어질수록 지평선의 보랏빛 안개로 녹아든다
	vec3 haze = vec3(0.2, 0.035, 0.24);
	gl_FragColor = vec4(mix(haze, col, fade), 1.0);
}`;

const skyVert = /* glsl */ `
varying vec3 vDir;
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vDir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`;
const skyFrag = /* glsl */ `
uniform float uTime;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
	vec3 d = normalize(vDir);
	float y = d.y;
	vec3 top = vec3(0.003, 0.003, 0.018);
	vec3 mid = vec3(0.07, 0.012, 0.16);
	vec3 hor = vec3(0.62, 0.1, 0.62);
	vec3 col = mix(hor, mid, smoothstep(0.0, 0.07, y));
	col = mix(col, top, smoothstep(0.07, 0.5, y));
	if (y < 0.0) col = mix(vec3(0.2, 0.035, 0.24), hor, smoothstep(-0.03, 0.0, y));
	// 지평선 위 얇은 빛줄(블룸으로 번진다)
	col += vec3(1.0, 0.3, 0.95) * 1.3 * exp(-abs(y) * 160.0);
	// 위쪽 하늘의 반짝이는 별(지평선 가까이는 노을에 묻힌다)
	vec2 sp = vec2(atan(d.z, d.x) * 120.0, asin(y) * 120.0);
	vec2 cell = floor(sp);
	float h = hash(cell);
	if (h > 0.985) {
		vec2 o = vec2(hash(cell + 7.1), hash(cell + 3.3)) - 0.5;
		float dd = length(fract(sp) - 0.5 - o * 0.5);
		float tw = 0.55 + 0.45 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
		vec3 sc = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.6, 0.95), step(0.993, h));
		col += sc * smoothstep(0.18, 0.0, dd) * tw * smoothstep(0.08, 0.3, y) * 1.4;
	}
	gl_FragColor = vec4(col, 1.0);
}`;

const sunFrag = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main(){
	vec2 p = vUv * 2.0 - 1.0;
	float r = length(p);
	if (r > 1.0) discard;
	float y = vUv.y;
	// 아래로 갈수록 두꺼워지며 천천히 내려가는 가로 틈
	float band = fract(y * 9.0 + uTime * 0.12);
	float gap = mix(0.0, 0.72, smoothstep(0.8, 0.12, y));
	if (band < gap) discard;
	vec3 col = mix(vec3(1.0, 0.12, 0.55), vec3(1.0, 0.86, 0.3), smoothstep(0.08, 0.92, y));
	col *= 1.12 * mix(0.75, 1.0, smoothstep(1.0, 0.9, r));
	gl_FragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------- 배경 산
/** 복도 양옆 먼 곳의 와이어프레임 산맥: 어두운 면 + 마젠타 선 */
function makeRidge(side: number, L: number): THREE.Object3D[] {
	const nx = 26;
	const nz = 9;
	const seed = side > 0 ? 3.7 : 9.1;
	const pts: number[] = [];
	for (let j = 0; j <= nz; j++) {
		const tz = j / nz;
		const z = -L - 45 - tz * 95;
		for (let i = 0; i <= nx; i++) {
			const tx = i / nx;
			const x = side * (20 + tx * 150);
			const n = 0.5 + 0.3 * Math.sin(x * 0.085 + seed) + 0.2 * Math.sin(x * 0.21 + z * 0.13 + seed * 2.3);
			const env = THREE.MathUtils.smoothstep(tx, 0.0, 0.3) * (0.35 + 0.65 * Math.sin(Math.PI * tz));
			const jitter = 0.8 + 0.4 * Math.abs(Math.sin(i * 12.9898 + j * 78.233 + seed));
			pts.push(x, Math.max(0, n) * 24 * env * jitter, z);
		}
	}
	const pos = new THREE.Float32BufferAttribute(pts, 3);
	const tri: number[] = [];
	const seg: number[] = [];
	const at = (i: number, j: number) => j * (nx + 1) + i;
	for (let j = 0; j <= nz; j++) {
		for (let i = 0; i <= nx; i++) {
			if (i < nx) seg.push(at(i, j), at(i + 1, j));
			if (j < nz) seg.push(at(i, j), at(i, j + 1));
			if (i < nx && j < nz) tri.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
		}
	}
	const fillGeo = new THREE.BufferGeometry();
	fillGeo.setAttribute('position', pos);
	fillGeo.setIndex(tri);
	const fillMat = new THREE.MeshBasicMaterial({ color: 0x07010f, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false });
	const fill = new THREE.Mesh(fillGeo, fillMat);
	fill.renderOrder = -2;
	const wireGeo = new THREE.BufferGeometry();
	wireGeo.setAttribute('position', pos);
	wireGeo.setIndex(seg);
	const wireMat = new THREE.LineBasicMaterial({ color: HDR(0xff3cf0, 1.15), depthTest: false, depthWrite: false, fog: false, toneMapped: false });
	const wire = new THREE.LineSegments(wireGeo, wireMat);
	wire.renderOrder = -1;
	return [fill, wire];
}

// ---------------------------------------------------------------- 캔버스 그리기
function wrap(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
	const out: string[] = [];
	let line = '';
	for (const word of text.split(' ')) {
		const t = line ? `${line} ${word}` : word;
		if (c.measureText(t).width <= maxW) {
			line = t;
			continue;
		}
		if (line) out.push(line);
		let w = word;
		while (c.measureText(w).width > maxW && w.length > 1) {
			let n = w.length - 1;
			while (n > 1 && c.measureText(w.slice(0, n)).width > maxW) n--;
			out.push(w.slice(0, n));
			w = w.slice(n);
		}
		line = w;
	}
	if (line) out.push(line);
	return out;
}

/** 작업실 글 패널: 화면 캡처가 있으면 꽉 차게, 없으면 지표 · 도구 흐름 · 결과 로그 카드(postCard.ts) */
function drawPostCard(c: CanvasRenderingContext2D, p: Panel, W: number, H: number, hasImg: boolean, portrait: boolean) {
	const d = p.doc;
	if (hasImg && p.image) {
		// cover: 패널 전체를 채우고 넘치는 쪽은 잘라낸다(세로로 넘치면 위쪽 기준)
		const img = p.image;
		const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
		const sw = W / s;
		const sh = H / s;
		c.drawImage(img, (img.naturalWidth - sw) / 2, 0, sw, sh, 0, 0, W, H);
		c.strokeStyle = '#55ffff';
		c.lineWidth = 6;
		c.strokeRect(3, 3, W - 6, H - 6);
		return;
	}
	const post = posts.find((x) => String(x.no) === d.key);
	if (post) drawRichCard(c, post, W, H, portrait);
}

function drawPanel(p: Panel, portrait: boolean): void {
	const cv = p.canvas;
	const c = cv.getContext('2d')!;
	const d = p.doc;
	const W = cv.width;
	const H = cv.height;
	const pad = portrait ? 46 : 58;
	c.setLineDash([]);
	c.textAlign = 'left';
	c.fillStyle = '#0000a8';
	c.fillRect(0, 0, W, H);
	c.strokeStyle = '#d4d6ea';
	c.lineWidth = 4;
	c.strokeRect(8, 8, W - 16, H - 16);
	c.strokeRect(18, 18, W - 36, H - 36);
	c.fillStyle = '#55ffff';
	c.fillRect(20, 20, W - 40, 50);
	c.fillStyle = '#000';
	c.font = `28px ${FONT}`;
	c.textBaseline = 'middle';
	c.fillText(`[■] ${d.where}`, pad - 18, 46);
	if (site.sample && d.kind !== 'help' && d.kind !== 'post') {
		c.textAlign = 'right';
		c.fillText('예시', W - pad + 18, 46);
		c.textAlign = 'left';
	}

	const hasImg = !!(p.image && p.image.complete && p.image.naturalWidth);
	// 작업실 글: 자세한 내용은 읽기 창에 있으니 패널에는 화면 캡처만
	if (d.kind === 'post' && d.sections) {
		drawPostCard(c, p, W, H, hasImg, portrait);
		c.fillStyle = 'rgba(0,0,0,.13)';
		for (let s = 0; s < H; s += 4) c.fillRect(0, s, W, 1);
		p.tex.needsUpdate = true;
		return;
	}
	const imgArea = hasImg ? (portrait ? { w: W - pad * 2, h: H * 0.28 } : { w: W * 0.36, h: 0 }) : null;
	const textW = W - pad * 2 - (imgArea && !portrait ? imgArea.w + 24 : 0);
	const bottom = H - pad - 40 - (imgArea && portrait ? imgArea.h + 16 : 0);

	// 본문이 넘치면 글자를 줄여 맞춘다
	let fs = portrait ? 36 : 32;
	let titleFs = 54;
	const layout = (dry: boolean): number => {
		let y = 102;
		c.textBaseline = 'top';
		c.fillStyle = '#ffff55';
		c.font = `${titleFs}px ${FONT}`;
		for (const l of wrap(c, d.title, textW)) {
			if (!dry) c.fillText(l, pad, y);
			y += Math.round(titleFs * 1.22);
		}
		c.fillStyle = '#8a8cc0';
		c.font = `26px ${FONT}`;
		y += 4;
		for (const l of wrap(c, d.meta, textW)) {
			if (!dry) c.fillText(l, pad, y);
			y += 36;
		}
		if (!dry) {
			c.setLineDash([8, 8]);
			c.strokeStyle = '#8a8cc0';
			c.lineWidth = 2;
			c.beginPath();
			c.moveTo(pad, y + 12);
			c.lineTo(pad + textW, y + 12);
			c.stroke();
			c.setLineDash([]);
		}
		y += 36;
		const lh = Math.round(fs * 1.45);
		const dtW = portrait ? 0 : Math.round(fs * 6.2);
		c.font = `${fs}px ${FONT}`;
		const rows: [string, string][] = [
			...d.lines,
			...d.links
				.filter((l) => !d.lines.some((x) => x[0] === l.label))
				.map((l) => [l.label, l.url.replace(/^https?:\/\//, '')] as [string, string])
		];
		for (const [k, v] of rows) {
			if (!dry) {
				c.fillStyle = '#55ffff';
				c.fillText(k, pad, y);
			}
			if (portrait) y += lh;
			c.fillStyle = '#d4d6ea';
			for (const t of wrap(c, v, textW - dtW)) {
				if (!dry) c.fillText(t, pad + dtW, y);
				y += lh;
			}
			y += portrait ? 8 : 12;
		}
		return y;
	};
	while (layout(true) > bottom && fs > 18) {
		fs -= 2;
		if (titleFs > 40) titleFs -= 3;
	}
	layout(false);

	if (hasImg && imgArea && p.image) {
		const img = p.image;
		const boxX = portrait ? pad : W - pad - imgArea.w;
		const boxY = portrait ? bottom + 8 : 110;
		const boxH = portrait ? imgArea.h : H - 110 - pad - 56;
		const s = Math.min(imgArea.w / img.naturalWidth, boxH / img.naturalHeight);
		const iw = img.naturalWidth * s;
		const ih = img.naturalHeight * s;
		c.drawImage(img, boxX + (imgArea.w - iw) / 2, boxY + (boxH - ih) / 2, iw, ih);
		c.strokeStyle = '#55ffff';
		c.lineWidth = 3;
		c.strokeRect(boxX + (imgArea.w - iw) / 2, boxY + (boxH - ih) / 2, iw, ih);
	}

	c.fillStyle = 'rgba(0,0,0,.13)';
	for (let s = 0; s < H; s += 4) c.fillRect(0, s, W, 1);
	p.tex.needsUpdate = true;
}

// ---------------------------------------------------------------- 장면
export class CyberScene {
	readonly scene = new THREE.Scene();
	private panels = new Map<string, Panel>();
	private pickables: THREE.Mesh[] = [];
	private composer: EffectComposer | null = null;
	private bloom: BloomEffect | null = null;
	private ca: ChromaticAberrationEffect | null = null;
	private gridMat: THREE.ShaderMaterial;
	private streaks: THREE.LineSegments;
	private sky: THREE.Mesh;
	private sunMat: THREE.ShaderMaterial;
	private portal: THREE.Mesh;
	private portrait: boolean;
	private PW = 4;
	private PH = 3;
	private CY = 2.6;
	private focusKey: string | null = null;
	/** 오른쪽 읽기 창이 덮는 화면 비율(0~1). 패널은 남은 왼쪽에 맞춰 놓는다 */
	private dockFrac = 0;
	private dockBottom = false;
	private warp = 0;
	private sinceEnter = 0;
	private length: number;
	private camPos = new THREE.Vector3();
	/** updateCharacters 스크래치(매 프레임 새로 만들지 않는다) */
	private sv = {
		n: new THREE.Vector3(),
		right: new THREE.Vector3(),
		target: new THREE.Vector3(),
		d: new THREE.Vector3(),
		a: new THREE.Vector2(),
		b: new THREE.Vector2(),
		ab: new THREE.Vector2(),
		p: new THREE.Vector2(),
		q: new THREE.Vector2()
	};
	private hoverKey: string | null = null;
	/** 누리봇: 보고 있는 패널 옆으로 걸어오는 안내 로봇 */
	private guide = { group: new THREE.Group(), model: null as GuideModel | null };
	/** 누리봇 얼굴(초록 인광 화면): 뜬 눈 · 감은 눈 */
	private faces: THREE.CanvasTexture[] = [];
	private guideWalkK = 0;
	private guideHeading = 0;
	private guideYaw = 0;
	private guidePos = new THREE.Vector3(0, 0, 12);
	/** 복도를 뛰어다니는 떠돌이들 */
	private critters: {
		obj: THREE.Object3D;
		rig: Rigged | null;
		kind: CritterKind;
		x: number;
		z: number;
		dir: number;
		speed: number;
		phase: number;
		vis: number;
		/** 누르면 깡총 돌기(남은 시간) */
		spin: number;
	}[] = [];
	private guideLine = 0;
	private guideSpin = 0;
	private bubble: { s: THREE.Sprite; t: number } | null = null;
	private hearts: { s: THREE.Sprite; v: THREE.Vector3; t: number }[] = [];
	/** 비밀 표지: 도움말 패널 옆에서 빙글 도는 CD */
	private qblock = new THREE.Group();
	/** 복도 바깥 한글 자모 · 16진수 데이터 비(InstancedMesh 1 드로우콜) */
	private rain: DataRain;

	constructor(
		private readonly renderer: THREE.WebGLRenderer,
		private readonly camera: THREE.PerspectiveCamera,
		private lite: boolean,
		aspect: number
	) {
		this.portrait = aspect < 0.85;
		if (this.portrait) this.setPortraitDims();
		const s = this.scene;
		s.background = new THREE.Color(0x02020a);
		s.fog = new THREE.FogExp2(0x0c0318, 0.02);
		this.length = 10 + postDocs.length * 9 + 16;
		const L = this.length;

		// --- 배경: 보랏빛 지평선 하늘 · 줄무늬 해 · 와이어프레임 산 (트론 · 신스웨이브 풍) ---
		// 먼 배경은 깊이 정밀도가 낮아 깊이 검사 없이 가장 먼저 그리고, 나머지가 그 위를 덮는다.
		this.sky = new THREE.Mesh(
			new THREE.SphereGeometry(300, 32, 16),
			new THREE.ShaderMaterial({
				uniforms: { uTime: { value: 0 } },
				vertexShader: skyVert,
				fragmentShader: skyFrag,
				side: THREE.BackSide,
				depthTest: false,
				depthWrite: false
			})
		);
		this.sky.renderOrder = -4;
		this.sky.frustumCulled = false;
		s.add(this.sky);
		const R = 26;
		this.sunMat = new THREE.ShaderMaterial({
			uniforms: { uTime: { value: 0 } },
			vertexShader: panelVert,
			fragmentShader: sunFrag,
			depthTest: false,
			depthWrite: false
		});
		const sun = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), this.sunMat);
		sun.position.set(0, R * 0.52, -L - 150);
		sun.renderOrder = -3;
		s.add(sun);
		for (const side of [-1, 1]) s.add(...makeRidge(side, L));

		// --- 네온 격자 바닥 ---
		this.gridMat = new THREE.ShaderMaterial({
			uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uPulseZ: { value: 0 } },
			vertexShader: gridVert,
			fragmentShader: gridFrag
		});
		const grid = new THREE.Mesh(new THREE.PlaneGeometry(320, L + 220), this.gridMat);
		grid.rotation.x = -Math.PI / 2;
		grid.position.z = -L / 2;
		s.add(grid);

		// --- 데이터 비: 복도 바깥에 한글 자모 · 16진수가 흘러내린다(저사양 1/3, 움직임 줄이기면 느리게) ---
		const slow = matchMedia('(prefers-reduced-motion: reduce)').matches;
		this.rain = new DataRain(L, 300, lite, slow);
		s.add(this.rain.mesh);

		// --- 조명: 받은 모델(PBR)용. 보랏빛 하늘 + 해 쪽에서 오는 분홍 역광 + 약한 환경 반사 ---
		const pmrem = new THREE.PMREMGenerator(renderer);
		s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
		s.environmentIntensity = 0.35;
		pmrem.dispose();
		s.add(new THREE.HemisphereLight(0x9c8cff, 0x1a0830, 1.4));
		const key = new THREE.DirectionalLight(0xffe6ff, 1.6);
		key.position.set(3, 6, 8);
		s.add(key);
		const rim = new THREE.DirectionalLight(0xff4ccf, 1.2);
		rim.position.set(0, 3, -10);
		s.add(rim);

		// --- 워프: 화면 포털과 속도선 ---
		this.portal = new THREE.Mesh(
			new THREE.PlaneGeometry(60, 40),
			new THREE.MeshBasicMaterial({ color: 0x0000a8, transparent: true, depthWrite: false, fog: false })
		);
		this.portal.position.set(0, 3, 18.2);
		this.portal.visible = false;
		s.add(this.portal);
		const sp: number[] = [];
		for (let i = 0; i < 420; i++) {
			const a = Math.random() * Math.PI * 2;
			const r = 2.5 + Math.random() * 14;
			const x = Math.cos(a) * r;
			const y = 3 + Math.sin(a) * r * 0.7;
			const z = 22 - Math.random() * (L + 30);
			const len = 3 + Math.random() * 9;
			sp.push(x, y, z, x, y, z - len);
		}
		const sg = new THREE.BufferGeometry();
		sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
		this.streaks = new THREE.LineSegments(
			sg,
			new THREE.LineBasicMaterial({
				color: HDR(0x9ffcff, 2.4),
				transparent: true,
				opacity: 0,
				depthWrite: false,
				blending: THREE.AdditiveBlending,
				toneMapped: false,
				fog: false
			})
		);
		this.streaks.visible = false;
		s.add(this.streaks);

		// --- 패널 ---
		this.buildPanels();
		this.setupComposer();

		// --- 캐릭터: 자리만 먼저 잡고 모델은 loadModels() 가 채운다 ---
		this.guide.group.position.copy(this.guidePos);
		s.add(this.guide.group);
		const kinds: CritterKind[] = ['floppy', 'cat'];
		kinds.forEach((kind, i) => {
			const obj = new THREE.Group();
			s.add(obj);
			this.critters.push({
				obj,
				rig: null,
				kind,
				spin: 0,
				x: (Math.random() * 2 - 1) * 1.6,
				z: 8 - ((i + Math.random()) / kinds.length) * (L + 8),
				dir: Math.random() < 0.5 ? -1 : 1,
				speed: 0.9 + Math.random() * 0.9,
				phase: Math.random() * 6,
				vis: 1
			});
		});
		s.add(this.qblock);

		// 폰트가 늦게 오면 패널을 다시 그린다
		if (document.fonts?.load) {
			void document.fonts
				.load(`32px Galmuri11`, '가1')
				.then(() => {
					this.redrawPanels();
					this.rain.redraw();
				})
				.catch(() => {});
		}
	}

	/** 받은 모델(cyber.glb)을 불러와 캐릭터 자리 · 빌딩을 채운다 */
	async loadModels(): Promise<void> {
		const m = await loadCyberModels();
		const s = this.scene;
		const L = this.length;

		// 누리봇: TV 화면에 초록 인광 얼굴
		const g = m.guide();
		this.guide.model = g;
		this.guide.group.add(g.root);
		this.faces = [g.screen?.map as THREE.CanvasTexture, guideFace(false)];
		if (g.screen) g.screen.emissiveIntensity = 1.5;
		// 신스웨이브 세계에 맞게 캐릭터마다 시안 · 마젠타 네온 테두리
		addNeonRim(g.root, 1.4, g.screen ? [g.screen] : []);

		for (const c of this.critters) {
			if (c.kind === 'cat') {
				c.rig = m.cat();
				c.obj.add(c.rig.root);
			} else {
				c.obj.add(m.floppy());
			}
			addNeonRim(c.obj, 1.2);
		}
		this.qblock.add(m.disc());

		// 밤의 빌딩: 13가지 모양을 복도 양옆 · 먼 끝에 흩어 놓는다(창문 불빛은 블룸으로 번진다)
		const kinds = m.buildings;
		const count = 80 + postDocs.length * 2;
		const per: THREE.Matrix4[][] = kinds.map(() => []);
		const q = new THREE.Quaternion();
		const up = new THREE.Vector3(0, 1, 0);
		for (let i = 0; i < count; i++) {
			const far = i % 4 === 0;
			// 먼 건물은 복도 끝의 해를 가리지 않도록 가운데를 비운다
			const x = (Math.random() < 0.5 ? -1 : 1) * (far ? 14 + Math.random() * 34 : 16 + Math.random() * 30);
			const z = far ? -L - 8 - Math.random() * 46 : 14 - Math.random() * (L + 10);
			const h = far ? 16 + Math.random() * 26 : 8 + Math.random() * 16;
			q.setFromAxisAngle(up, Math.floor(Math.random() * 4) * (Math.PI / 2));
			per[i % kinds.length].push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(h, h, h)));
		}
		kinds.forEach((b, k) => {
			const mat = (b.material as THREE.MeshStandardMaterial).clone();
			mat.emissiveIntensity = 2.4;
			const inst = new THREE.InstancedMesh(b.geometry, mat, per[k].length);
			per[k].forEach((m4, j) => inst.setMatrixAt(j, m4));
			inst.instanceMatrix.needsUpdate = true;
			inst.computeBoundingSphere();
			s.add(inst);
		});
		this.renderer.compile(s, this.camera);
	}

	private setPortraitDims() {
		this.PW = 3;
		this.PH = 4;
		this.CY = 3.1;
	}

	private panelPlacement(i: number, doc: Doc): { x: number; z: number; ry: number } {
		if (doc.kind === 'post') {
			const left = i % 2 === 0;
			return { x: left ? -4.6 : 4.6, z: -10 - i * 9, ry: left ? 0.38 : -0.38 };
		}
		if (doc.kind === 'about') return { x: -10, z: -2, ry: 0.95 };
		if (doc.kind === 'contact') return { x: 10, z: -2, ry: -0.95 };
		if (doc.key === SECRET_KEY) return { x: 0, z: -(10 + postDocs.length * 9 + 6) - 12, ry: 0 };
		return { x: 0, z: -(10 + postDocs.length * 9 + 6), ry: 0 };
	}

	private buildPanels() {
		const frameColor = HDR(0x55ffff, 2.4);
		const dimLine = new THREE.LineBasicMaterial({ color: 0x3050e0, toneMapped: false });
		const stemMat = new THREE.LineBasicMaterial({ color: HDR(0x55ffff, 1.6), toneMapped: false });
		const unit = new THREE.PlaneGeometry(1, 1);
		// 자기소개는 게시판 화면의 탭이라 3D 패널을 만들지 않는다
		[...allDocs.filter((d) => d.kind !== 'about'), SECRET_DOC].forEach((doc, i) => {
			const { x, z, ry } = this.panelPlacement(i, doc);
			const secret = doc.key === SECRET_KEY;
			const y = this.CY + (secret ? SECRET_LIFT : 0);
			const g = new THREE.Group();
			const canvas = document.createElement('canvas');
			canvas.width = this.portrait ? 768 : 1024;
			canvas.height = this.portrait ? 1024 : 768;
			const tex = new THREE.CanvasTexture(canvas);
			tex.colorSpace = THREE.SRGBColorSpace;
			tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
			const mat = new THREE.ShaderMaterial({
				uniforms: { map: { value: tex }, uReveal: { value: 1 }, uFocus: { value: 0 } },
				vertexShader: panelVert,
				fragmentShader: panelFrag,
				side: THREE.FrontSide
			});
			const plane = new THREE.Mesh(unit, mat);
			plane.scale.set(this.PW, this.PH, 1);
			plane.userData.key = doc.key;
			g.add(plane);
			// 클릭 영역: 패널보다 넉넉한 보이지 않는 판(받침대까지 포함)
			const hitArea = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ visible: false }));
			hitArea.scale.set(this.PW * 1.25, this.PH * 1.25 + (secret ? 0 : this.CY * 0.6), 1);
			hitArea.position.y = secret ? 0 : -this.CY * 0.3;
			hitArea.userData.key = doc.key;
			g.add(hitArea);
			this.pickables.push(hitArea);

			// 빛나는 테두리(HDR → 블룸)
			const frameMat = new THREE.MeshBasicMaterial({
				color: secret ? HDR(0xff3cf0, 2.4) : frameColor.clone(),
				toneMapped: false
			});
			const t = 0.05;
			const fw = this.PW + 0.3;
			const fh = this.PH + 0.3;
			for (const [w, h, px, py] of [
				[fw, t, 0, fh / 2],
				[fw, t, 0, -fh / 2],
				[t, fh, -fw / 2, 0],
				[t, fh, fw / 2, 0]
			]) {
				const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), frameMat);
				bar.position.set(px, py, 0.02);
				g.add(bar);
			}
			const box = new THREE.LineSegments(
				new THREE.EdgesGeometry(new THREE.BoxGeometry(fw, fh, 0.5)),
				stemMat
			);
			box.position.z = -0.28;
			g.add(box);
			for (let k = 1; k <= 3; k++) {
				const gh = new THREE.LineSegments(
					new THREE.EdgesGeometry(new THREE.PlaneGeometry(fw, fh)),
					dimLine
				);
				gh.position.z = -0.5 - k * 0.45;
				g.add(gh);
			}
			const stem = new THREE.Line(
				new THREE.BufferGeometry().setFromPoints([
					new THREE.Vector3(0, -this.PH / 2 - 0.15, -0.28),
					new THREE.Vector3(0, -this.CY, -0.28)
				]),
				stemMat
			);
			if (!secret) g.add(stem);
			const base = new THREE.LineLoop(
				new THREE.BufferGeometry().setFromPoints([
					new THREE.Vector3(-1, -this.CY + 0.02, 0.7),
					new THREE.Vector3(1, -this.CY + 0.02, 0.7),
					new THREE.Vector3(1, -this.CY + 0.02, -1.3),
					new THREE.Vector3(-1, -this.CY + 0.02, -1.3)
				]),
				stemMat
			);
			if (!secret) g.add(base);
			g.position.set(x, y, z);
			g.rotation.y = ry;
			this.scene.add(g);

			const panel: Panel = {
				doc,
				group: g,
				plane,
				mat,
				frameMat,
				canvas,
				tex,
				center: new THREE.Vector3(x, y, z),
				ry,
				reveal: 1,
				delay: 0,
				focus: 0,
				hover: 0,
				image: null
			};
			if (doc.images.length) {
				const img = new Image();
				img.decoding = 'async';
				img.onload = () => drawPanel(panel, this.portrait);
				img.src = doc.images[0].src;
				panel.image = img;
			}
			this.panels.set(doc.key, panel);
			drawPanel(panel, this.portrait);
		});
	}

	private redrawPanels() {
		for (const p of this.panels.values()) drawPanel(p, this.portrait);
	}

	private setupComposer() {
		this.composer?.dispose();
		this.composer = null;
		this.bloom = null;
		this.ca = null;
		if (this.lite) return;
		const composer = new EffectComposer(this.renderer, {
			frameBufferType: THREE.HalfFloatType,
			multisampling: Math.min(4, this.renderer.capabilities.maxSamples)
		});
		composer.addPass(new RenderPass(this.scene, this.camera));
		this.bloom = new BloomEffect({
			mipmapBlur: true,
			luminanceThreshold: 1.0,
			luminanceSmoothing: 0.03,
			intensity: 0.9,
			radius: 0.72,
			levels: 8
		});
		const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.55 });
		composer.addPass(new EffectPass(this.camera, this.bloom, vignette));
		this.ca = new ChromaticAberrationEffect({
			offset: new THREE.Vector2(0, 0),
			radialModulation: true,
			modulationOffset: 0.15
		});
		composer.addPass(new EffectPass(this.camera, this.ca));
		this.composer = composer;
	}

	setLite(on: boolean): void {
		if (this.lite === on) return;
		this.lite = on;
		this.rain.setLite(on);
		this.setupComposer();
	}

	setSize(w: number, h: number): void {
		this.composer?.setSize(w, h);
	}

	/** 세로/가로가 바뀌면 패널 비율과 캔버스를 다시 만든다 */
	relayout(aspect: number): void {
		const portrait = aspect < 0.85;
		if (portrait === this.portrait) return;
		this.portrait = portrait;
		if (portrait) this.setPortraitDims();
		else {
			this.PW = 4;
			this.PH = 3;
			this.CY = 2.6;
		}
		for (const p of this.panels.values()) {
			this.scene.remove(p.group);
			p.tex.dispose();
		}
		this.panels.clear();
		this.pickables = [];
		this.buildPanels();
	}

	// ------------------------------------------------------------ 카메라 포즈
	viewPose(key: string, aspect: number): Pose {
		const p = this.panels.get(key) ?? [...this.panels.values()][0];
		const tan = Math.tan(THREE.MathUtils.degToRad(CYBER_FOV / 2));
		const portrait = aspect < 0.85;
		// 읽기 창이 오른쪽을 덮으면 남은 폭에 패널이 들어가도록 조금 물러선다
		const fitAspect = portrait ? aspect : aspect * (1 - this.dockFrac);
		const d =
			(this.dockBottom
				? // 아래 읽기 창 위쪽(화면 높이의 약 44%)에 패널이 통째로 들어오게
					Math.max(this.PH / 2 / tan / 0.4, this.PW / 2 / (tan * fitAspect) / 0.9)
				: Math.max(this.PH / 2 / tan, this.PW / 2 / (tan * fitAspect)) *
					(portrait ? 1.16 : this.dockFrac ? 1.68 : 1.52));
		const ang = this.dockFrac || this.dockBottom ? p.ry : p.ry - Math.sign(p.ry) * Math.min(Math.abs(p.ry), 0.12);
		const pos = p.center.clone().add(new THREE.Vector3(Math.sin(ang) * d, 0, Math.cos(ang) * d));
		// 하단 명령줄 높이만큼 살짝 아래를 보고, 통로(가운데) 쪽으로 시선을 조금 돌려
		// 멀리 있는 다른 패널이 화면 가장자리에 보이게 한다(클릭해서 이동).
		const look = p.center.clone().add(new THREE.Vector3(0, -0.12, 0));
		if (!portrait && !this.dockFrac && Math.abs(p.center.x) > 0.5) {
			const right = new THREE.Vector3(Math.cos(p.ry), 0, -Math.sin(p.ry));
			const toward = Math.sign(-p.center.x) * Math.sign(right.x || 1);
			look.addScaledVector(right, toward * this.PW * 0.2);
			pos.addScaledVector(right, toward * this.PW * 0.2);
		}
		return { pos, look, fov: CYBER_FOV };
	}

	warpStart(): Pose {
		return {
			pos: new THREE.Vector3(0, 3, 20),
			look: new THREE.Vector3(0, 2.8, -20),
			fov: WARP_FOV
		};
	}

	focus(key: string): void {
		this.focusKey = key;
	}

	/** f: 옆 읽기 창이 차지하는 가로 비율. bottom: 세로 화면에서 아래 읽기 창이 떠 있는지 */
	setDockFrac(f: number, bottom = false): void {
		this.dockFrac = this.portrait ? 0 : Math.max(0, Math.min(0.6, f));
		this.dockBottom = bottom;
	}

	/** 진입 연출: 패널들이 위에서부터 차례로 그려진다 */
	beginWarp(): void {
		this.warp = 1;
		this.sinceEnter = 0;
		this.portal.visible = true;
		this.streaks.visible = true;
		const order = [...this.panels.values()].sort(
			(a, b) => (a.doc.key === this.focusKey ? -1 : 0) - (b.doc.key === this.focusKey ? -1 : 0) || b.center.z - a.center.z
		);
		order.forEach((p, i) => {
			p.reveal = 0;
			p.delay = 0.35 + i * 0.08;
		});
	}

	setWarp(k: number): void {
		this.warp = 1 - k;
	}

	/** 지금 보는 패널(skip)은 건너뛰고, 그 뒤에 걸린 다른 패널을 고른다 */
	pick(ray: THREE.Raycaster, skip?: string | null): string | null {
		for (const hit of ray.intersectObjects(this.pickables, false)) {
			const key = hit.object.userData.key as string;
			if (key !== skip) return key;
		}
		return null;
	}

	setHover(key: string | null): void {
		this.hoverKey = key;
	}

	/** 누리봇 · 떠돌이 · 물음표 블록을 눌렀는지 */
	pickChar(ray: THREE.Raycaster): string | null {
		const objs: THREE.Object3D[] = [this.guide.group, this.qblock];
		this.critters.forEach((c) => c.vis > 0.5 && objs.push(c.obj));
		const hit = ray.intersectObjects(objs, true)[0];
		if (!hit) return null;
		let o: THREE.Object3D | null = hit.object;
		while (o) {
			if (o === this.guide.group) return 'guide';
			if (o === this.qblock) return 'qblock';
			const i = this.critters.findIndex((c) => c.obj === o);
			if (i >= 0) return `critter:${i}`;
			o = o.parent;
		}
		return null;
	}

	/** 캐릭터 반응. 어떤 캐릭터였는지 돌려준다(효과음용) */
	poke(key: string): 'guide' | CritterKind | 'qblock' | null {
		if (key === 'qblock') return 'qblock';
		if (key === 'guide') {
			this.guideSpin = 0.7;
			if (this.bubble) {
				this.scene.remove(this.bubble.s);
				this.bubble.s.material.map?.dispose();
				this.bubble.s.material.dispose();
			}
			const line = GUIDE_LINES[this.guideLine++ % GUIDE_LINES.length];
			this.bubble = { s: makeBubble(line, FONT, 0.42), t: 3.2 };
			this.scene.add(this.bubble.s);
			return 'guide';
		}
		const c = this.critters[Number(key.split(':')[1])];
		if (!c) return null;
		c.spin = 0.6;
		if (c.kind === 'cat') {
			for (let i = 0; i < 5; i++) {
				const h = makeHeart(0.22 + Math.random() * 0.1);
				h.position.copy(c.obj.position).add(new THREE.Vector3(0, 0.75, 0));
				this.scene.add(h);
				this.hearts.push({
					s: h,
					v: new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6),
					t: 1.3
				});
			}
		}
		return c.kind;
	}

	// ------------------------------------------------------------ 갱신 · 렌더
	update(dt: number, t: number): void {
		this.sinceEnter += dt;
		const cam = this.camera.position;
		this.camPos.copy(cam);
		this.gridMat.uniforms.uTime.value = t;
		this.rain.update(t);
		(this.gridMat.uniforms.uCam.value as THREE.Vector3).copy(cam);
		this.gridMat.uniforms.uPulseZ.value = 14 - ((t * 3) % (this.length + 40));
		this.sky.position.copy(cam);
		((this.sky.material as THREE.ShaderMaterial).uniforms.uTime as { value: number }).value = t;
		this.sunMat.uniforms.uTime.value = t;

		for (const p of this.panels.values()) {
			if (p.reveal < 1 && this.sinceEnter > p.delay) p.reveal = Math.min(1, p.reveal + dt / 0.55);
			const target = p.doc.key === this.focusKey ? 1 : 0;
			p.focus += (target - p.focus) * Math.min(1, dt * 4);
			p.mat.uniforms.uReveal.value = p.reveal;
			p.mat.uniforms.uFocus.value = p.focus;
			const hov = p.doc.key === this.hoverKey && p.doc.key !== this.focusKey;
			p.hover += ((hov ? 1 : 0) - p.hover) * Math.min(1, dt * 10);
			const k = 0.9 + 1.4 * p.focus;
			// 마우스가 올라가면 마젠타로 빛나며 살짝 커진다
			if (p.doc.key === SECRET_KEY) p.frameMat.color.setRGB(2.2 * k * 0.6 + 1.2 * p.hover, 0.3, 2.1 * k * 0.6 + 0.6 * p.hover);
			else p.frameMat.color.setRGB(0.33 * k + 1.9 * p.hover, 1.0 * k - 0.6 * p.hover, 1.0 * k + 0.6 * p.hover);
			p.group.scale.setScalar(1 + 0.06 * p.hover);
			p.group.position.y = p.center.y;
		}

		this.updateCharacters(dt, t);

		// 워프 연출: 포털 통과 · 속도선 · 색수차
		const pm = this.portal.material as THREE.MeshBasicMaterial;
		pm.opacity = THREE.MathUtils.smoothstep(cam.z, 16.6, 19.6);
		this.portal.visible = pm.opacity > 0.001;
		const sm = this.streaks.material as THREE.LineBasicMaterial;
		sm.opacity = Math.min(1, this.warp * 1.4);
		this.streaks.visible = sm.opacity > 0.01;
		if (this.ca) {
			const o = 0.0035 * this.warp;
			this.ca.offset.set(o, o * 0.6);
		}
	}

	/** 누리봇은 초점 패널의 복도 쪽 옆으로 걸어가고, 떠돌이들은 패널을 가리지 않게 비켜 다닌다 */
	private updateCharacters(dt: number, t: number) {
		const cam = this.camera.position;
		const fp = this.focusKey ? this.panels.get(this.focusKey) : null;
		const g = this.guide.group;
		if (fp) {
			const n = this.sv.n.set(Math.sin(fp.ry), 0, Math.cos(fp.ry));
			const right = this.sv.right.set(Math.cos(fp.ry), 0, -Math.sin(fp.ry));
			const toward = Math.sign(-fp.center.x) || 1;
			const sgn = Math.sign(right.x * toward) || 1;
			const target = this.sv.target
				.copy(fp.center)
				.addScaledVector(right, sgn * (this.PW / 2 + 1.3))
				.addScaledVector(n, -1.1)
				.setY(0);
			const d = this.sv.d.subVectors(target, this.guidePos);
			const dist = d.length();
			if (dist > 30) this.guidePos.copy(target);
			else if (dist > 0.01) this.guidePos.addScaledVector(d.normalize(), Math.min(dist, dt * (3 + dist * 0.9)));
			const walking = dist > 0.08;
			this.guideWalkK += ((walking ? 1 : 0) - this.guideWalkK) * Math.min(1, dt * 8);
			g.position.set(this.guidePos.x, 0, this.guidePos.z);
			// 걸을 때는 가는 쪽을, 서 있으면 카메라를 본다
			if (walking) this.guideHeading = Math.atan2(d.x, d.z);
		}
		const toCam = Math.atan2(cam.x - g.position.x, cam.z - g.position.z);
		const head = this.guideWalkK > 0.5 ? this.guideHeading : toCam;
		this.guideYaw = lerpAngle(this.guideYaw, head, Math.min(1, dt * 10));
		g.rotation.y = this.guideYaw;
		const gm = this.guide.model;
		if (gm) {
			// 서 있을 때는 걷기 동작의 첫 자세(두 발 모음)로 천천히 멈춘다
			gm.walk.timeScale = this.guideWalkK > 0.02 ? 1.2 : 0;
			if (this.guideWalkK <= 0.02) gm.walk.time += (0 - gm.walk.time) * Math.min(1, dt * 6);
			gm.mixer.update(dt);
		}
		g.position.y = 0;
		// 누르면 깡총 뛰며 한 바퀴
		if (this.guideSpin > 0) {
			this.guideSpin = Math.max(0, this.guideSpin - dt);
			const k = 1 - this.guideSpin / 0.7;
			g.rotation.y += k * Math.PI * 2;
			g.position.y += Math.sin(Math.PI * k) * 0.5;
		}
		if (this.bubble) {
			const b = this.bubble;
			b.t -= dt;
			b.s.position.set(g.position.x, g.position.y + 1.4, g.position.z);
			b.s.material.opacity = Math.min(1, b.t / 0.3);
			if (b.t <= 0) {
				this.scene.remove(b.s);
				b.s.material.map?.dispose();
				b.s.material.dispose();
				this.bubble = null;
			}
		}
		for (let i = this.hearts.length - 1; i >= 0; i--) {
			const h = this.hearts[i];
			h.t -= dt;
			h.s.position.addScaledVector(h.v, dt);
			h.v.y -= dt * 0.8;
			h.s.material.opacity = Math.min(1, h.t / 0.4);
			if (h.t <= 0) {
				this.scene.remove(h.s);
				h.s.material.dispose();
				this.hearts.splice(i, 1);
			}
		}
		// 비밀 CD: 도움말 패널 옆 하늘에서 빙글
		const help = [...this.panels.values()].find((p) => p.doc.kind === 'help' && p.doc.key !== SECRET_KEY);
		if (help) {
			// 도움말 패널 오른쪽 위 모서리 바깥
			this.qblock.position.set(
				help.center.x + this.PW / 2 + 0.65,
				help.center.y + this.PH / 2 - 0.8 + Math.sin(t * 1.7) * 0.08,
				help.center.z + 0.4
			);
			this.qblock.rotation.y = t * 1.6;
			this.qblock.rotation.z = Math.sin(t * 0.9) * 0.12;
		}
		// 누리봇 눈 깜빡임
		const scr = this.guide.model?.screen;
		if (scr && this.faces.length) {
			const want = this.faces[t % 3.7 > 0.14 ? 0 : 1];
			if (scr.map !== want) scr.map = scr.emissiveMap = want;
		}

		// 떠돌이: 복도 가운데를 오가며 깡총. 카메라 → 초점 패널 사이에서는 몸을 줄여 숨는다
		const { a, b, ab, p, q } = this.sv;
		a.set(cam.x, cam.z);
		if (fp) b.set(fp.center.x, fp.center.z);
		else b.set(cam.x, cam.z - 1);
		ab.subVectors(b, a);
		const top = 10;
		const bottom = -this.length - 4;
		for (const c of this.critters) {
			if (c.spin <= 0) c.z += c.dir * c.speed * dt;
			if (c.z < bottom) c.z = top;
			if (c.z > top) c.z = bottom;
			p.set(c.x, c.z);
			const h = THREE.MathUtils.clamp(q.subVectors(p, a).dot(ab) / Math.max(ab.lengthSq(), 1e-4), 0, 1);
			const off = p.distanceTo(q.copy(a).addScaledVector(ab, h));
			const want =
				THREE.MathUtils.smoothstep(off, this.PW / 2 + 0.6, this.PW / 2 + 1.6) *
				THREE.MathUtils.smoothstep(p.distanceTo(a), 4, 6.5);
			c.vis += (want - c.vis) * Math.min(1, dt * 6);
			c.obj.visible = c.vis > 0.02;
			c.obj.scale.setScalar(Math.max(0.001, c.vis));
			// 고양이는 걷는 동작으로 가는 쪽을 보고, 디스켓은 카메라를 보며 깡총
			const cat = c.kind === 'cat';
			let hop = cat ? 0 : Math.abs(Math.sin(t * c.speed * 5 + c.phase)) * 0.22;
			let turn = 0;
			if (c.spin > 0) {
				c.spin = Math.max(0, c.spin - dt);
				const k = 1 - c.spin / 0.6;
				hop += Math.sin(Math.PI * k) * (cat ? 0.45 : 0.6);
				turn = k * Math.PI * 2;
			}
			c.obj.position.set(c.x, hop, c.z);
			c.obj.rotation.y = (cat ? (c.dir > 0 ? 0 : Math.PI) : Math.atan2(cam.x - c.x, cam.z - c.z)) + turn;
			if (c.rig) {
				c.rig.walk.timeScale = c.spin > 0 ? 0 : c.speed * 1.1;
				c.rig.mixer.update(dt);
			}
		}
	}

	render(dt: number): void {
		if (this.composer) this.composer.render(dt);
		else this.renderer.render(this.scene, this.camera);
	}

	dispose(): void {
		this.composer?.dispose();
		this.rain.dispose();
		// 패널 캔버스 · 누리봇 얼굴(감은 눈은 평소 안 붙어 있다) · PMREM 환경맵까지
		disposeScene(this.scene, [...this.faces, ...[...this.panels.values()].map((p) => p.tex)]);
	}
}

function lerpAngle(a: number, b: number, k: number): number {
	const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
	return a + d * k;
}
