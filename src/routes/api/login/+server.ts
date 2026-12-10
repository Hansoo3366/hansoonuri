import { json } from '@sveltejs/kit';
import { isAdmin, login, loginEnabled, logout } from '#lib/server/auth.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ cookies }) =>
	json({ enabled: loginEnabled(), admin: await isAdmin(cookies) });

export const POST: RequestHandler = async ({ request, cookies, url }) => {
	if (!loginEnabled()) return json({ ok: false, reason: 'disabled' }, { status: 503 });
	const body = (await request.json().catch(() => ({}))) as { password?: unknown };
	const ok =
		typeof body.password === 'string' &&
		body.password.length <= 200 &&
		(await login(body.password, cookies, url.protocol === 'https:'));
	// 틀리면 조금 기다리게 해서 마구 넣어 보기를 느리게 한다
	if (!ok) await new Promise((r) => setTimeout(r, 900));
	return json({ ok }, { status: ok ? 200 : 401 });
};

export const DELETE: RequestHandler = ({ cookies }) => {
	logout(cookies);
	return json({ ok: true });
};
