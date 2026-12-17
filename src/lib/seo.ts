/**
 * 검색엔진(SEO)과 AI 답변 엔진(GEO)이 읽는 기계용 정보:
 * 절대 주소, schema.org 구조화 데이터(JSON-LD), sitemap.xml · robots.txt · llms.txt 본문.
 * 모두 content/portfolio.json 에서만 만든다(지어내는 값 없음).
 */
import { allDocs, contact, postDocs, posts, profile, site, type Doc } from './content';

/** 배포 주소(끝 슬래시 없음). portfolio.json 의 site.url 이 비어 있으면 '' */
export const origin = site.url.replace(/\/+$/, '');

/** 예시 콘텐츠(site.sample)인 동안은 검색 색인을 막는다: 가짜 이름·글이 검색 결과에 남지 않게 */
export const indexable = !site.sample;

/** 경로 → 절대 주소(배포 주소가 없으면 경로 그대로) */
export const abs = (path: string): string => origin + (path === '/' ? '/' : path);

/** 사이트에 있는 모든 페이지 경로 */
export const sitePaths: string[] = ['/', '/bbs', '/board/article', '/board/music', ...allDocs.map((d) => d.path)];

type Json = Record<string, unknown>;

export const personId = abs('/about') + '#person';
export const websiteId = abs('/') + '#website';

/** 검색 결과 설명에 붙이는 직무(자기소개 첫 줄 '하는 일'의 첫 마디) */
export const role = (profile.lines[0]?.[1] ?? '').split('.')[0].trim();

export function person(): Json {
	const sameAs = contact.links.map((l) => l.url).filter((u) => /^https?:\/\//.test(u));
	return {
		'@type': 'Person',
		'@id': personId,
		name: profile.name,
		alternateName: profile.nick,
		description: profile.lines.map((l) => `${l[0]}: ${l[1]}`).join(' / '),
		url: abs('/about'),
		...(sameAs.length ? { sameAs } : {})
	};
}

export function website(): Json {
	return {
		'@type': 'WebSite',
		'@id': websiteId,
		name: site.name,
		alternateName: site.nameEn,
		description: site.description,
		inLanguage: 'ko-KR',
		url: abs('/'),
		author: { '@id': personId }
	};
}

function postSchema(d: Doc): Json {
	const p = posts.find((x) => x.slug === d.slug);
	return {
		'@type': 'CreativeWork',
		name: d.title,
		headline: d.title,
		description: d.description,
		url: abs(d.path),
		inLanguage: 'ko-KR',
		author: { '@id': personId },
		isPartOf: { '@id': websiteId },
		...(p ? { genre: p.category, keywords: p.tools.join(', '), temporalCoverage: p.period } : {}),
		...(d.images.length ? { image: d.images.map((im) => abs(im.src)) } : {})
	};
}

/** 페이지 종류별 JSON-LD(@graph 하나로 묶음) */
export function schemaFor(kind: 'home' | 'bbs' | Doc): Json {
	const graph: Json[] = [website(), person()];
	if (kind === 'home') {
		// 홈은 사이트와 사람만
	} else if (kind === 'bbs') {
		graph.push({
			'@type': 'CollectionPage',
			name: site.boardName,
			url: abs('/bbs'),
			isPartOf: { '@id': websiteId },
			mainEntity: {
				'@type': 'ItemList',
				itemListElement: postDocs.map((d, i) => ({
					'@type': 'ListItem',
					position: i + 1,
					name: d.title,
					url: abs(d.path)
				}))
			}
		});
	} else if (kind.kind === 'post') {
		graph.push(postSchema(kind));
	} else if (kind.kind === 'about') {
		graph.push({ '@type': 'ProfilePage', url: abs('/about'), mainEntity: { '@id': personId } });
	} else {
		graph.push({
			'@type': kind.kind === 'contact' ? 'ContactPage' : 'WebPage',
			name: kind.title,
			url: abs(kind.path),
			isPartOf: { '@id': websiteId }
		});
	}
	return { '@context': 'https://schema.org', '@graph': graph };
}

/** 글방 · 음악감상실 목록 화면: 사이트 · 사람 + 글 목록(CollectionPage) */
export function boardListSchema(path: string, name: string, items: { title: string; path: string }[]): Json {
	return {
		'@context': 'https://schema.org',
		'@graph': [
			website(),
			person(),
			{
				'@type': 'CollectionPage',
				name,
				url: abs(path),
				isPartOf: { '@id': websiteId },
				author: { '@id': personId },
				mainEntity: {
					'@type': 'ItemList',
					itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.title, url: abs(it.path) }))
				}
			}
		]
	};
}

/** 글방 · 음악감상실 글 하나: 사이트 · 사람 그래프에 묶어 글쓴이를 자기소개(Person)와 같은 사람으로 잇는다 */
export function boardPostSchema(post: Json): Json {
	return { '@context': 'https://schema.org', '@graph': [website(), person(), { ...post, isPartOf: { '@id': websiteId } }] };
}

/** <script> 안에 넣어도 안전한 JSON 문자열 */
export const jsonLd = (data: Json): string => JSON.stringify(data).replace(/</g, '\\u003c');

/** extra: DB 게시판 글 주소(/board/article/3 …)와 올린 시각. 게시판 목록은 가장 새 글 시각을 lastmod 로 */
export function sitemapXml(extra: { path: string; lastmod?: string }[] = []): string {
	const newest = (prefix: string) =>
		extra
			.flatMap((e) => (e.path.startsWith(prefix) && e.lastmod ? [e.lastmod] : []))
			.sort()
			.at(-1);
	const entries = [
		...sitePaths.map((p) => ({ path: p, lastmod: p.startsWith('/board/') ? newest(p + '/') : undefined })),
		...extra
	];
	const urls = origin
		? entries
				.map((e) => `\t<url><loc>${abs(e.path)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}</url>`)
				.join('\n')
		: '';
	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function robotsTxt(): string {
	if (!indexable) return 'User-agent: *\nDisallow: /\n';
	return `User-agent: *\nAllow: /\n${origin ? `\nSitemap: ${origin}/sitemap.xml\n` : ''}`;
}

/** llms.txt(https://llmstxt.org): AI 가 사이트 전체를 한 번에 읽을 수 있는 마크다운 요약 */
export function llmsTxt(
	board: { path: string; title: string; note: string; kind: 'article' | 'music' }[] = []
): string {
	const line = (d: Doc) => `- [${d.title}](${abs(d.path)}): ${d.description}`;
	const body = (d: Doc) =>
		[
			...d.lines.map(([k, v]) => `  - ${k}: ${v}`),
			...(d.sections ?? []).map(
				(x) => `  - ${x.title}: ${[x.text, ...(x.items ?? [])].filter(Boolean).join(' / ')}`
			)
		].join('\n');
	return [
		`# ${site.name} (${site.nameEn})`,
		'',
		`> ${site.description}`,
		'',
		...(site.sample && site.notice ? [site.notice, ''] : []),
		`만든 사람: ${profile.name} (${profile.nick}). ${profile.lines.map((l) => `${l[0]}: ${l[1]}`).join(' / ')}`,
		'',
		'## 작업',
		'',
		...postDocs.map((d) => `${line(d)}\n${body(d)}`),
		'',
		...(board.some((b) => b.kind === 'article')
			? ['## 글방', '', ...board.filter((b) => b.kind === 'article').map((b) => `- [${b.title}](${abs(b.path)})${b.note ? `: ${b.note}` : ''}`), '']
			: []),
		...(board.some((b) => b.kind === 'music')
			? ['## 음악감상실(추천 노래)', '', ...board.filter((b) => b.kind === 'music').map((b) => `- [${b.title}](${abs(b.path)})${b.note ? `: ${b.note}` : ''}`), '']
			: []),
		'## 기타',
		'',
		`- [자기소개](${abs('/about')})`,
		`- [연락처](${abs('/contact')}): ${contact.email || contact.links.map((l) => l.url).join(', ')}`,
		''
	].join('\n');
}
