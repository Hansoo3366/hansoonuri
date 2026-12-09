<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { registerCmdFocus, run } from '#lib/director.svelte.ts';
	import { synth } from '#lib/audio/synth.ts';
	import type { Mode } from '#lib/app.svelte.ts';
	import type { Snippet } from 'svelte';

	let {
		id,
		forMode,
		hint = true,
		children
	}: { id: string; forMode: Mode; hint?: boolean; children?: Snippet } = $props();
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
		<label for={id}>선택 &gt;</label>
		<input
			{id}
			bind:this={input}
			bind:value
			name="cmd"
			type="text"
			maxlength="6"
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
		<p class="hint" id="{id}-hint">번호를 입력하고 Enter · A 소개 · M 편지 · H 도움말 · P 나가기</p>
	{/if}
	{#if app.mode === forMode}
		<p class="msg" role="status">{app.msg}</p>
	{/if}
	{@render children?.()}
</div>
