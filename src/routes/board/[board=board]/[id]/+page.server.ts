import { error } from '@sveltejs/kit';
import { BOARDS } from '#lib/boards.ts';
import { isAdmin } from '#lib/server/auth.ts';
import { dbConfigured, getPost } from '#lib/server/db.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params, cookies }) => {
	const board = params.board;
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, '없는 글입니다.');
	if (!dbConfigured()) error(503, '저장소가 연결되지 않았습니다.');
	const got = await getPost(board, id, true);
	if (!got) error(404, '없는 글입니다.');
	return { read: { board: BOARDS[board], ...got }, admin: await isAdmin(cookies) };
};
