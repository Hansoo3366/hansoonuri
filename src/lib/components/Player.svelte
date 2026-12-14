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
	/** 가장자리(유튜브 로고 · 제목 줄 끝)를 조금 잘라 내는 확대 비율 */
	const ZOOM = 1.08;
	/** 재생이 시작된 뒤 유튜브 제목 줄이 사라질 때까지 가려 두는 시간(영상은 버퍼링 화면 뒤에서 이미 돌고 있다) */
	const HIDE_MS = 2200;
	/** '연결 중' · '버퍼링' 연출 길이: 누르고 약 3초 안에 열리게 짧게 */
	const CONNECT_MS = 300;
	const BUFFER_MS = 1400;

	interface YtMessage {
		event?: string;
		info?: Record<string, unknown> | number;
	}
	// resume: 다시 재생을 눌렀을 때 유튜브가 잠깐 띄우는 제목 · 아이콘을 가리는 구간
	type Phase = 'idle' | 'connecting' | 'buffering' | 'resume' | 'playing' | 'paused' | 'error';
	let phase: Phase = $state('idle');
	let pct = $state(0);
	let started = $state(false);
	let cur = $state(0);
	let dur = $state(0);
	let ytState = -1;
	/** 유튜브가 '재생 중(1)'으로 바뀐 시각. 1 이 아니면 0 */
	let playingSince = 0;
	let ready = false;
	/** 이번 재생에서 소리를 켰는지 */
	let voiced = false;
	let needTap = $state(false);
	/** 포스터(유튜브 미리보기 그림, 우리 서버를 거쳐 받음)를 불러왔는지. 못 불러오면 예전처럼 검은 화면 */
	let posterOk = $state(false);
	let posterEl: HTMLImageElement | undefined = $state();
	// 서버에서 그린 img 는 하이드레이션 전에 이미 다 받아 onload 를 놓칠 수 있다
	$effect(() => {
		if (posterEl?.complete && posterEl.naturalWidth > 0) posterOk = true;
	});
	let vol = $state(80);
	let muted = $state(false);
	let boxW = $state(VW);
	let frame: HTMLIFrameElement | undefined = $state();
	let timers: ReturnType<typeof setTimeout>[] = [];
	let raf = 0;

	const scale = $derived((boxW / VW) * ZOOM);
	const shift = $derived(((ZOOM - 1) / 2) * boxW);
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

	/** 유튜브가 실제로 재생(state 1)을 시작하고 hide ms 가 지나면 화면을 연다. 6초 안에 못 시작하면 눌러 달라고 한다 */
	function revealWhenPlaying(hide: number) {
		const t0 = performance.now();
		const check = () => {
			if (phase !== 'buffering' && phase !== 'resume') return;
			const now = performance.now();
			// 새로 '재생 중'이 된 뒤 hide ms 동안 계속 재생되어야 연다(소리를 켜다 멈추는 경우 등은 계속 가림)
			if (playingSince && now - playingSince >= hide) {
				// 처음 열 때: 보통 속도로 돌리고 이때 소리를 켠다(버퍼링 중에는 소리가 나지 않게)
				if (!voiced) {
					voiced = true;
					cmd('setPlaybackRate', [1]);
					cmd(muted ? 'mute' : 'unMute');
					cmd('setVolume', [vol]);
				}
				phase = 'playing';
				return;
			}
			if (!playingSince && now - t0 > 6000) {
				// 브라우저가 소리 있는 재생을 막았다: 영상은 열지 않고 우리 버튼으로 다시 누르게 한다
				phase = 'resume';
				needTap = true;
				return;
			}
			later(150, check);
		};
		check();
	}

	/** 자동 재생이 막혔을 때 사용자가 직접 누른 버튼으로 다시 재생 */
	function tapPlay() {
		needTap = false;
		ytState = -1;
		playingSince = 0;
		cmd(muted ? 'mute' : 'unMute');
		cmd('setVolume', [vol]);
		cmd('playVideo');
		revealWhenPlaying(HIDE_MS);
	}

	function play() {
		if (phase === 'paused') {
			ytState = -1;
			playingSince = 0;
			cmd('playVideo');
			phase = 'resume';
			revealWhenPlaying(HIDE_MS);
			return;
		}
		if (phase !== 'idle' && phase !== 'error') return;
		clearAll();
		started = true;
		voiced = false;
		needTap = false;
		phase = 'connecting';
		later(CONNECT_MS, () =>
			buffer(BUFFER_MS, () => {
				// 되감기(seekTo)는 유튜브 제목 · 버튼을 다시 띄우므로 하지 않는다.
				// 영상은 iframe 이 뜨자마자 처음부터 돌고 있고(소리는 onState 에서 켬), 유튜브 UI 가 사라질 때까지 가려 둔다
				if (ytState !== 1) cmd('playVideo');
				revealWhenPlaying(HIDE_MS);
			})
		);
	}

	function pause() {
		if (phase !== 'playing') return;
		cmd('pauseVideo');
		phase = 'paused';
	}

	/** 탐색 바 · 되감기 · 빨리 감기 */
	function seek(t: number) {
		if (!started || !dur) return;
		cur = Math.min(Math.max(0, t), dur - 1);
		cmd('seekTo', [cur, true]);
		// 건너뛰면 유튜브가 제목 · 아이콘을 다시 띄우므로, 새로 재생을 알려 올 때까지 가린다
		if (phase === 'playing' || phase === 'resume') {
			ytState = -1;
			playingSince = 0;
			phase = 'resume';
			revealWhenPlaying(HIDE_MS);
		}
	}

	function setVol(v: number) {
		vol = v;
		if (started) cmd('setVolume', [v]);
		if (muted && v > 0) toggleMute();
	}

	function toggleMute() {
		muted = !muted;
		if (started) cmd(muted ? 'mute' : 'unMute');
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
	}

	function onState(s: number) {
		if (s === 1 && ytState !== 1) playingSince = performance.now();
		if (s !== 1) playingSince = 0;
		ytState = s;
		if (s === 1) needTap = false;
		// 가려 둔 동안에는 소리 없이 아주 느리게(0.25배) 돌려, 화면을 열 때 곡 앞부분을 거의 잃지 않게 한다
		if (s === 1 && !voiced && started) cmd('setPlaybackRate', [0.25]);
		// 보여 주는 중에 유튜브가 스스로 멈추거나(2) 버퍼링(3)하면 곧바로 다시 가린다(유튜브 제목 · 버튼이 뜨므로)
		if (phase === 'playing' && s === 3) {
			phase = 'resume';
			revealWhenPlaying(1500);
		} else if (phase === 'playing' && (s === 2 || s === 5 || s === -1)) {
			phase = 'resume';
			needTap = true;
		}
		if (s === 0 && started) {
			clearAll();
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
			idle: `준비: ${title}`,
			connecting: '서버에 연결하는 중...',
			buffering: `버퍼링 중... ${pct}%`,
			resume: '다시 받는 중...',
			playing: `재생 중: ${title}${artist ? ` - ${artist}` : ''}`,
			paused: '일시 정지',
			error: '재생할 수 없는 곡입니다'
		}[phase]
	);
	const blocks = $derived(Math.round(pct / 10));

	onDestroy(clearAll);
</script>

<svelte:window onmessage={onMessage} />

{#snippet icon(name: string)}
	<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="currentColor">
		{#if name === 'play'}<path d="M4 2l10 6-10 6z" />
		{:else if name === 'pause'}<path d="M3 2h4v12H3zM9 2h4v12H9z" />
		{:else if name === 'stop'}<path d="M3 3h10v10H3z" />
		{:else if name === 'prev'}<path d="M2 2h2v12H2zM14 2L5 8l9 6z" />
		{:else if name === 'rew'}<path d="M8 2L1 8l7 6zM15 2L8 8l7 6z" />
		{:else if name === 'ff'}<path d="M1 2l7 6-7 6zM8 2l7 6-7 6z" />
		{:else if name === 'next'}<path d="M12 2h2v12h-2zM2 2l9 6-9 6z" />
		{:else}<path d="M1 6h3l4-3.5v11L4 10H1z" />
			{#if muted}<path d="M10 5.5l5 5M15 5.5l-5 5" stroke="currentColor" stroke-width="1.6" />
			{:else}<path
					d="M10.5 5a4 4 0 010 6M12.5 3a7 7 0 010 10"
					stroke="currentColor"
					stroke-width="1.4"
					fill="none"
				/>{/if}
		{/if}
	</svg>
{/snippet}

<div class="mp" role="group" aria-label="미디어 플레이어: {title}">
	<div class="mp-screen" bind:clientWidth={boxW} style:height="{boxW * (VH / VW)}px">
		{#if started}
			<iframe
				bind:this={frame}
				onload={onLoad}
				title="{title} (유튜브)"
				{src}
				width={VW}
				height={VH}
				style:transform="translate({-shift}px, {-shift * (VH / VW)}px) scale({scale})"
				allow="autoplay; encrypted-media"
				referrerpolicy="strict-origin-when-cross-origin"
			></iframe>
		{/if}
		<!-- 영상 위를 덮어 가리는 동안(연결 · 버퍼링 · 다시 받는 중)에도 포스터가 보이게 iframe 다음에 둔다 -->
		<img
			bind:this={posterEl}
			class="mp-poster"
			class:on={posterOk && phase !== 'playing'}
			src="/api/youtube/{id}/thumb"
			alt=""
			width={VW}
			height={VH}
			decoding="async"
			onload={() => (posterOk = true)}
			onerror={() => (posterOk = false)}
		/>
		<div class="mp-scan" aria-hidden="true"></div>
		{#if phase !== 'playing'}
			<div class="mp-over" class:poster={posterOk} aria-live="polite">
				{#if phase === 'idle'}
					<button type="button" class="mp-big" onclick={play} aria-label="재생">{@render icon('play')}</button>
					<p class="mp-now">{title}</p>
					{#if artist}<p class="dim">{artist}</p>{/if}
				{:else if phase === 'paused'}
					<p class="blink">일시 정지 {mmss(cur)}</p>
				{:else if phase === 'resume' && needTap}
					<button type="button" class="mp-big" onclick={tapPlay} aria-label="소리 켜고 재생">{@render icon('play')}</button>
					<p>소리 켜고 재생</p>
				{:else if phase === 'resume'}
					<p class="blink">다시 받는 중...</p>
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
	</div>
	<div class="mp-deck">
		<input
			class="mp-range mp-seek"
			type="range"
			min="0"
			max={dur || 1}
			step="1"
			value={cur}
			disabled={!started || !dur}
			aria-label="재생 위치"
			style:--p="{dur ? (cur / dur) * 100 : 0}%"
			onchange={(e) => seek(Number(e.currentTarget.value))}
		/>
		<div class="mp-ctrl">
			{#if phase === 'playing'}
				<button type="button" class="mp-b mp-main" onclick={pause} aria-label="일시 정지"
					>{@render icon('pause')}</button
				>
			{:else}
				<button
					type="button"
					class="mp-b mp-main"
					onclick={play}
					aria-label="재생"
					disabled={phase === 'connecting' || phase === 'buffering' || phase === 'resume'}
					>{@render icon('play')}</button
				>
			{/if}
			<button type="button" class="mp-b" onclick={stop} aria-label="정지" disabled={!started}
				>{@render icon('stop')}</button
			>
			<span class="mp-sep" aria-hidden="true"></span>
			<button type="button" class="mp-b" aria-label="이전 곡" disabled>{@render icon('prev')}</button>
			<button type="button" class="mp-b" onclick={() => seek(cur - 10)} aria-label="10초 뒤로" disabled={!started}
				>{@render icon('rew')}</button
			>
			<button type="button" class="mp-b" onclick={() => seek(cur + 10)} aria-label="10초 앞으로" disabled={!started}
				>{@render icon('ff')}</button
			>
			<button type="button" class="mp-b" aria-label="다음 곡" disabled>{@render icon('next')}</button>
			<span class="mp-grow"></span>
			<button type="button" class="mp-b" onclick={toggleMute} aria-label="소리 끄기" aria-pressed={muted}
				>{@render icon('vol')}</button
			>
			<input
				class="mp-range mp-vol"
				type="range"
				min="0"
				max="100"
				step="5"
				value={vol}
				aria-label="볼륨"
				style:--p="{muted ? 0 : vol}%"
				oninput={(e) => setVol(Number(e.currentTarget.value))}
			/>
		</div>
	</div>
	<div class="mp-stat">
		<i class="mp-led" class:on={phase === 'playing'} aria-hidden="true"></i>
		<span class="mp-status" role="status">{status}</span>
		<span class="mp-time">{mmss(cur)} / {mmss(dur)}</span>
	</div>
</div>
