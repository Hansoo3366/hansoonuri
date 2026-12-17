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
		// 게시판마다 1부터 매기는 번호(no) · 글방 분류(category). 예전 글은 올린 순서대로 번호를 채운다
		await s`ALTER TABLE bbs_posts ADD COLUMN IF NOT EXISTS no INTEGER`;
		await s`ALTER TABLE bbs_posts ADD COLUMN IF NOT EXISTS category TEXT`;
		await s`UPDATE bbs_posts p SET no = x.rn
			FROM (SELECT id, row_number() OVER (PARTITION BY board ORDER BY id) AS rn FROM bbs_posts) x
			WHERE p.id = x.id AND p.no IS NULL`;
		await s`CREATE UNIQUE INDEX IF NOT EXISTS bbs_posts_board_no ON bbs_posts (board, no)`;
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
	id: Number(r.no),
	board: r.board as BoardKey,
	title: String(r.title),
	youtube: (r.youtube as string | null) ?? null,
	artist: (r.artist as string | null) ?? null,
	category: (r.category as string | null) ?? null,
	created: new Date(r.created as string).toISOString(),
	hits: Number(r.hits)
});

export async function listPosts(board: BoardKey): Promise<BbsRow[]> {
	const s = await q();
	const rows = (await s`SELECT no, board, title, youtube, artist, category, created, hits
		FROM bbs_posts WHERE board = ${board} ORDER BY no DESC LIMIT 200`) as Raw[];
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
			? await s`UPDATE bbs_posts SET hits = hits + 1 WHERE board = ${board} AND no = ${id} RETURNING *`
			: await s`SELECT * FROM bbs_posts WHERE board = ${board} AND no = ${id}`
	) as Raw[];
	if (!rows[0]) return null;
	const post: BbsPost = { ...row(rows[0]), body: String(rows[0].body) };
	const [o] = (await s`SELECT max(no) AS id FROM bbs_posts WHERE board = ${board} AND no < ${id}`) as Raw[];
	const [n] = (await s`SELECT min(no) AS id FROM bbs_posts WHERE board = ${board} AND no > ${id}`) as Raw[];
	return { post, older: o?.id != null ? Number(o.id) : null, newer: n?.id != null ? Number(n.id) : null };
}

export async function createPost(p: {
	board: BoardKey;
	title: string;
	body: string;
	youtube: string | null;
	artist: string | null;
	category: string | null;
}): Promise<number> {
	const s = await q();
	// 번호는 그 게시판의 마지막 번호 + 1 (시삽 혼자 쓰므로 동시에 쓸 일은 없다. 겹치면 고유 색인이 막는다)
	const [r] = (await s`INSERT INTO bbs_posts (board, no, title, body, youtube, artist, category)
		SELECT ${p.board}, coalesce(max(no), 0) + 1, ${p.title}, ${p.body}, ${p.youtube}, ${p.artist}, ${p.category}
		FROM bbs_posts WHERE board = ${p.board}
		RETURNING no`) as Raw[];
	return Number(r.no);
}

export async function updatePost(
	id: number,
	p: { board: BoardKey; title: string; body: string; youtube: string | null; artist: string | null; category: string | null }
): Promise<boolean> {
	const s = await q();
	const rows = (await s`UPDATE bbs_posts
		SET title = ${p.title}, body = ${p.body}, youtube = ${p.youtube}, artist = ${p.artist}, category = ${p.category}
		WHERE board = ${p.board} AND no = ${id} RETURNING no`) as Raw[];
	return rows.length > 0;
}

export async function deletePost(board: BoardKey, id: number): Promise<boolean> {
	const s = await q();
	const rows = (await s`DELETE FROM bbs_posts WHERE board = ${board} AND no = ${id} RETURNING no`) as Raw[];
	return rows.length > 0;
}

/** RSS 용: 최근 글(본문 포함). 실패하면 빈 목록 */
export async function recentPostsSafe(board: BoardKey, limit = 20): Promise<BbsPost[]> {
	if (!dbConfigured()) return [];
	try {
		const s = await q();
		const rows = (await s`SELECT * FROM bbs_posts WHERE board = ${board} ORDER BY no DESC LIMIT ${limit}`) as Raw[];
		return rows.map((r) => ({ ...row(r), body: String(r.body) }));
	} catch {
		return [];
	}
}

/** 음악감상실에 이 유튜브 영상을 올린 글이 있는지(포스터 프록시용, 실패하면 false) */
export async function hasYoutube(id: string): Promise<boolean> {
	if (!dbConfigured()) return false;
	try {
		const s = await q();
		return ((await s`SELECT 1 FROM bbs_posts WHERE youtube = ${id} LIMIT 1`) as Raw[]).length > 0;
	} catch {
		return false;
	}
}

/** 사이트맵 · llms.txt 용(실패하면 빈 목록) */
export async function allRowsSafe(): Promise<BbsRow[]> {
	if (!dbConfigured()) return [];
	try {
		const s = await q();
		return ((await s`SELECT no, board, title, youtube, artist, category, created, hits FROM bbs_posts ORDER BY board, no DESC LIMIT 1000`) as Raw[]).map(row);
	} catch {
		return [];
	}
}

/**
 * 로그인 시도 제한. 비밀번호를 확인하기 **전에**, advisory lock 으로 줄 세운 한 트랜잭션에서
 * "받아 줄지"를 정하고 받아 준 시도만 적는다(동시에 보내도 한도를 못 넘음). 맞으면 그 기록은 지운다.
 * - 한 곳(IPv4 주소 · IPv6 /64)에서 15분에 5번까지
 * - 전체로 15분에 20번을 넘으면, 사이트 전체에서 시도 사이 최소 간격 3초(DB 기준)
 *   → 여러 곳에서 대입해도 하루 최대 약 2만 8천 번
 * - 전에 로그인에 성공한 기기(trusted, 서명 쿠키)는 전체 간격 제한을 건너뛴다 → 남이 주인을 막지 못함
 */
export function ipKey(ip: string): string {
	if (!ip.includes(':') || ip.startsWith('::ffff:')) return ip.replace(/^::ffff:/, '');
	const [head, tail = ''] = ip.toLowerCase().split('::');
	const h = head ? head.split(':') : [];
	const t = tail ? tail.split(':') : [];
	const full = ip.includes('::') ? [...h, ...Array<string>(8 - h.length - t.length).fill('0'), ...t] : h;
	return `${full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

export async function beginLoginTry(ip: string, trusted: boolean): Promise<number | null> {
	const s = await q();
	const key = ipKey(ip);
	const [, ins] = (await s.transaction((t) => [
		t`SELECT pg_advisory_xact_lock(7311)`,
		t`INSERT INTO bbs_login_try (ip) SELECT ${key} WHERE
			(SELECT count(*) FROM bbs_login_try WHERE ip = ${key} AND at > now() - interval '15 minutes') < 5
			AND (
				${trusted}::boolean
				OR (SELECT count(*) FROM bbs_login_try WHERE at > now() - interval '15 minutes') < 20
				OR coalesce((SELECT max(at) FROM bbs_login_try), '-infinity') < now() - interval '3 seconds'
			)
			RETURNING id`
	])) as Raw[][];
	return ins.length ? Number(ins[0].id) : null;
}

/** 맞힌 시도는 지우고, 하루 지난 기록은 청소 */
export async function endLoginTry(id: number, ok: boolean): Promise<void> {
	const s = await q();
	if (ok) await s`DELETE FROM bbs_login_try WHERE id = ${id}`;
	await s`DELETE FROM bbs_login_try WHERE at < now() - interval '1 day'`;
}
