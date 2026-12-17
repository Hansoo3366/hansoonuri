<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { categoryOf } from '#lib/boards.ts';
	import { profile, site } from '#lib/content.ts';
	import { plainText } from '#lib/richText.ts';
	import { abs, boardPostSchema, personId } from '#lib/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const p = $derived(data.read.post);
	const desc = $derived(
		p.board === 'music'
			? `${p.title}${p.artist ? ` - ${p.artist}` : ''}. ${plainText(p.body) || `${profile.name}의 ${site.name} 음악감상실 추천 노래.`}`.slice(0, 150)
			: plainText(p.body).slice(0, 150)
	);
	const url = $derived(abs(`/board/${p.board}/${p.id}`));
	/** 글쓴이는 자기소개의 Person(@id)과 같은 사람으로 잇는다 */
	const schema = $derived(
		boardPostSchema(
			p.board === 'music'
				? {
						'@type': 'MusicRecording',
						name: p.title,
						...(p.artist ? { byArtist: { '@type': 'MusicGroup', name: p.artist } } : {}),
						datePublished: p.created,
						inLanguage: 'ko-KR',
						url,
						description: desc,
						...(p.youtube ? { thumbnailUrl: abs(`/api/youtube/${p.youtube}/thumb`) } : {})
					}
				: {
						'@type': 'BlogPosting',
						headline: p.title.slice(0, 110),
						name: p.title,
						description: desc,
						datePublished: p.created,
						author: { '@id': personId },
						publisher: { '@id': personId },
						articleSection: categoryOf(p),
						inLanguage: 'ko-KR',
						url,
						mainEntityOfPage: { '@type': 'WebPage', '@id': url },
						image: abs(`/og/board/${p.board}/${p.id}.png`),
						wordCount: plainText(p.body).split(' ').filter(Boolean).length
					}
		)
	);
</script>

<Seo
	title="{p.title} · {site.name}"
	description={desc}
	type="article"
	{schema}
	article={{ published: p.created, author: profile.nick, section: p.board === 'article' ? categoryOf(p) : null }}
	image="/og/board/{p.board}/{p.id}.png"
	imageAlt="{p.title}: {p.board === 'music' ? '음악감상실 추천 노래' : '글방 글'} 카드"
/>
