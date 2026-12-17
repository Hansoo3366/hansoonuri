<script lang="ts">
	import { page } from '$app/state';
	import { site } from '#lib/content.ts';
	import { abs, indexable, jsonLd, origin } from '#lib/seo.ts';

	let {
		title,
		description,
		type = 'website',
		schema,
		article,
		image: imagePath = '/og/site.png',
		imageAlt
	}: {
		title: string;
		description: string;
		type?: 'website' | 'article' | 'profile';
		schema?: Record<string, unknown>;
		/** og article:* (글 읽기 화면) */
		article?: { published: string; author: string; section: string | null };
		/** 공유 미리보기 그림 경로(글마다 /og/... 에서 만든 1200×630 PNG). 없으면 사이트 공통 그림 */
		image?: string;
		imageAlt?: string;
	} = $props();
	const canonical = $derived(origin ? abs(page.url.pathname) : '');
	const image = $derived(abs(imagePath));
	const alt = $derived(imageAlt ?? `${site.name}: 밤의 책상 위 CRT 모니터와 사이트 주인 소개`);
	// JSON-LD 는 <svelte:head> 안에서 {@html} 로만 넣을 수 있다. jsonLd() 가 '<' 를 이스케이프한다.
	const ld = $derived(schema ? `<script type="application/ld+json">${jsonLd(schema)}</` + 'script>' : '');
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	{#if !indexable}
		<meta name="robots" content="noindex, nofollow" />
	{/if}
	<meta property="og:type" content={type} />
	<meta property="og:site_name" content="{site.name} ({site.nameEn})" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={image} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={alt} />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:locale" content="ko_KR" />
	{#if article}
		<meta property="article:published_time" content={article.published} />
		<meta property="article:author" content={article.author} />
		{#if article.section}<meta property="article:section" content={article.section} />{/if}
	{/if}
	{#if canonical}
		<link rel="canonical" href={canonical} />
		<meta property="og:url" content={canonical} />
	{/if}
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
	<meta name="twitter:image:alt" content={alt} />
	<link rel="alternate" type="text/markdown" title="llms.txt" href="/llms.txt" />
	<link rel="alternate" type="application/rss+xml" title="{site.name} 글방" href="/rss.xml" />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html ld}
</svelte:head>
