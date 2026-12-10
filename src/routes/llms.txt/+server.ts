import { llmsTxt } from '#lib/seo.ts';
import { allRowsSafe } from '#lib/server/db.ts';

export const prerender = false;

export const GET = async () => {
	const rows = await allRowsSafe();
	const board = rows.map((r) => ({
		kind: r.board,
		path: `/board/${r.board}/${r.id}`,
		title: r.title,
		note: r.artist ?? ''
	}));
	return new Response(llmsTxt(board), {
		headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600' }
	});
};
