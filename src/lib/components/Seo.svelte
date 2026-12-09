<script lang="ts">
	import { page } from '$app/state';
	import { site } from '#lib/content.ts';

	let { title, description }: { title: string; description: string } = $props();
	const base = site.url.replace(/\/+$/, '');
	const canonical = $derived(base ? base + page.url.pathname : '');
	const image = `${base}/og-image.png`;
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="{site.name} ({site.nameEn})" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={image} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="밤의 책상 위 CRT 모니터에 {site.name} 접속 화면이 켜져 있다" />
	<meta property="og:locale" content="ko_KR" />
	{#if canonical}
		<link rel="canonical" href={canonical} />
		<meta property="og:url" content={canonical} />
	{/if}
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
</svelte:head>
