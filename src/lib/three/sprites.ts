/**
 * 사이버 공간의 말풍선 · 하트 스프라이트(글자 · 효과용).
 * 캐릭터 모델은 cyberModels.ts(받은 3D 모델)에 있다.
 */
import * as THREE from 'three';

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
