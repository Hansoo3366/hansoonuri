/** DB 게시판(글방 · 음악감상실) 공통 정의 — 서버와 브라우저가 함께 쓴다 */
export type BoardKey = 'article' | 'music';

export interface BoardInfo {
	key: BoardKey;
	name: string;
	title: string;
	description: string;
}

export const BOARDS: Record<BoardKey, BoardInfo> = {
	article: {
		key: 'article',
		name: '글방',
		title: '글방 (go WRITE)',
		description: '시삽이 쓰는 글 모음'
	},
	music: {
		key: 'music',
		name: '음악감상실',
		title: '음악감상실 (go MUSIC)',
		description: '시삽이 추천하는 노래'
	}
};

export interface BbsPost {
	/** 게시판마다 1부터 매기는 글 번호(주소에 쓰는 번호) */
	id: number;
	board: BoardKey;
	title: string;
	body: string;
	youtube: string | null;
	artist: string | null;
	/** 글방 분류(없으면 '글') */
	category: string | null;
	created: string;
	hits: number;
}

/** 목록용(본문 없음) */
export type BbsRow = Omit<BbsPost, 'body'>;

/** 유튜브 주소 → 영상 ID(11자). 못 찾으면 null */
export function youtubeId(input: string): string | null {
	const s = input.trim();
	if (/^[\w-]{11}$/.test(s)) return s;
	try {
		const u = new URL(s);
		const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
		let id: string | null = null;
		if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
		else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
			id = u.searchParams.get('v');
			const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/);
			if (!id && m) id = m[1];
		}
		return id && /^[\w-]{11}$/.test(id) ? id : null;
	} catch {
		return null;
	}
}

const KST = new Intl.DateTimeFormat('en-CA', {
	timeZone: 'Asia/Seoul',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	hour12: false
});

/** 2026.12.10 14:22 (한국 시간 — 서버와 브라우저가 같은 글자를 내도록) */
export function stamp(iso: string): string {
	const v: Record<string, string> = {};
	for (const p of KST.formatToParts(Date.parse(iso))) v[p.type] = p.value;
	return `${v.year}.${v.month}.${v.day} ${v.hour === '24' ? '00' : v.hour}:${v.minute}`;
}

export const LIMITS = { title: 80, body: 20000, artist: 60, line: 200, category: 20 };

/** 글방 분류 기본값 */
export const DEFAULT_CATEGORY = '글';
export const categoryOf = (r: { category: string | null }): string => r.category || DEFAULT_CATEGORY;
