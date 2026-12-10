import { error, json } from '@sveltejs/kit';
import { isAdmin } from '#lib/server/auth.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** 영상 제목 끝에 붙는 군더더기: (Official Video) · [MV] · Dance Video · Lyrics … */
const NOISE =
	/\s*[([【]?\s*(official\s*(music\s*)?(video|audio|mv|m\/v)|m\/?v|music\s*video|dance\s*video|lyric(s)?\s*video|lyrics?|audio|visualizer|4k|hd)\s*[)\]】]?\s*$/i;

function cleanTitle(t: string, artist: string): string {
	// 괄호 안에 Official · MV · Video · Remaster 같은 말이 든 덩어리는 통째로 뗀다
	let s = t
		.replace(/\s*[[(【][^\])】]*?(official|m\/?v|video|audio|lyric|remaster|4k|hd|visualizer|teaser)[^\])】]*[\])】]/gi, '')
		.trim();
	for (let i = 0; i < 3; i++) s = s.replace(NOISE, '').trim();
	// "가수 - 제목" 꼴이면 가수 부분을 뗀다
	const m = s.match(/^(.+?)\s+[-–—]\s+(.+)$/);
	if (m && artist && m[1].toLowerCase().includes(artist.toLowerCase())) s = m[2];
	return s.slice(0, 80);
}

const cleanArtist = (a: string) =>
	a.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').replace(/\s*official$/i, '').trim().slice(0, 60);

/** 글쓰기 편집기에서 유튜브 주소를 넣으면 제목 · 가수를 채워 준다(시삽만, 남이 쓰는 프록시가 되지 않게) */
export const GET: RequestHandler = async ({ params, cookies, fetch }) => {
	if (!(await isAdmin(cookies))) error(401, '시삽만 쓸 수 있습니다.');
	if (!/^[\w-]{11}$/.test(params.id)) error(400, '영상 ID 가 아닙니다.');
	const u = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${params.id}`)}`;
	const res = await fetch(u).catch(() => null);
	if (!res?.ok) error(404, '영상 정보를 찾지 못했습니다.');
	const d = (await res.json()) as { title?: unknown; author_name?: unknown };
	const artist = typeof d.author_name === 'string' ? cleanArtist(d.author_name) : '';
	const title = typeof d.title === 'string' ? cleanTitle(d.title, artist) : '';
	return json({ title, artist }, { headers: { 'cache-control': 'private, max-age=3600' } });
};
