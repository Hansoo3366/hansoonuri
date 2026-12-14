import { error } from '@sveltejs/kit';
import { hasYoutube } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/**
 * 음악감상실 플레이어 포스터: 유튜브 미리보기 그림(320×180)을 우리 서버가 대신 받아 준다.
 * 방문자 브라우저는 재생을 누르기 전까지 유튜브에 아무것도 요청하지 않는다.
 * 게시판에 올라온 영상만 받아 주고(남이 쓰는 프록시가 되지 않게), CDN 에 오래 캐시한다.
 */
export const GET: RequestHandler = async ({ params, fetch }) => {
	if (!/^[\w-]{11}$/.test(params.id)) error(400, '영상 ID 가 아닙니다.');
	if (!(await hasYoutube(params.id))) error(404, '게시판에 없는 영상입니다.');
	const res = await fetch(`https://i.ytimg.com/vi/${params.id}/mqdefault.jpg`).catch(() => null);
	if (!res?.ok) error(404, '미리보기 그림이 없습니다.');
	return new Response(await res.arrayBuffer(), {
		headers: {
			'content-type': res.headers.get('content-type') ?? 'image/jpeg',
			'cache-control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800'
		}
	});
};
