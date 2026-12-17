import { sitemapXml } from '#lib/seo.ts';
import { allRowsSafe } from '#lib/server/db.ts';

// 글방 · 음악감상실 글이 늘어나므로 요청 때 만든다(1시간 캐시)
export const prerender = false;

export const GET = async () => {
	const rows = await allRowsSafe();
	return new Response(sitemapXml(rows.map((r) => ({ path: `/board/${r.board}/${r.id}`, lastmod: r.created }))), {
		headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600' }
	});
};
