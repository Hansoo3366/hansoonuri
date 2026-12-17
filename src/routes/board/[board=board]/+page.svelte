<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { profile, site } from '#lib/content.ts';
	import { boardListSchema, role } from '#lib/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const b = $derived(data.bbs.board);
	const rows = $derived(data.bbs.rows);
	/** 검색 결과용: 누구의 무슨 게시판인지 + 최근 글 제목 */
	const lead = $derived(
		b.key === 'music' ? `${role} ${profile.name}의 추천 노래 ${rows.length}곡` : `${role} ${profile.name}의 글 ${rows.length}편`
	);
	const schema = $derived(
		boardListSchema(
			`/board/${b.key}`,
			`${b.name} · ${site.name}`,
			rows.map((r) => ({ title: r.title, path: `/board/${b.key}/${r.id}` }))
		)
	);
</script>

<Seo
	title="{b.name} · {site.name}"
	description="{lead}. {rows.length
		? rows
				.slice(0, 6)
				.map((r) => r.title)
				.join(', ')
		: b.description}"
	{schema}
/>
