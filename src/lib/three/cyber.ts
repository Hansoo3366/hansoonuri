/**
 * 장면 3: 사이버 공간(cyber). 게시판에 들어갈 때 동적 import() 로 불러온다.
 * 네온 격자 바닥 · 데이터 타워 · InstancedMesh 글자 비(한글 자모/숫자 아틀라스) · 글 패널 ·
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
import { allDocs, postDocs, site, type Doc } from '#lib/content.ts';
import { FONT } from './crt';
import type { Pose } from './room';

const CYBER_FOV = 55;
const WARP_FOV = 108;
const GLYPHS = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ0123456789';
const ATLAS_COLS = 6;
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
varying vec3 vDir;
void main(){
	float y = normalize(vDir).y;
	vec3 top = vec3(0.003, 0.003, 0.018);
	vec3 mid = vec3(0.07, 0.012, 0.16);
	vec3 hor = vec3(0.62, 0.1, 0.62);
	vec3 col = mix(hor, mid, smoothstep(0.0, 0.07, y));
	col = mix(col, top, smoothstep(0.07, 0.5, y));
	if (y < 0.0) col = mix(vec3(0.2, 0.035, 0.24), hor, smoothstep(-0.03, 0.0, y));
	// 지평선 위 얇은 빛줄(블룸으로 번진다)
	col += vec3(1.0, 0.3, 0.95) * 1.3 * exp(-abs(y) * 160.0);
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

const towerVert = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying float vSeed;
void main(){
	vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0);
	vWorld = w.xyz;
	vNormal = normal;
	vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
	gl_Position = projectionMatrix * viewMatrix * w;
}`;
const towerFrag = /* glsl */ `
uniform float uTime;
uniform vec3 uCam;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vSeed;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
	vec3 col = vec3(0.006, 0.008, 0.03);
	vec2 f = abs(vNormal.x) > 0.5 ? vWorld.zy : (abs(vNormal.z) > 0.5 ? vWorld.xy : vec2(-1.0));
	if (f.x > -0.5 || f.y > -0.5) {
		vec2 cell = floor(f / vec2(0.42, 0.3));
		vec2 lp = fract(f / vec2(0.42, 0.3));
		float box = step(0.18, lp.x) * step(lp.x, 0.82) * step(0.25, lp.y) * step(lp.y, 0.75);
		float h = hash(cell + vSeed * 91.0);
		float flick = step(0.35, hash(cell + floor(uTime * (0.3 + h)) + vSeed));
		float on = step(0.86, h) * flick * box;
		vec3 wc = mix(vec3(0.12, 0.25, 1.0), vec3(0.3, 1.0, 1.0), step(0.95, h));
		col += wc * on * (0.55 + 0.9 * step(0.97, h));
	}
	float fade = exp(-length(vWorld - uCam) * 0.02);
	gl_FragColor = vec4(col * fade, 1.0);
}`;

const rainVert = /* glsl */ `
attribute float aSpeed;
attribute float aSeed;
attribute float aPhase;
uniform float uTime;
uniform vec3 uCam;
uniform vec2 uSafeA;
uniform vec2 uSafeB;
uniform float uSafeR;
uniform float uWarp;
varying vec2 vUv;
varying float vSeed;
varying float vFade;
varying float vDist;
void main(){
	vec3 base = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
	float yc = mod(aPhase - uTime * aSpeed, 56.0) - 12.0;
	vec3 toCam = uCam - base; toCam.y = 0.0;
	vec3 f = normalize(toCam + vec3(1e-4, 0.0, 0.0));
	vec3 r = vec3(f.z, 0.0, -f.x);
	vec3 wp = base + r * position.x + vec3(0.0, yc + position.y * (1.0 + uWarp * 2.0), 0.0);
	vec2 ab = uSafeB - uSafeA;
	float h = clamp(dot(base.xz - uSafeA, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
	float d = length(base.xz - (uSafeA + ab * h));
	vFade = smoothstep(uSafeR, uSafeR + 2.5, d);
	vec4 mv = viewMatrix * vec4(wp, 1.0);
	vDist = -mv.z;
	vUv = uv;
	vSeed = aSeed;
	gl_Position = projectionMatrix * mv;
}`;
const rainFrag = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uTime;
uniform float uGlyphs;
uniform float uCols;
uniform float uBright;
varying vec2 vUv;
varying float vSeed;
varying float vFade;
varying float vDist;
float hash(float n){ return fract(sin(n) * 43758.5453); }
void main(){
	if (vFade < 0.002) discard;
	float cells = 18.0;
	float fy = vUv.y * cells;
	float cell = floor(fy);
	vec2 lp = vec2(vUv.x, fract(fy));
	float tick = floor(uTime * (1.5 + hash(vSeed * 13.1) * 5.0) + hash(cell * 3.7 + vSeed) * 9.0);
	float g = floor(hash(vSeed * 31.7 + cell * 7.13 + tick * 1.37) * uGlyphs);
	vec2 c = vec2(mod(g, uCols), floor(g / uCols));
	vec2 auv = vec2((c.x + lp.x) / uCols, 1.0 - (c.y + 1.0 - lp.y) / uCols);
	float a = texture2D(uAtlas, auv).a;
	float k = (cells - cell) / cells;
	vec3 tint = mix(vec3(0.19, 0.86, 0.38), vec3(0.2, 0.8, 0.9), step(0.8, hash(vSeed * 5.3)));
	vec3 col = tint * k * k * 1.5;
	if (cell < 1.0) col = vec3(0.85, 1.7, 1.0) * 1.7;
	float fog = exp(-vDist * 0.022);
	gl_FragColor = vec4(col * a * fog * vFade * uBright, 1.0);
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
	if (site.sample && d.kind !== 'help') {
		c.textAlign = 'right';
		c.fillText(d.kind === 'post' ? '예시 글' : '예시', W - pad + 18, 46);
		c.textAlign = 'left';
	}

	const footer = d.kind === 'post' ? 'P 이전화면 · N 다음 글' : 'P 이전화면';
	const hasImg = !!(p.image && p.image.complete && p.image.naturalWidth);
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

	c.fillStyle = '#8a8cc0';
	c.font = `26px ${FONT}`;
	c.textBaseline = 'top';
	c.fillText(footer, pad, H - pad - 24);
	c.fillStyle = 'rgba(0,0,0,.13)';
	for (let s = 0; s < H; s += 4) c.fillRect(0, s, W, 1);
	p.tex.needsUpdate = true;
}

function makeAtlas(): THREE.CanvasTexture {
	const cell = 64;
	const cv = document.createElement('canvas');
	cv.width = cv.height = cell * ATLAS_COLS;
	const tex = new THREE.CanvasTexture(cv);
	const draw = () => {
		const c = cv.getContext('2d')!;
		c.clearRect(0, 0, cv.width, cv.height);
		c.fillStyle = '#fff';
		c.font = `48px ${FONT}`;
		c.textAlign = 'center';
		c.textBaseline = 'middle';
		[...GLYPHS].forEach((g, i) => {
			const x = (i % ATLAS_COLS) * cell + cell / 2;
			const y = Math.floor(i / ATLAS_COLS) * cell + cell / 2 + 2;
			c.fillText(g, x, y);
		});
		tex.needsUpdate = true;
	};
	draw();
	tex.userData.redraw = draw;
	return tex;
}

// ---------------------------------------------------------------- 장면
export class CyberScene {
	readonly scene = new THREE.Scene();
	private panels = new Map<string, Panel>();
	private pickables: THREE.Mesh[] = [];
	private composer: EffectComposer | null = null;
	private bloom: BloomEffect | null = null;
	private ca: ChromaticAberrationEffect | null = null;
	private rain: THREE.InstancedMesh;
	private rainMat: THREE.ShaderMaterial;
	private gridMat: THREE.ShaderMaterial;
	private towerMat: THREE.ShaderMaterial;
	private streaks: THREE.LineSegments;
	private sky: THREE.Mesh;
	private sunMat: THREE.ShaderMaterial;
	private portal: THREE.Mesh;
	private atlas: THREE.CanvasTexture;
	private portrait: boolean;
	private PW = 4;
	private PH = 3;
	private CY = 2.6;
	private focusKey: string | null = null;
	private warp = 0;
	private sinceEnter = 0;
	private length: number;
	private rainCount: number;
	private camPos = new THREE.Vector3();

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

		// --- 데이터 타워 ---
		const towerCount = 80 + postDocs.length * 2;
		this.towerMat = new THREE.ShaderMaterial({
			uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } },
			vertexShader: towerVert,
			fragmentShader: towerFrag
		});
		const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.towerMat, towerCount);
		const edgeBase = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
		const ePos = edgeBase.getAttribute('position');
		const lines: number[] = [];
		const cols: number[] = [];
		const m4 = new THREE.Matrix4();
		const v = new THREE.Vector3();
		const cA = HDR(0x2a3cd0, 1.3);
		const cB = HDR(0x2ad0d0, 2.2);
		const cC = HDR(0xd040e0, 1.5);
		for (let i = 0; i < towerCount; i++) {
			const far = i % 4 === 0;
			// 먼 타워는 복도 끝의 해를 가리지 않도록 가운데를 비운다
			const x = (Math.random() < 0.5 ? -1 : 1) * (far ? 13 + Math.random() * 34 : 15 + Math.random() * 32);
			const z = far ? -L - 8 - Math.random() * 46 : 14 - Math.random() * (L + 10);
			const w = 1 + Math.random() * 3;
			const h = 3 + Math.random() * (far ? 26 : 16);
			m4.compose(new THREE.Vector3(x, h / 2, z), new THREE.Quaternion(), new THREE.Vector3(w, h, w));
			towers.setMatrixAt(i, m4);
			const col = i % 5 === 0 ? cB : i % 3 === 0 ? cC : cA;
			for (let k = 0; k < ePos.count; k++) {
				v.fromBufferAttribute(ePos, k).applyMatrix4(m4);
				lines.push(v.x, v.y, v.z);
				cols.push(col.r, col.g, col.b);
			}
		}
		towers.instanceMatrix.needsUpdate = true;
		s.add(towers);
		const eg = new THREE.BufferGeometry();
		eg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
		eg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
		s.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false })));

		// --- 글자 비 (InstancedMesh + 자모/숫자 아틀라스) ---
		this.atlas = makeAtlas();
		this.rainCount = 0;
		const maxRain = 330 + postDocs.length * 12;
		const rg = new THREE.PlaneGeometry(0.9, 16.2);
		const speed = new Float32Array(maxRain);
		const seed = new Float32Array(maxRain);
		const phase = new Float32Array(maxRain);
		this.rainMat = new THREE.ShaderMaterial({
			uniforms: {
				uAtlas: { value: this.atlas },
				uTime: { value: 0 },
				uCam: { value: new THREE.Vector3() },
				uSafeA: { value: new THREE.Vector2() },
				uSafeB: { value: new THREE.Vector2() },
				uSafeR: { value: 3.2 },
				uWarp: { value: 0 },
				uGlyphs: { value: [...GLYPHS].length },
				uCols: { value: ATLAS_COLS },
				uBright: { value: 1 }
			},
			vertexShader: rainVert,
			fragmentShader: rainFrag,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			side: THREE.DoubleSide
		});
		this.rain = new THREE.InstancedMesh(rg, this.rainMat, maxRain);
		for (let i = 0; i < maxRain; i++) {
			const back = i % 3 === 0;
			const x = back ? (Math.random() * 2 - 1) * 12 : (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 34);
			const z = back ? -L - Math.random() * 40 : 14 - Math.random() * (L + 6);
			m4.makeTranslation(x, 0, z);
			this.rain.setMatrixAt(i, m4);
			speed[i] = 5 + Math.random() * 8;
			seed[i] = Math.random() * 100;
			phase[i] = Math.random() * 56;
		}
		rg.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speed, 1));
		rg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
		rg.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
		this.rain.frustumCulled = false;
		s.add(this.rain);
		this.setRainDensity();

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

		// 폰트가 늦게 오면 아틀라스와 패널을 다시 그린다
		if (document.fonts?.load) {
			void document.fonts
				.load(`32px Galmuri11`, '가ㄱ1')
				.then(() => {
					(this.atlas.userData.redraw as () => void)();
					this.redrawPanels();
				})
				.catch(() => {});
		}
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
		return { x: 0, z: -(10 + postDocs.length * 9 + 6), ry: 0 };
	}

	private buildPanels() {
		const frameColor = HDR(0x55ffff, 2.4);
		const dimLine = new THREE.LineBasicMaterial({ color: 0x3050e0, toneMapped: false });
		const stemMat = new THREE.LineBasicMaterial({ color: HDR(0x55ffff, 1.6), toneMapped: false });
		const unit = new THREE.PlaneGeometry(1, 1);
		allDocs.forEach((doc, i) => {
			const { x, z, ry } = this.panelPlacement(i, doc);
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
			this.pickables.push(plane);

			// 빛나는 테두리(HDR → 블룸)
			const frameMat = new THREE.MeshBasicMaterial({ color: frameColor.clone(), toneMapped: false });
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
			g.add(stem);
			const base = new THREE.LineLoop(
				new THREE.BufferGeometry().setFromPoints([
					new THREE.Vector3(-1, -this.CY + 0.02, 0.7),
					new THREE.Vector3(1, -this.CY + 0.02, 0.7),
					new THREE.Vector3(1, -this.CY + 0.02, -1.3),
					new THREE.Vector3(-1, -this.CY + 0.02, -1.3)
				]),
				stemMat
			);
			g.add(base);
			g.position.set(x, this.CY, z);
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
				center: new THREE.Vector3(x, this.CY, z),
				ry,
				reveal: 1,
				delay: 0,
				focus: 0,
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
			intensity: 1.5,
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

	private setRainDensity() {
		const max = this.rain.instanceMatrix.count;
		this.rainCount = this.lite ? Math.round(max / 3) : max;
		this.rain.count = this.rainCount;
	}

	setLite(on: boolean): void {
		if (this.lite === on) return;
		this.lite = on;
		this.setRainDensity();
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
		const d =
			Math.max(this.PH / 2 / tan, this.PW / 2 / (tan * aspect)) * (portrait ? 1.16 : 1.52);
		const ang = p.ry - Math.sign(p.ry) * Math.min(Math.abs(p.ry), 0.12);
		const pos = p.center.clone().add(new THREE.Vector3(Math.sin(ang) * d, 0, Math.cos(ang) * d));
		// 하단 명령줄 높이만큼 살짝 아래를 보고, 통로(가운데) 쪽으로 시선을 조금 돌려
		// 멀리 있는 다른 패널이 화면 가장자리에 보이게 한다(클릭해서 이동).
		const look = p.center.clone().add(new THREE.Vector3(0, -0.12, 0));
		if (!portrait && Math.abs(p.center.x) > 0.5) {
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

	pick(ray: THREE.Raycaster): string | null {
		const hit = ray.intersectObjects(this.pickables, false)[0];
		return hit ? (hit.object.userData.key as string) : null;
	}

	// ------------------------------------------------------------ 갱신 · 렌더
	update(dt: number, t: number): void {
		this.sinceEnter += dt;
		const cam = this.camera.position;
		this.camPos.copy(cam);
		this.gridMat.uniforms.uTime.value = t;
		(this.gridMat.uniforms.uCam.value as THREE.Vector3).copy(cam);
		this.gridMat.uniforms.uPulseZ.value = 14 - ((t * 9) % (this.length + 40));
		this.sky.position.copy(cam);
		this.sunMat.uniforms.uTime.value = t;
		this.towerMat.uniforms.uTime.value = t;
		(this.towerMat.uniforms.uCam.value as THREE.Vector3).copy(cam);

		const ru = this.rainMat.uniforms;
		ru.uTime.value = t;
		(ru.uCam.value as THREE.Vector3).copy(cam);
		ru.uWarp.value = this.warp;
		const fp = this.focusKey ? this.panels.get(this.focusKey) : null;
		const safeB = ru.uSafeB.value as THREE.Vector2;
		(ru.uSafeA.value as THREE.Vector2).set(cam.x, cam.z);
		if (fp) safeB.set(fp.center.x, fp.center.z);
		else safeB.set(cam.x, cam.z - 1);
		ru.uSafeR.value = this.PW / 2 + 1.2;

		for (const p of this.panels.values()) {
			if (p.reveal < 1 && this.sinceEnter > p.delay) p.reveal = Math.min(1, p.reveal + dt / 0.55);
			const target = p.doc.key === this.focusKey ? 1 : 0;
			p.focus += (target - p.focus) * Math.min(1, dt * 4);
			p.mat.uniforms.uReveal.value = p.reveal;
			p.mat.uniforms.uFocus.value = p.focus;
			const k = 0.9 + 1.6 * p.focus + 0.25 * Math.sin(t * 2 + p.center.z);
			p.frameMat.color.setRGB(0.33 * k, 1.0 * k, 1.0 * k);
			p.group.position.y = this.CY + Math.sin(t * 0.8 + p.center.x) * 0.04;
		}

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

	render(dt: number): void {
		if (this.composer) this.composer.render(dt);
		else this.renderer.render(this.scene, this.camera);
	}

	dispose(): void {
		this.composer?.dispose();
		this.scene.traverse((o) => {
			const m = o as THREE.Mesh;
			if (m.geometry) m.geometry.dispose();
			const mat = m.material as THREE.Material | THREE.Material[] | undefined;
			if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
			else mat?.dispose();
		});
	}
}
