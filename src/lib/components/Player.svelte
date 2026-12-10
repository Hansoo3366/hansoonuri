<script lang="ts">
	/**
	 * 옛날 미디어 플레이어 흉내: 누르기 전에는 유튜브에 아무것도 요청하지 않는다.
	 * 재생을 누르면 '연결 중 → 버퍼링 n%' 화면을 띄우는 동안 뒤에서 영상을 받고,
	 * 플레이어를 작게(320×180) 만들어 유튜브가 낮은 화질을 고르게 한 뒤 크게 늘려 보여 준다.
	 * 유튜브 API 스크립트를 따로 불러오지 않고 iframe postMessage 로만 주고받는다.
	 */
	import { onDestroy } from 'svelte';

	let { id, title, artist }: { id: string; title: string; artist: string | null } = $props();

	const ORIGIN = 'https://www.youtube-nocookie.com';
	const VW = 320;
	const VH = 180;

	interface YtMessage {
		event?: string;
		info?: Record<string, unknown> | number;
	}
	type Phase = 'idle' | 'connecting' | 'buffering' | 'playing' | 'paused' | 'error';
	let phase: Phase = $state('idle');
	let pct = $state(0);
	let started = $state(false);
	let cur = $state(0);
	let dur = $state(0);
	let ytState = -1;
	let ready = false;
	let needTap = $state(false);
	let boxW = $state(VW);
	let frame: HTMLIFrameElement | undefined = $state();
	let timers: ReturnType<typeof setTimeout>[] = [];
	let raf = 0;
	let rebufferAt = 0;
	let rebuffered = false;

	const scale = $derived(boxW / VW);
	const src = $derived(
		`${ORIGIN}/embed/${id}?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&rel=0&playsinline=1&iv_load_policy=3&enablejsapi=1&vq=small&origin=${encodeURIComponent(typeof location !== 'undefined' ? location.origin : '')}`
	);

	function cmd(func: string, args: unknown[] = []) {
		frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), ORIGIN);
	}

	function later(ms: number, fn: () => void) {
		timers.push(setTimeout(fn, ms));
	}

	function clearAll() {
		timers.forEach(clearTimeout);
		timers = [];
		// 서버에서 그릴 때(SSR)도 onDestroy 가 불리므로 브라우저 전용 함수는 확인하고 쓴다
		if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
		raf = 0;
	}

	/** 버퍼링 막대: 중간중간 멈칫하며 0 → 100% */
	function buffer(ms: number, done: () => void) {
		phase = 'buffering';
		pct = 0;
		const t0 = performance.now();
		const stalls = [0.18 + Math.random() * 0.1, 0.52 + Math.random() * 0.15, 0.86];
		const step = () => {
			const k = Math.min(1, (performance.now() - t0) / ms);
			// 멈칫 구간에서는 거의 오르지 않는다
			let v = k;
			for (const s of stalls) if (k > s && k < s + 0.09) v = s;
			pct = Math.max(pct, Math.floor(v * 100));
			if (k < 1) raf = requestAnimationFrame(step);
			else {
				pct = 100;
				done();
			}
		};
		raf = requestAnimationFrame(step);
	}

	function play() {
		if (phase === 'paused') {
			cmd('playVideo');
			phase = 'playing';
			return;
		}
		if (phase !== 'idle' && phase !== 'error') return;
		clearAll();
		started = true;
		needTap = false;
		rebuffered = false;
		rebufferAt = 18 + Math.random() * 25;
		phase = 'connecting';
		later(900, () =>
			buffer(2600, () => {
				// 받아 둔 영상을 처음부터, 소리를 켜고
				cmd('seekTo', [0, true]);
				cmd('unMute');
				cmd('setVolume', [80]);
				cmd('playVideo');
				// 유튜브가 처음 몇 초 띄우는 제목 · 아이콘이 사라질 때까지 버퍼링 화면을 조금 더 둔다
				later(1800, () => {
					if (phase === 'buffering') phase = 'playing';
				});
				later(5800, () => {
					if (phase === 'playing' && ytState !== 1) needTap = true;
				});
			})
		);
	}

	function pause() {
		if (phase !== 'playing') return;
		cmd('pauseVideo');
		phase = 'paused';
	}

	function stop() {
		clearAll();
		cmd('stopVideo');
		started = false;
		ready = false;
		phase = 'idle';
		cur = 0;
		dur = 0;
		pct = 0;
	}

	function onMessage(e: MessageEvent) {
		if (e.origin !== ORIGIN || !frame || e.source !== frame.contentWindow) return;
		let d: YtMessage | null;
		try {
			d = typeof e.data === 'string' ? (JSON.parse(e.data) as YtMessage) : null;
		} catch {
			return;
		}
		if (!d) return;
		if (d.event === 'onReady' || d.event === 'initialDelivery') {
			if (!ready) {
				ready = true;
				cmd('setPlaybackQuality', ['small']);
			}
		}
		if (d.event === 'onError') {
			clearAll();
			phase = 'error';
			return;
		}
		const info = d.info;
		if (info && typeof info === 'object') {
			if (typeof info.currentTime === 'number') cur = info.currentTime;
			if (typeof info.duration === 'number' && info.duration > 0) dur = info.duration;
			if (typeof info.playerState === 'number') onState(info.playerState);
		} else if (d.event === 'onStateChange' && typeof info === 'number') onState(info);
		// 재생 중 한 번은 '통신 상태가 고르지 않아' 다시 버퍼링한다
		if (phase === 'playing' && !rebuffered && cur > rebufferAt && (!dur || cur < dur - 10)) {
			rebuffered = true;
			cmd('pauseVideo');
			buffer(1700, () => {
				cmd('playVideo');
				phase = 'playing';
			});
		}
	}

	function onState(s: number) {
		ytState = s;
		if (s === 1) needTap = false;
		if (s === 0 && phase === 'playing') {
			phase = 'idle';
			started = false;
		}
	}

	function onLoad() {
		// 이 iframe 의 상태 알림을 받겠다고 알린다
		frame?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), ORIGIN);
	}

	const mmss = (s: number) => {
		const t = Math.max(0, Math.floor(s));
		return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
	};

	const status = $derived(
		{
			idle: '준비',
			connecting: '서버에 연결하는 중...',
			buffering: `버퍼링 중... ${pct}%`,
			playing: '재생 중',
			paused: '일시 정지',
			error: '재생할 수 없는 곡입니다'
		}[phase]
	);
	const blocks = $derived(Math.round(pct / 10));

	onDestroy(clearAll);
</script>

<svelte:window onmessage={onMessage} />

<div class="mp" role="group" aria-label="미디어 플레이어: {title}">
	<div class="mp-title" aria-hidden="true">
		<span>♪ 한수누리 미디어 플레이어</span><span class="mp-win">_ □ ×</span>
	</div>
	<div class="mp-screen" bind:clientWidth={boxW} style:height="{boxW * (VH / VW)}px">
		{#if started}
			<iframe
				bind:this={frame}
				onload={onLoad}
				title="{title} (유튜브)"
				{src}
				width={VW}
				height={VH}
				style:transform="scale({scale})"
				class:tap={needTap}
				allow="autoplay; encrypted-media"
				referrerpolicy="strict-origin-when-cross-origin"
			></iframe>
		{/if}
		<div class="mp-scan" aria-hidden="true"></div>
		{#if phase !== 'playing' && phase !== 'paused'}
			<div class="mp-over" aria-live="polite">
				{#if phase === 'idle'}
					<button type="button" class="mp-big" onclick={play} aria-label="재생">▶</button>
					<p>재생을 누르면 유튜브에서 받아옵니다</p>
				{:else if phase === 'connecting'}
					<p class="blink">서버에 연결하는 중...</p>
					<p class="dim">수신 속도 14.4kbps</p>
				{:else if phase === 'buffering'}
					<p>버퍼링 중... {pct}%</p>
					<p class="mp-bar" aria-hidden="true">[{'■'.repeat(blocks)}{'□'.repeat(10 - blocks)}]</p>
				{:else}
					<p>재생할 수 없는 곡입니다.</p>
					<a class="dim" href="https://www.youtube.com/watch?v={id}" target="_blank" rel="noopener noreferrer"
						>유튜브에서 열기</a
					>
				{/if}
			</div>
		{/if}
		{#if needTap}
			<p class="mp-tap">소리가 안 나면 화면을 한 번 눌러 주세요</p>
		{/if}
	</div>
	<div class="mp-info">
		<div class="mp-marquee"><span>{title}{artist ? ` - ${artist}` : ''}</span></div>
	</div>
	<div class="mp-seek" aria-hidden="true"><i style:width="{dur ? (cur / dur) * 100 : 0}%"></i></div>
	<div class="mp-ctrl">
		<button type="button" onclick={play} aria-label="재생" disabled={phase === 'playing' || phase === 'connecting' || phase === 'buffering'}>▶</button>
		<button type="button" onclick={pause} aria-label="일시 정지" disabled={phase !== 'playing'}>❚❚</button>
		<button type="button" onclick={stop} aria-label="정지" disabled={!started}>■</button>
		<span class="mp-status" role="status">{status}</span>
		<span class="mp-time">{mmss(cur)} / {mmss(dur)}</span>
	</div>
</div>
