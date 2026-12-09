import { error } from '@sveltejs/kit';
import { docBySlug, posts } from '#lib/content.ts';
import type { EntryGenerator, PageLoad } from './$types';

/** content/portfolio.json 의 글마다 정적 HTML 을 만든다 */
export const entries: EntryGenerator = () => posts.map((p) => ({ slug: p.slug }));

export const load: PageLoad = ({ params }) => {
	const doc = docBySlug(params.slug);
	if (!doc) error(404, '없는 글입니다.');
	return { key: doc.key };
};
