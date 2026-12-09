<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { back, next, setReader } from '#lib/director.svelte.ts';
	import { contact, credits, nextPost, site, type Doc } from '#lib/content.ts';
	import { copyText } from './copy';
	import { bbsHref, docHref } from '#lib/paths.ts';

	let { doc }: { doc: Doc } = $props();
	const nxt = $derived(doc.kind === 'post' ? nextPost(doc.key) : undefined);
	/** 화면에 보일 때만 탭 순서에 넣는다(숨김 상태에서도 화면 낭독기는 읽는다) */
	const shown = $derived(app.mode === 'cyber' && (!app.gl || app.reader));
	const tab = $derived(shown || !app.booted ? 0 : -1);

	function plain(e: MouseEvent) {
		return e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0;
	}
</script>

<article class="flat" aria-labelledby="doc-title">
	<p class="where">
		<span>[■] {doc.where}</span>{#if site.sample && doc.kind !== 'help'}<span
				>{doc.kind === 'post' ? '예시 글' : '예시'}</span
			>{/if}
	</p>
	<h2 id="doc-title">{doc.title}</h2>
	<p class="meta">{doc.meta}</p>
	<dl>
		{#each doc.lines as [k, v], i (i)}
			<dt>{k}</dt>
			<dd>{v}</dd>
		{/each}
	</dl>

	{#if doc.kind === 'contact'}
		<p class="actions">
			<a href="mailto:{contact.email}" tabindex={tab}>메일 쓰기 ({contact.email})</a>
			<button type="button" tabindex={tab} onclick={() => copyText(contact.email)}>주소 복사</button>
		</p>
	{/if}

	{#if doc.links.length}
		<ul class="links">
			{#each doc.links as l (l.url)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- 외부 링크 -->
				<li><a href={l.url} rel="noopener" target="_blank" tabindex={tab}>{l.label}</a></li>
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
				}}>N 다음 글: {nxt.title}</a
			>
		{/if}
		{#if app.gl && app.reader}
			<button type="button" onclick={() => setReader(false)}>3D 패널로 돌아가기</button>
		{/if}
	</nav>
</article>
