<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { site } from '#lib/content.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const b = $derived(data.bbs.board);
</script>

<Seo
	title="{b.title} · {site.name}"
	description="{b.name}: {data.bbs.rows.length
		? data.bbs.rows
				.slice(0, 8)
				.map((r) => r.title)
				.join(', ')
		: b.description}"
/>
