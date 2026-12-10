<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { site } from '#lib/content.ts';
	import { abs } from '#lib/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const p = $derived(data.read.post);
	const desc = $derived(
		p.board === 'music'
			? `${p.title}${p.artist ? ` - ${p.artist}` : ''}. ${p.body}`.slice(0, 150)
			: p.body.replace(/\s+/g, ' ').slice(0, 150)
	);
	const schema = $derived({
		'@context': 'https://schema.org',
		'@type': p.board === 'music' ? 'MusicRecording' : 'BlogPosting',
		name: p.title,
		headline: p.title,
		...(p.artist ? { byArtist: { '@type': 'MusicGroup', name: p.artist } } : {}),
		datePublished: p.created,
		inLanguage: 'ko-KR',
		url: abs(`/board/${p.board}/${p.id}`),
		description: desc
	});
</script>

<Seo title="{p.title} · {site.name}" description={desc} type="article" {schema} />
