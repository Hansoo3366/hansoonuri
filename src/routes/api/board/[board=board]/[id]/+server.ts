import { error, json } from '@sveltejs/kit';
import { isAdmin } from '#lib/server/auth.ts';
import { deletePost } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** 글 지우기(시삽만) */
export const DELETE: RequestHandler = async ({ params, cookies }) => {
	if (!(await isAdmin(cookies))) error(401, '시삽만 지울 수 있습니다.');
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(400, '잘못된 번호입니다.');
	const ok = await deletePost(params.board, id);
	if (!ok) error(404, '없는 글입니다.');
	return json({ ok });
};
