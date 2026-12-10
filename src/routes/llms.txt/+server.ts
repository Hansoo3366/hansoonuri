import { llmsTxt } from '#lib/seo.ts';

export const prerender = true;

export const GET = () =>
	new Response(llmsTxt(), { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
