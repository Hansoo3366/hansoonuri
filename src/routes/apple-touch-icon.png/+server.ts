import { pngResponse, touchIcon } from '#lib/server/og/render.ts';
import type { RequestHandler } from './$types';

// 아이폰 · 아이패드 홈 화면 아이콘(빌드 때 그린다)
export const prerender = true;

export const GET: RequestHandler = async () => pngResponse(await touchIcon(), 'public, max-age=86400');
