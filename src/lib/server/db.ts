/**
 * 글방 · 음악감상실 저장소: Neon Postgres(Vercel 마켓플레이스로 연결, DATABASE_URL).
 * 표는 처음 쓸 때 스스로 만든다(별도 마이그레이션 도구 없음).
 */
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import * as env from '$app/env/private';
import type { BbsPost, BbsRow, BoardKey } from '#lib/boards.ts';

let sql: NeonQueryFunction<false, false> | null = null;
let ready: Promise<void> | null = null;

export const dbConfigured = (): boolean => !!env.DATABASE_URL;

async function q(): Promise<NeonQueryFunction<false, false>> {
	if (!env.DATABASE_URL) throw new Error('DATABASE_URL 이 없습니다');
	sql ??= neon(env.DATABASE_URL);
	const s = sql;
	ready ??= (async () => {
		await s`CREATE TABLE IF NOT EXISTS bbs_posts (
			id SERIAL PRIMARY KEY,
			board TEXT NOT NULL,
			title TEXT NOT NULL,
			body TEXT NOT NULL DEFAULT '',
			youtube TEXT,
			artist TEXT,
			created TIMESTAMPTZ NOT NULL DEFAULT now(),
			hits INTEGER NOT NULL DEFAULT 0
		)`;
		await s`CREATE INDEX IF NOT EXISTS bbs_posts_board_id ON bbs_posts (board, id DESC)`;
		await s`CREATE TABLE IF NOT EXISTS bbs_login_fail (ip TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now())`;
		await s`CREATE INDEX IF NOT EXISTS bbs_login_fail_at ON bbs_login_fail (at)`;
	})().catch((e: unknown) => {
		ready = null;
		throw e;
	});
	await ready;
	return s;
}

type Raw = Record<string, unknown>;
const row = (r: Raw): BbsRow => ({
	id: Number(r.id),
	board: r.board as BoardKey,
	title: String(r.title),
	youtube: (r.youtube as string | null) ?? null,
	artist: (r.artist as string | null) ?? null,
	created: new Date(r.created as string).toISOString(),
	hits: Number(r.hits)
});

export async function listPosts(board: BoardKey): Promise<BbsRow[]> {
	const s = await q();
	const rows = (await s`SELECT id, board, title, youtube, artist, created, hits
		FROM bbs_posts WHERE board = ${board} ORDER BY id DESC LIMIT 200`) as Raw[];
	return rows.map(row);
}

/** 한 글 + 같은 게시판의 이전(더 오래된) · 다음(더 새) 글 번호. hit 이면 조회수 +1 */
export async function getPost(
	board: BoardKey,
	id: number,
	hit: boolean
): Promise<{ post: BbsPost; older: number | null; newer: number | null } | null> {
	const s = await q();
	const rows = (
		hit
			? await s`UPDATE bbs_posts SET hits = hits + 1 WHERE board = ${board} AND id = ${id} RETURNING *`
			: await s`SELECT * FROM bbs_posts WHERE board = ${board} AND id = ${id}`
	) as Raw[];
	if (!rows[0]) return null;
	const post: BbsPost = { ...row(rows[0]), body: String(rows[0].body) };
	const [o] = (await s`SELECT max(id) AS id FROM bbs_posts WHERE board = ${board} AND id < ${id}`) as Raw[];
	const [n] = (await s`SELECT min(id) AS id FROM bbs_posts WHERE board = ${board} AND id > ${id}`) as Raw[];
	return { post, older: o?.id != null ? Number(o.id) : null, newer: n?.id != null ? Number(n.id) : null };
}

export async function createPost(p: {
	board: BoardKey;
	title: string;
	body: string;
	youtube: string | null;
	artist: string | null;
}): Promise<number> {
	const s = await q();
	const [r] = (await s`INSERT INTO bbs_posts (board, title, body, youtube, artist)
		VALUES (${p.board}, ${p.title}, ${p.body}, ${p.youtube}, ${p.artist}) RETURNING id`) as Raw[];
	return Number(r.id);
}

export async function deletePost(board: BoardKey, id: number): Promise<boolean> {
	const s = await q();
	const rows = (await s`DELETE FROM bbs_posts WHERE board = ${board} AND id = ${id} RETURNING id`) as Raw[];
	return rows.length > 0;
}

/** 사이트맵 · llms.txt 용(실패하면 빈 목록) */
export async function allRowsSafe(): Promise<BbsRow[]> {
	if (!dbConfigured()) return [];
	try {
		const s = await q();
		return ((await s`SELECT id, board, title, youtube, artist, created, hits FROM bbs_posts ORDER BY id DESC LIMIT 1000`) as Raw[]).map(row);
	} catch {
		return [];
	}
}

/** 로그인 틀린 횟수 제한(15분 창): 한 IP 5번, 전체 20번을 넘으면 잠근다. 함수 인스턴스가 여러 개여도 DB 로 센다 */
const FAIL_WINDOW = '15 minutes';
const FAIL_PER_IP = 5;
const FAIL_TOTAL = 20;

export async function loginLocked(ip: string): Promise<boolean> {
	const s = await q();
	const [r] = (await s`SELECT
		count(*) FILTER (WHERE ip = ${ip}) AS mine,
		count(*) AS total
		FROM bbs_login_fail WHERE at > now() - ${FAIL_WINDOW}::interval`) as Raw[];
	return Number(r.mine) >= FAIL_PER_IP || Number(r.total) >= FAIL_TOTAL;
}

export async function recordLoginFail(ip: string): Promise<void> {
	const s = await q();
	await s`INSERT INTO bbs_login_fail (ip) VALUES (${ip})`;
	await s`DELETE FROM bbs_login_fail WHERE at < now() - interval '1 day'`;
}
