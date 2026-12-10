import { error } from '@sveltejs/kit';
import { LIMITS, youtubeId, type BoardKey } from '#lib/boards.ts';

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** 글쓰기 · 고치기 요청 본문 검사(틀리면 400) */
export function parsePostInput(board: BoardKey, b: Record<string, unknown>) {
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
	return { board, title, body, youtube, artist, category };
}
