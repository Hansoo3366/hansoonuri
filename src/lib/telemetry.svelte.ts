/**
 * 접속 텔레메트리: 접속 경과 시간 · 전화 요금 미터기 · 실제 FPS · 그래픽 카드 이름.
 * 상태줄(StatusLine) · neofetch · 콘솔 디버그 API(window.hansoonuri)가 같이 쓴다.
 */

interface Telemetry {
	/** 최근 1초 평균 프레임 수 */
	fps: number;
	/** 접속한 지 지난 초 */
	sec: number;
}

export const tele: Telemetry = $state({ fps: 0, sec: 0 });

/** 1996년 시내 통화처럼 3분마다 요금이 오른다(장난스러운 미터기) */
const WON_PER_3MIN = 40;

let started = 0;
let raf = 0;
let gpu: string | null = null;

/** 브라우저에서 한 번만 돌린다. 끌 때 쓰는 함수를 돌려준다 */
export function startTelemetry(): () => void {
	if (raf) return () => {};
	started = performance.now();
	let frames = 0;
	let last = started;
	const tick = (now: number) => {
		frames++;
		if (now - last >= 1000) {
			tele.fps = Math.round((frames * 1000) / (now - last));
			frames = 0;
			last = now;
			tele.sec = Math.floor((now - started) / 1000);
		}
		raf = requestAnimationFrame(tick);
	};
	raf = requestAnimationFrame(tick);
	return () => {
		cancelAnimationFrame(raf);
		raf = 0;
	};
}

/** 00:01:23 */
export function uptime(sec = tele.sec): string {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${p(Math.floor(sec / 3600))}:${p(Math.floor(sec / 60) % 60)}:${p(sec % 60)}`;
}

/** 지금까지 나온 전화 요금(원) */
/** 심야(23~05시): 보는 사람의 지금 시각. tele.sec 를 읽어 1초마다 다시 계산되게 한다 */
export function lateNight(): boolean {
	void tele.sec;
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- 매번 새로 읽는 한 번짜리 시각
	const h = new Date().getHours();
	return h >= 23 || h < 5;
}

export function phoneBill(sec = tele.sec): number {
	return (Math.floor(sec / 180) + 1) * WON_PER_3MIN;
}

/** 방문자의 실제 그래픽 카드 이름(WebGL 이 알려 주는 만큼) */
export function gpuName(): string {
	if (gpu !== null) return gpu;
	gpu = '알 수 없음';
	try {
		const cv = document.createElement('canvas');
		const gl = cv.getContext('webgl2') ?? cv.getContext('webgl');
		if (gl) {
			const ext = gl.getExtension('WEBGL_debug_renderer_info');
			const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
			// "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)" → "Apple M2"
			const m = /ANGLE \([^,]*,\s*(?:ANGLE [^:]*:\s*)?([^,(]+?)(?:\s*\(|,|\))/.exec(name);
			gpu = (m?.[1] ?? name).trim() || gpu;
			gl.getExtension('WEBGL_lose_context')?.loseContext();
		}
	} catch {
		/* 그래픽 정보를 못 읽는 브라우저 */
	}
	return gpu;
}
