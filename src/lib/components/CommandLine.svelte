<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { registerCmdFocus, run } from '#lib/director.svelte.ts';
	import { synth } from '#lib/audio/synth.ts';
	import type { Mode } from '#lib/app.svelte.ts';
	import { egg } from '#lib/eggs.svelte.ts';
	import { inputLimit, promptLabel, sysop, writer } from '#lib/bbs.svelte.ts';
	import type { Snippet } from 'svelte';
	import { COMPLETIONS } from '#lib/term.svelte.ts';
	import { history } from '#lib/history.ts';

	let {
		id,
		forMode,
		hint = false,
		children
	}: { id: string; forMode: Mode; hint?: boolean; children?: Snippet } = $props();

	const special = $derived(forMode === 'screen' ? promptLabel() : null);
	const label = $derived(
		special ?? (egg.kind === 'chat' ? '대화' : egg.kind === 'baseball' ? '숫자' : '선택')
	);
	const limit = $derived(
		(forMode === 'screen' ? inputLimit() : null) ?? (egg.kind === 'chat' ? 60 : 20)
	);
	const wide = $derived(forMode === 'screen' && (egg.kind === 'chat' || !!writer.board || sysop.asking));
	let input: HTMLInputElement | undefined = $state();
	let value = $state('');

	// 비밀번호를 칠 때 Caps Lock · 한글 입력 상태를 알려 준다(칸에는 점만 보여 틀린 줄 모르므로)
	let caps = $state(false);
	const asking = $derived(forMode === 'screen' && sysop.asking);
	const pwWarn = $derived(
		!asking
			? ''
			: /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(value)
				? '한글로 입력되고 있습니다. 한/영 키를 누르고 지운 뒤 다시 치세요.'
				: caps
					? 'Caps Lock 이 켜져 있습니다.'
					: ''
	);

	$effect(() => {
		if (app.mode === forMode) {
			registerCmdFocus(() => input?.focus({ preventScroll: true }));
		}
	});

	/** ↑↓ 로 고르는 중인 이전 명령 위치(-1: 새 입력) */
	let hi = -1;
	let draft = '';
	/** Tab 을 거듭 누르면 다음 후보로 */
	let tabBase: string | null = null;
	let tabAt = 0;

	function recall(dir: 1 | -1) {
		const list = history.list;
		if (!list.length) return;
		if (hi === -1) draft = value;
		hi = Math.max(-1, Math.min(list.length - 1, hi + dir));
		value = hi === -1 ? draft : list[list.length - 1 - hi];
		requestAnimationFrame(() => input?.setSelectionRange(value.length, value.length));
	}

	function complete() {
		if (tabBase === null) {
			tabBase = value;
			tabAt = 0;
		}
		const base = tabBase.toLowerCase();
		const hits = COMPLETIONS.filter((c) => c.toLowerCase().startsWith(base) && c.toLowerCase() !== base);
		if (!hits.length) {
			synth.blip(false);
			return;
		}
		value = hits[tabAt % hits.length];
		tabAt++;
	}

	function submit(e: SubmitEvent) {
		e.preventDefault();
		const v = value;
		value = '';
		hi = -1;
		tabBase = null;
		// 비밀번호는 기록하지 않는다
		if (!(forMode === 'screen' && sysop.asking)) history.add(v);
		synth.unlock();
		synth.carriage();
		run(v);
	}
</script>

<div class="cmdline">
	<form onsubmit={submit} autocomplete="off">
		<label for={id}>{label} &gt;</label>
		<input
			{id}
			bind:this={input}
			bind:value
			name="cmd"
			type={forMode === 'screen' && sysop.asking ? 'password' : 'text'}
			maxlength={limit}
			class:wide
			inputmode="text"
			autocapitalize="characters"
			spellcheck="false"
			enterkeyhint="go"
			aria-describedby={hint ? `${id}-hint` : undefined}
			onkeydown={(e) => {
				caps = e.getModifierState?.('CapsLock') ?? false;
				const plain = !e.isComposing && !(forMode === 'screen' && sysop.asking) && !writer.board;
				if (plain && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
					e.preventDefault();
					recall(e.key === 'ArrowUp' ? 1 : -1);
					return;
				}
				if (plain && e.key === 'Tab' && !e.shiftKey && value.trim()) {
					e.preventDefault();
					complete();
					return;
				}
				if (e.key !== 'Tab' && e.key !== 'Shift') tabBase = null;
				// 한글 조합 중에는 e.key 가 'Process' 로 오므로 실제 글쇠(e.code)로 가린다.
				// Enter 는 보낼 때(submit) 종소리를 내므로 여기서는 소리 없음
				if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.key === 'Enter') return;
				if (e.key === ' ' || e.code === 'Space') synth.key('space');
				else if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Process') synth.key();
			}}
		/>
	</form>
	{#if hint}
		<p class="hint" id="{id}-hint">번호 + Enter · H 도움말</p>
	{/if}
	{#if app.mode === forMode}
		<p class="msg" role="status">{pwWarn || app.msg}</p>
	{/if}
	{@render children?.()}
</div>
