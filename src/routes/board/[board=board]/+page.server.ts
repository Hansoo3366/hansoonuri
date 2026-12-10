import { BOARDS, type BbsRow } from '#lib/boards.ts';
import { isAdmin } from '#lib/server/auth.ts';
import { dbConfigured, listPosts } from '#lib/server/db.ts';
import type { PageServerLoad } from './$types';

// DB 에서 그때그때 읽는다
export const prerender = false;

export const load: PageServerLoad = async ({ params, cookies }) => {
	const board = params.board;
	let rows: BbsRow[] = [];
	let failed = false;
	if (dbConfigured()) {
		try {
			rows = await listPosts(board);
		} catch (e) {
			console.error(e);
			failed = true;
		}
	} else failed = true;
	return { bbs: { board: BOARDS[board], rows, failed }, admin: await isAdmin(cookies) };
};
