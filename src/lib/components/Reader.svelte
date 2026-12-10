<script lang="ts">
	import { app, readerShown } from '#lib/app.svelte.ts';
	import { back, next } from '#lib/director.svelte.ts';
	import { contact, credits, nextPost, site, type Doc } from '#lib/content.ts';
	import { copyText } from './copy';
	import { bbsHref, docHref } from '#lib/paths.ts';

	let { doc }: { doc: Doc } = $props();
	const nxt = $derived(doc.kind === 'post' ? nextPost(doc.key) : undefined);
	/** 화면에 보일 때만 탭 순서에 넣는다(숨김 상태에서도 화면 낭독기는 읽는다) */
	const shown = $derived(readerShown());
	const tab = $derived(shown || !app.booted ? 0 : -1);

	/** 다른 글로 넘어가면 맨 위부터 보이게(앞 글에서 내린 스크롤이 남지 않게) */
	let el: HTMLElement | undefined = $state();
	$effect(() => {
		void doc.key;
		el?.scrollTo({ top: 0 });
	});

	function plain(e: MouseEvent) {
		return e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0;
	}
</script>

<article class="flat" aria-labelledby="doc-title" bind:this={el}>
	<p class="where">
		<span>[■] {doc.where}</span>{#if site.sample && doc.kind !== 'help' && doc.kind !== 'post'}<span>예시</span>{/if}
	</p>
	<h2 id="doc-title">{doc.title}</h2>
	<p class="meta">{doc.meta}</p>
	<dl>
		{#each doc.lines as [k, v], i (i)}
			<dt>{k}</dt>
			<dd>{v}</dd>
		{/each}
	</dl>

	{#each doc.sections ?? [] as sec (sec.title)}
		<section class="sec">
			<h3>{sec.title}</h3>
			{#if sec.text}<p>{sec.text}</p>{/if}
			{#if sec.items?.length}
				<ul>
					{#each sec.items as it, i (i)}<li>{it}</li>{/each}
				</ul>
			{/if}
		</section>
	{/each}

	{#if doc.kind === 'contact' && contact.email}
		<p class="actions">
			<a href="mailto:{contact.email}" tabindex={tab}>메일 쓰기 ({contact.email})</a>
			<button type="button" tabindex={tab} onclick={() => copyText(contact.email)}>주소 복사</button>
		</p>
	{/if}

	{#if doc.links.length}
		<ul class="links">
			{#each doc.links as l (l.url)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- 외부 링크 -->
					<a href={l.url} rel="noopener" target="_blank" tabindex={tab}
						>{l.label} <span class="host">{l.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
						<span aria-hidden="true">↗</span><span class="sr-only">(새 창)</span></a
					>
				</li>
			{/each}
		</ul>
	{/if}

	{#each doc.images as im (im.src)}
		<figure>
			<img src={im.src} alt={im.alt} loading="lazy" decoding="async" />
			<figcaption>{im.alt}</figcaption>
		</figure>
	{/each}

	{#if doc.kind === 'help'}
		<h3>만든 재료 (크레딧)</h3>
		<dl>
			{#each credits as [k, v] (k)}
				<dt>{k}</dt>
				<dd>{v}</dd>
			{/each}
		</dl>
	{/if}

	<nav class="doc-nav" aria-label="글 이동">
		<a
			href={bbsHref()}
			tabindex={tab}
			onclick={(e) => {
				if (plain(e)) return;
				e.preventDefault();
				back();
			}}>P 이전화면</a
		>
		{#if nxt}
			<a
				href={docHref(nxt)}
				tabindex={tab}
				onclick={(e) => {
					if (plain(e)) return;
					e.preventDefault();
					next();
				}}>N 다음 글</a
			>
		{/if}
	</nav>
</article>
