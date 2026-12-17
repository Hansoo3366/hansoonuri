import { BOARDS, categoryOf } from '#lib/boards.ts';
import { profile, site } from '#lib/content.ts';
import { plainText } from '#lib/richText.ts';
import { abs, origin, role } from '#lib/seo.ts';
import { recentPostsSafe } from '#lib/server/db.ts';

// 글방 새 글 알림(RSS 2.0): 네이버 서치어드바이저 · 구글 · 피드 리더가 새 글을 빨리 찾게 한다
export const prerender = false;

const x = (s: string): string =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const GET = async () => {
	const posts = await recentPostsSafe('article', 20);
	const items = posts
		.map((p) => {
			const url = abs(`/board/article/${p.id}`);
			return [
				'\t\t<item>',
				`\t\t\t<title>${x(p.title)}</title>`,
				`\t\t\t<link>${url}</link>`,
				`\t\t\t<guid isPermaLink="true">${url}</guid>`,
				`\t\t\t<pubDate>${new Date(p.created).toUTCString()}</pubDate>`,
				`\t\t\t<category>${x(categoryOf(p))}</category>`,
				`\t\t\t<dc:creator>${x(profile.name)}</dc:creator>`,
				`\t\t\t<description>${x(plainText(p.body).slice(0, 300))}</description>`,
				'\t\t</item>'
			].join('\n');
		})
		.join('\n');
	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
	<channel>
		<title>${x(`${BOARDS.article.name} · ${site.name}`)}</title>
		<link>${abs('/board/article')}</link>
		<description>${x(`${role} ${profile.name}의 글 모음`)}</description>
		<language>ko-KR</language>
		${origin ? `<atom:link href="${abs('/rss.xml')}" rel="self" type="application/rss+xml" />` : ''}
		${posts[0] ? `<lastBuildDate>${new Date(posts[0].created).toUTCString()}</lastBuildDate>` : ''}
${items}
	</channel>
</rss>
`;
	return new Response(xml, {
		headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600' }
	});
};
