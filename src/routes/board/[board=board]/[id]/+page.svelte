<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { categoryOf } from '#lib/boards.ts';
	import { contact, profile, site } from '#lib/content.ts';
	import { plainText } from '#lib/richText.ts';
	import { abs } from '#lib/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const p = $derived(data.read.post);
	const desc = $derived(
		p.board === 'music'
			? `${p.title}${p.artist ? ` - ${p.artist}` : ''}. ${plainText(p.body)}`.slice(0, 150)
			: plainText(p.body).slice(0, 150)
	);
	const url = $derived(abs(`/board/${p.board}/${p.id}`));
	/** 글쓴이: 사이트 주인(시삽). 자기소개 화면 · GitHub 로 이어 준다 */
	const author = {
		'@type': 'Person',
		name: profile.name,
		alternateName: profile.nick,
		url: abs('/about'),
		sameAs: contact.links.map((l) => l.url).filter((u) => /^https:\/\//.test(u))
	};
	const schema = $derived(
		p.board === 'music'
			? {
					'@context': 'https://schema.org',
					'@type': 'MusicRecording',
					name: p.title,
					...(p.artist ? { byArtist: { '@type': 'MusicGroup', name: p.artist } } : {}),
					datePublished: p.created,
					inLanguage: 'ko-KR',
					url,
					description: desc
				}
			: {
					'@context': 'https://schema.org',
					'@type': 'BlogPosting',
					headline: p.title.slice(0, 110),
					name: p.title,
					description: desc,
					datePublished: p.created,
					author,
					publisher: author,
					articleSection: categoryOf(p),
					inLanguage: 'ko-KR',
					url,
					mainEntityOfPage: { '@type': 'WebPage', '@id': url },
					image: abs('/og-image.png'),
					wordCount: plainText(p.body).split(' ').filter(Boolean).length
				}
	);
</script>

<Seo
	title="{p.title} · {site.name}"
	description={desc}
	type="article"
	{schema}
	article={{ published: p.created, author: profile.nick, section: p.board === 'article' ? categoryOf(p) : null }}
/>
