import { error } from '@sveltejs/kit';
import { posts } from '#lib/content.ts';
import { pngResponse, workCard } from '#lib/server/og/render.ts';
import type { EntryGenerator, RequestHandler } from './$types';

// 작업실 글은 portfolio.json 에서 오므로 빌드 때 미리 그려 둔다
export const prerender = true;
export const entries: EntryGenerator = () => posts.map((p) => ({ slug: p.slug }));

export const GET: RequestHandler = async ({ params }) => {
	const p = posts.find((x) => x.slug === params.slug);
	if (!p) error(404, '없는 글입니다.');
	const metrics = [...(p.metrics ?? [])];
	if (metrics.length < 3 && p.did?.length) metrics.push({ value: `${p.did.length}가지`, label: '한 일' });
	if (metrics.length < 3) metrics.push({ value: `${p.tools.length}종`, label: '도구' });
	const png = await workCard({ no: p.no, title: p.title, category: p.category, period: p.period, summary: p.summary, metrics });
	return pngResponse(png, 'public, max-age=86400');
};
