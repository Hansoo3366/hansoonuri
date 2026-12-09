<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { back, next, setReader } from '#lib/director.svelte.ts';
	import { contact, docByKey } from '#lib/content.ts';
	import CommandLine from './CommandLine.svelte';
	import { copyText } from './copy';

	const doc = $derived(app.cur ? docByKey(app.cur) : undefined);
</script>

<div class="hud" inert={app.booted && app.mode !== 'cyber'}>
	<CommandLine id="cmd-cyber" forMode="cyber" hint={false}>
		<div class="nav" role="group" aria-label="이동">
			<button type="button" onclick={back}>P 이전화면</button>
			{#if doc?.kind === 'post'}
				<button type="button" onclick={next}>N 다음 글</button>
			{/if}
			{#if doc?.kind === 'contact'}
				<a href="mailto:{contact.email}">메일 쓰기</a>
				<button type="button" onclick={() => copyText(contact.email)}>주소 복사</button>
			{/if}
			{#if app.gl}
				<button type="button" aria-pressed={app.reader} onclick={() => setReader(!app.reader)}
					>{app.reader ? '3D 패널로 보기' : '일반 텍스트로 보기'}</button
				>
			{/if}
		</div>
	</CommandLine>
</div>
