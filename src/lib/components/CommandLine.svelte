<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { registerCmdFocus, run } from '#lib/director.svelte.ts';
	import { synth } from '#lib/audio/synth.ts';
	import type { Mode } from '#lib/app.svelte.ts';
	import { egg } from '#lib/eggs.svelte.ts';
	import { inputLimit, promptLabel, sysop, writer } from '#lib/bbs.svelte.ts';
	import type { Snippet } from 'svelte';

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

	$effect(() => {
		if (app.mode === forMode) {
			registerCmdFocus(() => input?.focus({ preventScroll: true }));
		}
	});

	function submit(e: SubmitEvent) {
		e.preventDefault();
		const v = value;
		value = '';
		synth.unlock();
		synth.key();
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
				if (e.key.length === 1 || e.key === 'Backspace') synth.key();
			}}
		/>
	</form>
	{#if hint}
		<p class="hint" id="{id}-hint">번호 + Enter · H 도움말</p>
	{/if}
	{#if app.mode === forMode}
		<p class="msg" role="status">{app.msg}</p>
	{/if}
	{@render children?.()}
</div>
