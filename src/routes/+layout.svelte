<script lang="ts">
	import '../app.css';
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';
	import { app, isFramed, readerDocked, readerShown } from '#lib/app.svelte.ts';
	import {
		back,
		boot,
		connect,
		cyberStep,
		focusCmd,
		installDevConsole,
		shutdown,
		skipToBoard,
		skipTransition,
		stopDance,
		sync,
		targetOf,
		textMode
	} from '#lib/director.svelte.ts';
	import { synth } from '#lib/audio/synth.ts';
	import { startTelemetry } from '#lib/telemetry.svelte.ts';
	import { site } from '#lib/content.ts';
	import { bbsHref } from '#lib/paths.ts';
	import Board from '#lib/components/Board.svelte';
	import Hud from '#lib/components/Hud.svelte';
	import Loader from '#lib/components/Loader.svelte';
	import Icon from '#lib/components/Icon.svelte';

	let { children }: LayoutProps = $props();
	let canvas: HTMLCanvasElement;

	// 부팅 전(SSR · 하이드레이션 직후)에는 주소로 상태를 정한다
	if (!app.booted) {
		const t = targetOf(page.url.pathname, true);
		app.mode = t.mode;
		app.cur = t.key;
	}

	onMount(() => {
		void boot(canvas, page.url.pathname);
		const stopTele = startTelemetry();
		installDevConsole();
		return () => {
			stopTele();
			shutdown();
		};
	});

	$effect(() => {
		const p = page.url.pathname;
		untrack(() => sync(p));
	});

	const framed = $derived(isFramed());
	const readerOpen = $derived(readerShown());
	const readerDock = $derived(readerDocked());

	function onKey(e: KeyboardEvent) {
		if (e.isComposing) return;
		synth.unlock();
		// 전환 중 아무 키나 누르면 건너뛴다
		if (skipTransition()) {
			e.preventDefault();
			return;
		}
		if (e.key === 'Escape') {
			if (app.reader) {
				app.reader = false;
				return;
			}
			if (stopDance()) return;
			back();
			return;
		}
		const el = document.activeElement as HTMLElement | null;
		const tag = el?.tagName ?? '';
		if (app.mode === 'room') {
			if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') connect();
			return;
		}
		// 사이버 공간: ←/→ 로 이전 · 다음 패널(명령줄이 비어 있을 때만, 글자 이동과 겹치지 않게)
		if (app.mode === 'cyber' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
			const typing = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && (el as HTMLInputElement).value !== '');
			if (!typing && cyberStep(e.key === 'ArrowRight' ? 1 : -1)) e.preventDefault();
			return;
		}
		if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ') return;
		// 편집기(입력칸 · 본문 칸)에서 치는 글자는 명령줄로 가져가지 않는다
		if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') focusCmd();
	}

	// 사이버 공간: 3D 화면 위에서 휠을 굴리면 이전 · 다음 패널(읽기 창 스크롤은 그대로). 한 번 굴림에 한 칸
	let wheelAt = 0;
	function onWheel(e: WheelEvent) {
		if (app.mode !== 'cyber' || e.target !== canvas || Math.abs(e.deltaY) < 20) return;
		const now = performance.now();
		if (now - wheelAt < 700) return;
		if (cyberStep(e.deltaY > 0 ? 1 : -1)) wheelAt = now;
	}

	function toggleMute() {
		synth.unlock();
		const m = !app.muted;
		app.muted = m;
		synth.setMuted(m);
	}
</script>

<svelte:window onkeydown={onKey} onwheel={onWheel} onpointerdown={() => synth.unlock()} />

<div
	class="app"
	class:framed
	class:loading={app.loading}
	class:busy={app.busy}
	class:zooming={app.zoomT !== null}
	class:scan={app.scan}
	data-s={app.mode}
	style:--zx="{app.zoomT?.x ?? 0}px"
	style:--zy="{app.zoomT?.y ?? 0}px"
	style:--zs={app.zoomT?.s ?? 1}
	style:--sx="{app.rect.x}px"
	style:--sy="{app.rect.y}px"
	style:--sw="{app.rect.w}px"
	style:--sh="{app.rect.h}px"
>
	<div class="stage">
		<canvas
			class="gl"
			bind:this={canvas}
			aria-hidden="true"
		></canvas>
		<Loader />

		<div class="room-ui" class:hot={app.hover === 'monitor'}>
			<button type="button" onclick={connect}><Icon name="power" />접속</button>
		</div>

		<Board />

		<div class="reader-wrap" class:open={readerOpen} class:dock={readerDock}>
			{@render children()}
		</div>
		<Hud />
	</div>

	<div class="topbar">
		<a
			class="skip"
			href={bbsHref()}
			onclick={(e) => {
				if (e.metaKey || e.ctrlKey || e.shiftKey) return;
				e.preventDefault();
				skipToBoard();
			}}>글 목록으로 건너뛰기</a
		>
		{#if app.booted && app.canGl}
			<!-- 3D ↔ 텍스트 모드 전환: 언제든 보이는 자리. 3D 로 돌아갈 때는 같은 주소를 3D 로 다시 연다 -->
			<button
				class="icon-btn"
				type="button"
				aria-label={app.gl ? '3D 끄기' : '3D 켜기'}
				title={app.gl ? '3D 끄기' : '3D 켜기'}
				onclick={() => {
					if (app.gl) textMode();
					else {
						// 같은 출처 안에서만 다시 연다(//로 시작하는 경로가 외부 주소로 해석되지 않게)
						const path = '/' + location.pathname.replace(/^\/+/, '');
						const href = new URL(`${path}?3d`, location.origin).href;
						if (href.startsWith(`${location.origin}/`)) location.assign(href);
					}
				}}><Icon name={app.gl ? 'cube' : 'cube-off'} /></button
			>
		{/if}
		<button
			class="icon-btn"
			type="button"
			aria-label={app.muted ? '소리 켜기' : '소리 끄기'}
			title={app.muted ? '소리 켜기' : '소리 끄기'}
			onclick={toggleMute}><Icon name={app.muted ? 'sound-off' : 'sound'} /></button
		>
	</div>

	{#if app.slow}
		<div class="toast" role="alert">
			<p>3D 화면이 계속 느립니다.</p>
			<button type="button" onclick={() => textMode()}>게시판(텍스트)으로 보기</button>
			<button type="button" onclick={() => (app.slow = false)}>계속 보기</button>
		</div>
	{/if}

	<noscript>
		<p class="sr-only">{site.name}: 자바스크립트 없이도 게시판과 모든 글을 읽을 수 있습니다.</p>
	</noscript>
</div>
