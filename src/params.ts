import { defineParams } from '@sveltejs/kit/params';

/** 주소 규칙: [board=board] 는 글방(article) · 음악감상실(music)만 */
export const params = defineParams({
	board: (p: string) => (p === 'article' || p === 'music' ? p : undefined)
});
