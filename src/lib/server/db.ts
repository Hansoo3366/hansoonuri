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
		await s`DROP TABLE IF EXISTS bbs_login_fail`;
		await s`CREATE TABLE IF NOT EXISTS bbs_login_try (
			id BIGSERIAL PRIMARY KEY,
			ip TEXT NOT NULL,
			at TIMESTAMPTZ NOT NULL DEFAULT now()
		)`;
		await s`CREATE INDEX IF NOT EXISTS bbs_login_try_at ON bbs_login_try (at)`;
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

/**
 * 로그인 시도 제한(15분 창). 비밀번호를 확인하기 **전에** 시도를 먼저 적고 같은 트랜잭션에서 센다
 * (advisory lock 으로 줄 세워서, 동시에 여러 번 보내도 한도를 못 넘는다). 맞으면 그 기록은 지운다.
 * - 한 IP 5번 넘으면 잠금(429)
 * - 전체가 많으면 잠그지 않고 느리게만 한다(남이 주인을 잠가 버리지 못하게)
 */
const TRY_PER_IP = 5;
const TRY_TOTAL_SLOW = 20;

export type LoginTry = { id: number; blocked: boolean; slow: boolean };

export async function beginLoginTry(ip: string): Promise<LoginTry> {
	const s = await q();
	const [, ins, cnt] = (await s.transaction((t) => [
		t`SELECT pg_advisory_xact_lock(7311)`,
		t`INSERT INTO bbs_login_try (ip) VALUES (${ip}) RETURNING id`,
		t`SELECT count(*) FILTER (WHERE ip = ${ip}) AS mine, count(*) AS total
			FROM bbs_login_try WHERE at > now() - interval '15 minutes'`
	])) as Raw[][];
	return {
		id: Number(ins[0].id),
		blocked: Number(cnt[0].mine) > TRY_PER_IP,
		slow: Number(cnt[0].total) > TRY_TOTAL_SLOW
	};
}

/** 맞힌 시도는 지우고, 하루 지난 기록은 청소 */
export async function endLoginTry(id: number, ok: boolean): Promise<void> {
	const s = await q();
	if (ok) await s`DELETE FROM bbs_login_try WHERE id = ${id}`;
	await s`DELETE FROM bbs_login_try WHERE at < now() - interval '1 day'`;
}
