import { error, json } from '@sveltejs/kit';
import { isAdmin } from '#lib/server/auth.ts';
import { deletePost, updatePost } from '#lib/server/db.ts';
import { parsePostInput } from '#lib/server/postInput.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

function postId(raw: string): number {
	const id = Number(raw);
	if (!Number.isInteger(id) || id < 1) error(400, '잘못된 번호입니다.');
	return id;
}

/** 글 고치기(시삽만): 번호 · 쓴 날짜 · 조회수는 그대로 */
export const PATCH: RequestHandler = async ({ params, request, cookies }) => {
	if (!(await isAdmin(cookies))) error(401, '시삽만 고칠 수 있습니다.');
	const id = postId(params.id);
	const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	const ok = await updatePost(id, parsePostInput(params.board, b));
	if (!ok) error(404, '없는 글입니다.');
	return json({ id });
};

/** 글 지우기(시삽만) */
export const DELETE: RequestHandler = async ({ params, cookies }) => {
	if (!(await isAdmin(cookies))) error(401, '시삽만 지울 수 있습니다.');
	const ok = await deletePost(params.board, postId(params.id));
	if (!ok) error(404, '없는 글입니다.');
	return json({ ok });
};
