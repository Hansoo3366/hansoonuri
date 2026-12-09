<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { back, next, prev, setReader } from '#lib/director.svelte.ts';
	import { contact, docByKey, nextPost, prevPost } from '#lib/content.ts';
	import CommandLine from './CommandLine.svelte';
	import Icon from './Icon.svelte';
	import { copyText } from './copy';

	const doc = $derived(app.cur ? docByKey(app.cur) : undefined);
	const prevDoc = $derived(doc?.kind === 'post' ? prevPost(doc.key) : undefined);
	const nextDoc = $derived(doc?.kind === 'post' ? nextPost(doc.key) : undefined);
	const hoverDoc = $derived(app.mode === 'cyber' && app.hoverKey ? docByKey(app.hoverKey) : undefined);
	let mx = $state(0);
	let my = $state(0);
	function track(e: PointerEvent) {
		mx = e.clientX;
		my = e.clientY;
	}
</script>

<svelte:window onpointermove={track} />

{#if app.booted && app.mode === 'cyber' && prevDoc && nextDoc && prevDoc !== doc}
	<div class="side-nav" role="group" aria-label="글 넘기기">
		<button type="button" class="side prev" onclick={prev} aria-label="이전 글: {prevDoc.key}. {prevDoc.title}">
			<span class="arrow" aria-hidden="true">◀</span>
			<span class="tag" aria-hidden="true">이전</span>
			<span class="label" aria-hidden="true">{prevDoc.key}. {prevDoc.title}</span>
		</button>
		<button type="button" class="side next" onclick={next} aria-label="다음 글: {nextDoc.key}. {nextDoc.title}">
			<span class="label" aria-hidden="true">{nextDoc.key}. {nextDoc.title}</span>
			<span class="arrow" aria-hidden="true">▶</span>
			<span class="tag" aria-hidden="true">다음</span>
		</button>
	</div>
{/if}

{#if hoverDoc}
	<div class="hover-tip" style:left="{mx + 16}px" style:top="{my + 18}px" aria-hidden="true">
		클릭해서 이동 ▶ <b>{hoverDoc.key}. {hoverDoc.title}</b>
	</div>
{/if}

<div class="hud" inert={app.booted && app.mode !== 'cyber'}>
	<CommandLine id="cmd-cyber" forMode="cyber" hint={false}>
		<div class="nav" role="group" aria-label="이동">
			<button type="button" class="ib" onclick={back} aria-label="이전화면 (P)" title="이전화면 (P)"
				><Icon name="back" /></button
			>
			{#if doc?.kind === 'post'}
				<button type="button" class="ib mobile-only" onclick={prev} aria-label="이전 글" title="이전 글"
					><Icon name="prev" /></button
				>
				<button type="button" class="ib mobile-only" onclick={next} aria-label="다음 글 (N)" title="다음 글 (N)"
					><Icon name="next" /></button
				>
			{/if}
			{#if doc?.kind === 'contact'}
				<a href="mailto:{contact.email}">메일 쓰기</a>
				<button type="button" onclick={() => copyText(contact.email)}>주소 복사</button>
			{/if}
			{#if app.gl}
				<button
					type="button"
					class="ib"
					aria-pressed={app.reader}
					aria-label="텍스트로 보기"
					title="텍스트로 보기"
					onclick={() => setReader(!app.reader)}><Icon name="text" /></button
				>
			{/if}
		</div>
	</CommandLine>
</div>
