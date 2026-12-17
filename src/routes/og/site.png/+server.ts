import { pngResponse, siteCard } from '#lib/server/og/render.ts';
import type { RequestHandler } from './$types';

// 홈 · 목록 · 소개 화면 공통 미리보기(빌드 때 그린다)
export const prerender = true;

export const GET: RequestHandler = async () => pngResponse(await siteCard(), 'public, max-age=86400');
