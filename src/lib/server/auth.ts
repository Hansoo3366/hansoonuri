/**
 * 시삽(사이트 주인) 로그인: 비밀번호는 Vercel 환경 변수 ADMIN_PASSWORD 하나.
 * 맞으면 30일짜리 서명 쿠키(httpOnly)를 준다. 서명 키는 비밀번호에서 만들어
 * 비밀번호를 바꾸면 기존 로그인은 모두 풀린다.
 */
import * as env from '$app/env/private';
import type { Cookies } from '@sveltejs/kit';

const COOKIE = 'hn_sysop';
const DAYS = 30;
/** 한 번 로그인에 성공한 기기 표시(1년, 로그아웃해도 남음). 권한은 없고, 사이트 전체 시도 간격 제한만 건너뛴다 */
const DEVICE = 'hn_dev';
const DEVICE_DAYS = 365;
const enc = new TextEncoder();

export const loginEnabled = (): boolean => (env.ADMIN_PASSWORD ?? '').length >= 12;

async function hmac(data: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		'raw',
		enc.encode(`hansoonuri-session:${env.ADMIN_PASSWORD ?? ''}`),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
	return Buffer.from(sig).toString('base64url');
}

/** 길이와 무관하게 같은 시간이 걸리는 비교(둘 다 해시해서 비교) */
async function same(a: string, b: string): Promise<boolean> {
	const [x, y] = await Promise.all([
		crypto.subtle.digest('SHA-256', enc.encode(a)),
		crypto.subtle.digest('SHA-256', enc.encode(b))
	]);
	const u = new Uint8Array(x);
	const v = new Uint8Array(y);
	let d = 0;
	for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
	return d === 0;
}

export async function isAdmin(cookies: Cookies): Promise<boolean> {
	return loginEnabled() && signed(cookies, COOKIE, 'session');
}

/** 서명된 exp.sig 쿠키 확인. 용도(session · device)마다 `용도:exp` 로 서명해 서로 바꿔 쓸 수 없다 */
async function signed(cookies: Cookies, name: string, use: string): Promise<boolean> {
	const c = cookies.get(name);
	if (!c) return false;
	const [exp, sig, extra] = c.split('.');
	// exp 는 숫자만(다른 용도 접두어를 끼워 넣어 서명을 바꿔 쓰는 것을 막는다)
	if (extra !== undefined || !exp || !sig || !/^\d{13,15}$/.test(exp)) return false;
	if (Number(exp) < Date.now()) return false;
	return same(sig, await hmac(`${use}:${exp}`));
}

export async function trustedDevice(cookies: Cookies): Promise<boolean> {
	return loginEnabled() && signed(cookies, DEVICE, 'device');
}

export async function login(password: string, cookies: Cookies, secure: boolean): Promise<boolean> {
	if (!loginEnabled()) return false;
	if (!(await same(password, env.ADMIN_PASSWORD ?? ''))) return false;
	const exp = String(Date.now() + DAYS * 864e5);
	cookies.set(COOKIE, `${exp}.${await hmac(`session:${exp}`)}`, {
		path: '/',
		httpOnly: true,
		sameSite: 'strict',
		secure,
		maxAge: DAYS * 86400
	});
	const dexp = String(Date.now() + DEVICE_DAYS * 864e5);
	cookies.set(DEVICE, `${dexp}.${await hmac(`device:${dexp}`)}`, {
		path: '/api/login',
		httpOnly: true,
		sameSite: 'strict',
		secure,
		maxAge: DEVICE_DAYS * 86400
	});
	return true;
}

export function logout(cookies: Cookies): void {
	cookies.delete(COOKIE, { path: '/' });
}
