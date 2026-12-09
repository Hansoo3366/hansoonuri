/** 브라우저 능력 판별: 3D 사용 여부와 가벼운 모드 */
export const TEXT_MODE_KEY = 'hansoonuri:text';

export interface Caps {
	gl: boolean;
	lite: boolean;
	reduce: boolean;
	webgl: boolean;
}

export function detectCaps(): Caps {
	const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
	let webgl = false;
	try {
		const c = document.createElement('canvas');
		webgl = !!(c.getContext('webgl2') ?? c.getContext('webgl'));
	} catch {
		/* WebGL 없음 */
	}
	const q = new URLSearchParams(location.search);
	let forcedText = q.has('text');
	try {
		if (q.has('text')) sessionStorage.setItem(TEXT_MODE_KEY, '1');
		if (q.has('3d')) sessionStorage.removeItem(TEXT_MODE_KEY);
		forcedText = sessionStorage.getItem(TEXT_MODE_KEY) === '1';
	} catch {
		/* 저장소 불가 */
	}
	const coarse = matchMedia('(pointer: coarse)').matches;
	const small = Math.min(screen.width, screen.height) < 700;
	const nav = navigator as Navigator & { deviceMemory?: number };
	const cores = nav.hardwareConcurrency || 8;
	const mem = nav.deviceMemory ?? 8;
	const lite = q.has('lite') || coarse || small || cores <= 4 || mem <= 4;
	return { gl: webgl && !reduce && !forcedText, lite, reduce, webgl };
}

export function isPortrait(): boolean {
	const w = window.innerWidth;
	const h = window.innerHeight || 1;
	return w / h < 0.85 || w < 640;
}
