import { error, json } from '@sveltejs/kit';
import { isAdmin } from '#lib/server/auth.ts';
import { createPost, dbConfigured } from '#lib/server/db.ts';
import { parsePostInput } from '#lib/server/postInput.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** 글쓰기(시삽만) */
export const POST: RequestHandler = async ({ params, request, cookies }) => {
	if (!(await isAdmin(cookies))) error(401, '시삽만 글을 쓸 수 있습니다.');
	if (!dbConfigured()) error(503, '저장소가 연결되지 않았습니다.');
	const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	const id = await createPost(parsePostInput(params.board, b));
	return json({ id });
};
