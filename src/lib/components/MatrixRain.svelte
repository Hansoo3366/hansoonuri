<script lang="ts">
	// matrix 명령: 게시판 위로 한글 자모 · 16진수 코드 비가 4초쯤 내린다(아무 키나 누르면 멈춤)
	import { onMount } from 'svelte';
	import { fx } from '#lib/term.svelte.ts';

	let cv: HTMLCanvasElement;
	const GLYPHS = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ0123456789ABCDEF';

	onMount(() => {
		const c = cv.getContext('2d')!;
		const dpr = Math.min(2, devicePixelRatio || 1);
		const size = 16;
		let w = 0;
		let h = 0;
		let drops: number[] = [];
		const resize = () => {
			w = cv.clientWidth;
			h = cv.clientHeight;
			cv.width = w * dpr;
			cv.height = h * dpr;
			c.setTransform(dpr, 0, 0, dpr, 0, 0);
			drops = Array.from({ length: Math.ceil(w / size) }, () => -Math.random() * (h / size));
		};
		resize();
		const font = getComputedStyle(document.documentElement).getPropertyValue('--body') || 'monospace';
		let raf = 0;
		let last = 0;
		const draw = (now: number) => {
			if (!fx.matrix || now > fx.matrix) {
				fx.matrix = 0;
				return;
			}
			raf = requestAnimationFrame(draw);
			if (now - last < 50) return; // 20fps 로 툭툭 끊기게(옛 단말 느낌)
			last = now;
			c.fillStyle = 'rgba(0, 0, 20, 0.18)';
			c.fillRect(0, 0, w, h);
			c.font = `${size}px ${font}`;
			drops.forEach((y, i) => {
				const ch = GLYPHS[(Math.random() * GLYPHS.length) | 0];
				c.fillStyle = Math.random() < 0.08 ? '#e8ffe8' : '#55ff55';
				c.fillText(ch, i * size, y * size);
				drops[i] = y * size > h && Math.random() > 0.96 ? 0 : y + 1;
			});
		};
		raf = requestAnimationFrame(draw);
		const stop = () => (fx.matrix = 0);
		addEventListener('keydown', stop);
		addEventListener('resize', resize);
		return () => {
			cancelAnimationFrame(raf);
			removeEventListener('keydown', stop);
			removeEventListener('resize', resize);
		};
	});
</script>

<canvas class="matrix" bind:this={cv} aria-hidden="true"></canvas>

<style>
	.matrix {
		position: absolute;
		inset: 0;
		z-index: 5;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
