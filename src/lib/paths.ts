/** 사이트 내부 주소: base 경로가 생겨도 깨지지 않도록 모두 resolve() 로 만든다 */
import { resolve } from '$app/paths';
import type { Doc } from './content';

export const homeHref = () => resolve('/');
export const bbsHref = () => resolve('/bbs');
export const aboutHref = () => resolve('/about');

export function docHref(d: Doc) {
	switch (d.kind) {
		case 'post':
			return resolve('/work/[slug]', { slug: d.slug ?? '' });
		case 'about':
			return resolve('/about');
		case 'contact':
			return resolve('/contact');
		default:
			return resolve('/help');
	}
}

export const boardHref = (board: 'article' | 'music') => resolve('/board/[board=board]', { board });
/** 목록 골라 보기: /board/music?artist=… (value 가 null 이면 전체) */
export const boardFilterHref = (board: 'article' | 'music', key: string, value: string | null) =>
	value === null
		? boardHref(board)
		: resolve(`/board/[board=board]?${key}=${encodeURIComponent(value)}`, { board });
export const boardPostHref = (board: 'article' | 'music', id: number) =>
	resolve('/board/[board=board]/[id]', { board, id: String(id) });
