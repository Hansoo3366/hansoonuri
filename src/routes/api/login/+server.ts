import { json } from '@sveltejs/kit';
import { isAdmin, login, loginEnabled, logout } from '#lib/server/auth.ts';
import { beginLoginTry, dbConfigured, endLoginTry } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ cookies }) =>
	json({ enabled: loginEnabled(), admin: await isAdmin(cookies) });

export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	if (!loginEnabled()) return json({ ok: false, reason: 'disabled' }, { status: 503 });
	// 횟수를 셀 DB 가 없으면 로그인도 막는다(지연만으로는 동시에 여러 번 넣는 것을 못 막음)
	if (!dbConfigured()) return json({ ok: false, reason: 'disabled' }, { status: 503 });
	const t = await beginLoginTry(getClientAddress());
	if (t.blocked) return json({ ok: false, reason: 'locked' }, { status: 429 });
	// 전체 실패가 많을 때(여러 곳에서 대입 중일 때)는 모두 느리게
	if (t.slow) await new Promise((r) => setTimeout(r, 2500));
	const body = (await request.json().catch(() => ({}))) as { password?: unknown };
	const ok =
		typeof body.password === 'string' &&
		body.password.length <= 200 &&
		(await login(body.password, cookies, url.protocol === 'https:'));
	// 틀리면 조금 기다리게 해서 마구 넣어 보기를 느리게 한다
	await endLoginTry(t.id, ok);
	if (!ok) await new Promise((r) => setTimeout(r, 900));
	return json({ ok }, { status: ok ? 200 : 401 });
};

export const DELETE: RequestHandler = ({ cookies }) => {
	logout(cookies);
	return json({ ok: true });
};
