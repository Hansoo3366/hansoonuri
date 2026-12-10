import { error, json } from '@sveltejs/kit';
import { LIMITS, youtubeId } from '#lib/boards.ts';
import { isAdmin } from '#lib/server/auth.ts';
import { createPost, dbConfigured } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** 글쓰기(시삽만) */
export const POST: RequestHandler = async ({ params, request, cookies }) => {
	if (!(await isAdmin(cookies))) error(401, '시삽만 글을 쓸 수 있습니다.');
	if (!dbConfigured()) error(503, '저장소가 연결되지 않았습니다.');
	const board = params.board;
	const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	const title = str(b.title, LIMITS.title);
	const body = str(b.body, LIMITS.body);
	let youtube: string | null = null;
	if (board === 'music') {
		youtube = youtubeId(str(b.youtube, 300));
		if (!youtube) error(400, '유튜브 주소를 알아볼 수 없습니다.');
	}
	if (!title) error(400, '제목이 비었습니다.');
	if (board === 'article' && !body) error(400, '본문이 비었습니다.');
	const artist = board === 'music' ? str(b.artist, LIMITS.artist) || null : null;
	const category = board === 'article' ? str(b.category, LIMITS.category) || null : null;
	const id = await createPost({ board, title, body, youtube, artist, category });
	return json({ id });
};
