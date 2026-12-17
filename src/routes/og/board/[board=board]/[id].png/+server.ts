import { error } from '@sveltejs/kit';
import { categoryOf, stamp } from '#lib/boards.ts';
import { plainText } from '#lib/richText.ts';
import { articleCard, musicCard, pngResponse } from '#lib/server/og/render.ts';
import { dbConfigured, getPost } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

// 글방 · 음악감상실 글은 DB 에 있으므로 요청 때 그리고 CDN 에 하루 캐시(글을 고치면 늦어도 하루 뒤 바뀜)
export const prerender = false;

/** 유튜브 미리보기 그림을 data URI 로(실패하면 null: 그림 없이 그린다) */
async function thumb(id: string, f: typeof fetch): Promise<string | null> {
	const res = await f(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`).catch(() => null);
	if (!res?.ok) return null;
	return `data:image/jpeg;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
}

export const GET: RequestHandler = async ({ params, fetch }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1 || !dbConfigured()) error(404, '없는 글입니다.');
	// 조회수는 올리지 않는다(hit=false)
	const got = await getPost(params.board, id, false);
	if (!got) error(404, '없는 글입니다.');
	const p = got.post;
	const date = stamp(p.created).slice(0, 10);
	const png =
		p.board === 'music'
			? await musicCard({ id: p.id, title: p.title, artist: p.artist, date, thumb: p.youtube ? await thumb(p.youtube, fetch) : null })
			: await articleCard({ id: p.id, title: p.title, category: categoryOf(p), date, lead: plainText(p.body) });
	return pngResponse(png, 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
};
