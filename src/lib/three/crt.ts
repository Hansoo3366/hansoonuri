/**
 * 책상 모니터의 `Screen` 메시에 입히는 라이브 CanvasTexture + CRT 셰이더.
 * 배럴 왜곡 · 주사선 · 미세 RGB 색수차 · 비네트 · 전원 켜짐 스윕 · 유리 반사.
 */
import * as THREE from 'three';
import { postDocs, site } from '#lib/content.ts';

export const FONT = 'Galmuri11, "DungGeunMo", "NanumGothicCoding", monospace';
const C = {
	screen: '#0000a8',
	text: '#d4d6ea',
	hi: '#ffff55',
	cyan: '#55ffff',
	dim: '#8a8cc0'
};

export const CRT_W = 1024;
export const CRT_H = 768;

/** 게시판 DOM과 비슷한 배치로 접속 화면을 그린다(크로스페이드가 자연스럽도록). */
export function paintScreen(c: CanvasRenderingContext2D, cursorOn: boolean): void {
	const W = CRT_W;
	const H = CRT_H;
	const L = 56;
	c.fillStyle = C.screen;
	c.fillRect(0, 0, W, H);
	c.textBaseline = 'top';
	c.textAlign = 'left';

	c.fillStyle = C.dim;
	c.font = `22px ${FONT}`;
	c.fillText(`ATDT ${site.dial}`, L, 40);
	c.fillText(site.connect, L, 68);

	c.font = `92px ${FONT}`;
	c.fillStyle = '#000';
	c.fillText(site.name, L + 6, 116);
	c.fillStyle = C.hi;
	c.fillText(site.name, L, 110);

	c.font = `26px ${FONT}`;
	c.fillStyle = C.text;
	c.fillText(site.welcome, L, 222);

	c.fillStyle = C.cyan;
	c.fillRect(L, 272, W - L * 2, 36);
	c.fillStyle = '#000';
	c.fillText(site.boardName, L + 12, 277);
	c.textAlign = 'right';
	c.fillText(`총 ${postDocs.length}건`, W - L - 12, 277);
	c.textAlign = 'left';

	c.fillStyle = C.text;
	c.fillRect(L, 326, W - L * 2, 3);
	const rows = postDocs.slice(0, 7);
	rows.forEach((d, i) => {
		const y = 344 + i * 40;
		c.fillStyle = C.text;
		c.textAlign = 'right';
		c.fillText(d.key, L + 46, y);
		c.textAlign = 'left';
		c.fillText(d.title, L + 80, y);
		c.fillStyle = C.dim;
		c.textAlign = 'right';
		c.fillText(d.meta.split(' · ').pop() ?? '', W - L - 10, y);
		c.textAlign = 'left';
	});
	c.fillStyle = C.text;
	c.fillRect(L, 344 + rows.length * 40 + 6, W - L * 2, 3);

	const by = H - 74;
	c.fillStyle = C.cyan;
	c.fillRect(0, by - 18, W, 3);
	c.font = `28px ${FONT}`;
	c.fillText('선택 >', L, by);
	if (cursorOn) {
		c.fillStyle = C.hi;
		c.fillRect(L + 104, by + 2, 16, 28);
	}
}

const vert = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const frag = /* glsl */ `
uniform sampler2D map;
uniform float uTime;
uniform float uPower;   // 0 → 1 전원 켜짐 스윕
uniform float uHover;   // 0 → 1 마우스 호버 강조
uniform float uCurve;   // 배럴 왜곡 세기
uniform float uGain;
varying vec2 vUv;

vec2 barrel(vec2 uv) {
	vec2 c = uv * 2.0 - 1.0;
	c *= 1.0 + uCurve * dot(c, c);
	return c * 0.5 + 0.5;
}

void main() {
	vec2 uv = barrel(vUv);
	vec2 c = uv - 0.5;

	// 전원 켜짐: 가는 가로선이 먼저 퍼지고, 세로로 열린다.
	float hOpen = smoothstep(0.0, 0.22, uPower);
	float vOpen = smoothstep(0.18, 0.75, uPower);
	float vSize = max(vOpen, 0.006);
	float inside = step(abs(c.y), 0.5 * vSize) * step(abs(c.x), 0.5 * hOpen);
	vec2 suv = vec2(uv.x, 0.5 + c.y / vSize);

	float ab = 0.0016 + 0.002 * (1.0 - vOpen);
	vec3 col;
	col.r = texture2D(map, suv + vec2(ab, 0.0)).r;
	col.g = texture2D(map, suv).g;
	col.b = texture2D(map, suv - vec2(ab, 0.0)).b;

	// 주사선: 화면에 비해 너무 촘촘하면(멀리서 볼 때) 대비를 줄여 무아레를 막는다.
	float lines = 300.0;
	float fw = fwidth(uv.y) * lines;
	float scanAmt = 0.22 * (1.0 - smoothstep(0.35, 0.9, fw));
	float scan = 1.0 - scanAmt * (0.5 + 0.5 * cos(uv.y * lines * 6.28318));
	col *= scan;

	// 천천히 흐르는 밝은 띠 + 미세한 깜빡임
	col *= 1.0 + 0.05 * sin(uv.y * 5.0 - uTime * 1.6);
	col *= 0.985 + 0.015 * sin(uTime * 53.0);

	// 비네트
	float vig = smoothstep(0.95, 0.35, length(c * vec2(1.0, 1.25)));
	col *= mix(0.55, 1.0, vig);

	float edge = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
	col *= inside * edge;

	// 켜지는 순간의 밝은 선
	col += vec3(0.75, 0.85, 1.0) * (1.0 - vOpen) * inside * step(0.01, hOpen) * 2.5;

	col *= uGain + 0.18 * uHover;

	// 볼록한 유리의 반사광(꺼져 있어도 보인다)
	float refl = smoothstep(0.55, 0.0, length((vUv - vec2(0.28, 0.78)) * vec2(1.0, 1.6)));
	col += vec3(0.05, 0.06, 0.08) * refl;
	col += vec3(0.012, 0.014, 0.02);

	gl_FragColor = vec4(col, 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

export interface CrtScreen {
	material: THREE.ShaderMaterial;
	texture: THREE.CanvasTexture;
	redraw(cursorOn: boolean): void;
}

export function createCrt(maxAnisotropy: number): CrtScreen {
	const canvas = document.createElement('canvas');
	canvas.width = CRT_W;
	canvas.height = CRT_H;
	const ctx = canvas.getContext('2d')!;
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	// glTF UV 는 왼쪽 위가 원점이라 뒤집지 않는다
	texture.flipY = false;
	texture.anisotropy = maxAnisotropy;
	texture.generateMipmaps = true;
	texture.minFilter = THREE.LinearMipmapLinearFilter;

	const material = new THREE.ShaderMaterial({
		uniforms: {
			map: { value: texture },
			uTime: { value: 0 },
			uPower: { value: 0 },
			uHover: { value: 0 },
			uCurve: { value: 0.045 },
			uGain: { value: 1.25 }
		},
		vertexShader: vert,
		fragmentShader: frag,
		toneMapped: true
	});

	const redraw = (cursorOn: boolean) => {
		paintScreen(ctx, cursorOn);
		texture.needsUpdate = true;
	};
	redraw(true);
	return { material, texture, redraw };
}
