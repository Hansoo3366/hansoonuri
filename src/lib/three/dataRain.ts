/**
 * 사이버 공간 복도 바깥의 데이터 비: 시안 · 초록 한글 자모와 16진수가 세로줄로 흘러내린다.
 * 줄 하나 = 인스턴스 하나(InstancedMesh 1 드로우콜). 글자 고르기 · 흐름은 셰이더가 하고 CPU 는 시간만 넘긴다.
 * 패널 · 카메라가 다니는 복도(|x| < 7.5)와 연락처 패널 둘레는 비워 둔다.
 */
import * as THREE from 'three';
import { FONT } from './crt';

const GLYPHS = [
	...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㄲㄸㅃㅆㅉ',
	...'ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣㅐㅔㅘㅝㅢ',
	...'0123456789ABCDEF',
	...'한수누리접속',
	...'01ACEF4D9B7'
].slice(0, 64);
const GRID = 8;
const CELLS = 22;
const COL_W = 0.45;

const vert = /* glsl */ `
attribute float aSeed;
attribute float aSpeed;
varying vec2 vUv;
varying float vSeed;
varying float vSpeed;
varying float vDepth;
void main() {
	vUv = uv;
	vSeed = aSeed;
	vSpeed = aSpeed;
	vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
	vDepth = -mv.z;
	gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uTime;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
varying float vSeed;
varying float vSpeed;
varying float vDepth;
const float CELLS = ${CELLS.toFixed(1)};
const float GRID = ${GRID.toFixed(1)};
const float TRAIL = 16.0;
float hash(float n) { return fract(sin(n) * 43758.5453123); }
void main() {
	float row = floor(vUv.y * CELLS);
	float fromTop = CELLS - 1.0 - row;
	// 머리(가장 밝은 글자)가 위에서 아래로 내려간다. 줄마다 속도 · 출발이 다르다
	float head = mod(uTime * vSpeed + vSeed * 57.0, CELLS + TRAIL + 6.0);
	float d = head - fromTop;
	if (d < 0.0 || d > TRAIL) discard;
	float fade = 1.0 - d / TRAIL;
	// 글자는 가끔 바뀐다(칸마다 다른 박자)
	float tick = floor(uTime * (1.5 + 2.5 * hash(row + vSeed * 13.0)));
	float g = floor(hash(row * 7.13 + vSeed * 91.7 + tick * 3.31) * GRID * GRID);
	vec2 cell = vec2(mod(g, GRID), floor(g / GRID));
	vec2 cuv = vec2(vUv.x, fract(vUv.y * CELLS));
	vec2 auv = vec2((cell.x + cuv.x) / GRID, (GRID - 1.0 - cell.y + cuv.y) / GRID);
	float a = texture2D(uAtlas, auv).r;
	vec3 col = mix(uColA, uColB, step(0.5, hash(vSeed * 3.1)));
	col *= d < 1.0 ? 3.0 : 1.5;
	// 카메라 바로 옆 줄은 흐리게(화면을 가리지 않게), 먼 줄은 안개처럼
	float alpha = a * fade * exp(-vDepth * 0.014) * smoothstep(4.0, 10.0, vDepth);
	if (alpha < 0.02) discard;
	gl_FragColor = vec4(col * alpha, alpha);
}`;

function atlas(): THREE.CanvasTexture {
	const cv = document.createElement('canvas');
	cv.width = cv.height = 512;
	const tex = new THREE.CanvasTexture(cv);
	drawAtlas(tex);
	return tex;
}

function drawAtlas(tex: THREE.CanvasTexture): void {
	const cv = tex.image;
	const c = cv.getContext('2d')!;
	const s = cv.width / GRID;
	c.fillStyle = '#000';
	c.fillRect(0, 0, cv.width, cv.height);
	c.fillStyle = '#fff';
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.font = `${Math.round(s * 0.72)}px ${FONT}`;
	GLYPHS.forEach((ch, i) => c.fillText(ch, (i % GRID) * s + s / 2, Math.floor(i / GRID) * s + s / 2 + 2));
	tex.needsUpdate = true;
}

export class DataRain {
	readonly mesh: THREE.InstancedMesh;
	private mat: THREE.ShaderMaterial;
	private tex: THREE.CanvasTexture;
	private full: number;

	constructor(length: number, count: number, lite: boolean, slow: boolean) {
		this.full = count;
		this.tex = atlas();
		const geo = new THREE.PlaneGeometry(COL_W, COL_W * CELLS);
		const seed = new Float32Array(count);
		const speed = new Float32Array(count);
		for (let i = 0; i < count; i++) {
			seed[i] = Math.random();
			speed[i] = (5 + Math.random() * 7) * (slow ? 0.3 : 1);
		}
		geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
		geo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speed, 1));
		this.mat = new THREE.ShaderMaterial({
			uniforms: {
				uAtlas: { value: this.tex },
				uTime: { value: 0 },
				uColA: { value: new THREE.Color(0x55ffff) },
				uColB: { value: new THREE.Color(0x55ff55) }
			},
			vertexShader: vert,
			fragmentShader: frag,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			toneMapped: false
		});
		this.mesh = new THREE.InstancedMesh(geo, this.mat, count);
		const m = new THREE.Matrix4();
		const q = new THREE.Quaternion();
		const up = new THREE.Vector3(0, 1, 0);
		const one = new THREE.Vector3(1, 1, 1);
		const h = COL_W * CELLS;
		for (let i = 0; i < count; i++) {
			const side = i % 2 ? 1 : -1;
			const z = 14 - Math.random() * (length + 24);
			// 연락처 패널(x ±10, z -2) 둘레는 더 바깥으로
			const near = z > -8 && z < 4;
			const x = side * ((near ? 13.5 : 7.5) + Math.random() * 7);
			const y = h / 2 + Math.random() * 5;
			// 복도 쪽으로 살짝 돌려 앞에서 보이게
			q.setFromAxisAngle(up, -side * (0.35 + Math.random() * 0.4));
			this.mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, one));
		}
		this.mesh.instanceMatrix.needsUpdate = true;
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 1;
		this.setLite(lite);
	}

	/** 저사양: 줄 수 1/3 */
	setLite(on: boolean): void {
		this.mesh.count = on ? Math.ceil(this.full / 3) : this.full;
	}

	/** 폰트가 늦게 오면 글자판을 다시 그린다 */
	redraw(): void {
		drawAtlas(this.tex);
	}

	update(t: number): void {
		this.mat.uniforms.uTime.value = t;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mat.dispose();
		this.tex.dispose();
	}
}
