/**
 * 글방 · 음악감상실 글쓰기(옛날 편집기 화면)와 시삽 로그인.
 * 편집기에서 제목 · 본문을 한 번에 쓰고 Ctrl+Enter 로 저장, Esc 로 취소한다.
 * 음악은 유튜브 주소만 넣으면 제목 · 가수를 채워 준다.
 */
import { invalidateAll } from '$app/navigation';
import { DEFAULT_CATEGORY, LIMITS, youtubeId, type BbsPost, type BoardKey } from './boards';
import { synth } from './audio/synth';

interface WriterState {
	board: BoardKey | null;
	youtube: string;
	title: string;
	artist: string;
	category: string;
	body: string;
	/** 편집기 아래 안내/오류 */
	note: string;
	saving: boolean;
	/** 유튜브 정보 불러오는 중 */
	looking: boolean;
	/** 고치는 중인 글 번호(새 글이면 null) */
	editing: number | null;
}

export const writer: WriterState = $state({
	board: null,
	youtube: '',
	title: '',
	artist: '',
	category: DEFAULT_CATEGORY,
	body: '',
	note: '',
	saving: false,
	looking: false,
	editing: null
});

export const sysop = $state({
	/** 비밀번호 입력 중 */
	asking: false,
	/** 지우기 확인 중인 글 */
	confirmDelete: null as { board: BoardKey; id: number } | null
});

/** 편집기 열기. from 을 주면 그 글을 고친다 */
export function startWrite(board: BoardKey, from?: BbsPost): void {
	writer.board = board;
	writer.editing = from?.id ?? null;
	writer.youtube = from?.youtube ? `https://youtu.be/${from.youtube}` : '';
	writer.title = from?.title ?? '';
	writer.artist = from?.artist ?? '';
	writer.category = from?.category || DEFAULT_CATEGORY;
	writer.body = from?.body ?? '';
	writer.note = '';
	writer.saving = false;
	writer.looking = false;
}

export function cancelWrite(): void {
	writer.board = null;
	writer.editing = null;
}

/** 명령줄 이름표 */
export function promptLabel(): string | null {
	if (sysop.asking) return '비밀번호';
	if (sysop.confirmDelete) return '지울까요(Y/N)';
	if (writer.board) return '편집기';
	return null;
}

export function inputLimit(): number | null {
	if (sysop.asking) return 200;
	return null;
}

let lastLooked = '';
/** 유튜브 주소가 바뀌면 제목 · 가수를 채운다(비어 있는 칸만) */
export async function lookupYoutube(): Promise<void> {
	const id = youtubeId(writer.youtube);
	if (!id || id === lastLooked) return;
	lastLooked = id;
	writer.looking = true;
	writer.note = '영상 정보를 받는 중...';
	try {
		const res = await fetch(`/api/youtube/${id}`);
		if (!res.ok) {
			writer.note = '영상 정보를 못 받았습니다. 제목 · 가수를 직접 쓰세요.';
			return;
		}
		const d = (await res.json()) as { title?: string; artist?: string };
		if (!writer.title.trim() && d.title) writer.title = d.title;
		if (!writer.artist.trim() && d.artist) writer.artist = d.artist;
		writer.note = '제목 · 가수를 채웠습니다. 고칠 곳이 있으면 고치세요.';
	} catch {
		writer.note = '영상 정보를 못 받았습니다. 제목 · 가수를 직접 쓰세요.';
	} finally {
		writer.looking = false;
	}
}

/** 저장. 성공하면 새 글 번호 */
export async function saveWrite(): Promise<{ board: BoardKey; id: number } | null> {
	const b = writer.board;
	if (!b || writer.saving) return null;
	if (b === 'music' && !youtubeId(writer.youtube)) {
		writer.note = '유튜브 주소를 알아볼 수 없습니다.';
		synth.blip(false);
		return null;
	}
	if (!writer.title.trim()) {
		writer.note = '제목을 쓰세요.';
		synth.blip(false);
		return null;
	}
	if (b === 'article' && !writer.body.trim()) {
		writer.note = '본문이 비었습니다.';
		synth.blip(false);
		return null;
	}
	writer.saving = true;
	writer.note = '저장 중...';
	try {
		const editing = writer.editing;
		const res = await fetch(editing ? `/api/board/${b}/${editing}` : `/api/board/${b}`, {
			method: editing ? 'PATCH' : 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				title: writer.title,
				body: writer.body.replace(/\s+$/, ''),
				youtube: writer.youtube,
				artist: writer.artist,
				category: writer.category
			})
		});
		const data = (await res.json().catch(() => ({}))) as { id?: number; message?: string };
		if (!res.ok || !data.id) {
			writer.note = `저장하지 못했습니다: ${data.message ?? res.status}`;
			synth.blip(false);
			return null;
		}
		synth.chime();
		writer.board = null;
		writer.editing = null;
		// 고친 글은 같은 주소라 다시 불러와야 바뀐 내용이 보인다
		if (editing) await invalidateAll();
		return { board: b, id: data.id };
	} catch {
		writer.note = '저장하지 못했습니다: 통신 오류';
		synth.blip(false);
		return null;
	} finally {
		writer.saving = false;
	}
}

/** 편집기가 열려 있을 때 명령줄 입력: /q · 취소만 받는다. 처리했으면 true */
export function writerInput(raw: string): boolean {
	if (!writer.board) return false;
	if (/^\/?(q|취소)$/i.test(raw.trim())) cancelWrite();
	else writer.note = '편집기에서 쓰세요. Ctrl+Enter 저장 · Esc 취소';
	return true;
}

export { LIMITS };

// ------------------------------------------------------------ 시삽 로그인
export function askPassword(): void {
	sysop.asking = true;
}

export async function passwordInput(pw: string): Promise<string> {
	sysop.asking = false;
	if (!pw) return '로그인을 취소했습니다.';
	try {
		const res = await fetch('/api/login', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ password: pw })
		});
		if (res.status === 503) return '로그인이 설정되지 않았습니다(ADMIN_PASSWORD).';
		if (res.status === 429) return '지금은 받지 않습니다. 몇 초 뒤에 다시 해 보세요(여러 번 틀렸다면 15분 뒤).';
		if (!res.ok) {
			synth.blip(false);
			return '비밀번호가 틀렸습니다.';
		}
		synth.chime();
		await invalidateAll();
		return '시삽으로 로그인했습니다. 게시판에서 W 로 글을 씁니다.';
	} catch {
		return '통신 오류로 로그인하지 못했습니다.';
	}
}

export async function logoutSysop(): Promise<string> {
	await fetch('/api/login', { method: 'DELETE' }).catch(() => {});
	await invalidateAll();
	return '로그아웃했습니다.';
}

export async function deletePost(board: BoardKey, id: number): Promise<boolean> {
	const res = await fetch(`/api/board/${board}/${id}`, { method: 'DELETE' }).catch(() => null);
	return !!res?.ok;
}
