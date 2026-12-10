/**
 * 글방 · 음악감상실 글쓰기(옛날 PC통신 줄 편집기 방식)와 시삽 로그인.
 * 명령줄 한 줄 = 입력 한 번. 본문은 한 줄씩 쓰고 마침표(.)만 쳐서 끝낸다.
 */
import { invalidateAll } from '$app/navigation';
import { LIMITS, youtubeId, type BoardKey } from './boards';
import { synth } from './audio/synth';

type Step = 'url' | 'title' | 'artist' | 'body' | 'confirm';

interface WriterState {
	board: BoardKey | null;
	step: Step;
	title: string;
	youtube: string;
	artist: string;
	lines: string[];
	/** 화면 맨 아래 안내/오류 */
	note: string;
	saving: boolean;
}

export const writer: WriterState = $state({
	board: null,
	step: 'title',
	title: '',
	youtube: '',
	artist: '',
	lines: [],
	note: '',
	saving: false
});

export const sysop = $state({
	/** 비밀번호 입력 중 */
	asking: false,
	/** 지우기 확인 중인 글 */
	confirmDelete: null as { board: BoardKey; id: number } | null
});

export function startWrite(board: BoardKey): void {
	writer.board = board;
	writer.step = board === 'music' ? 'url' : 'title';
	writer.title = '';
	writer.youtube = '';
	writer.artist = '';
	writer.lines = [];
	writer.note = '';
	writer.saving = false;
}

export function cancelWrite(): void {
	writer.board = null;
}

/** 명령줄 이름표 */
export function promptLabel(): string | null {
	if (sysop.asking) return '비밀번호';
	if (sysop.confirmDelete) return '지울까요(Y/N)';
	if (!writer.board) return null;
	return { url: '유튜브 주소', title: '제목', artist: '가수', body: '본문', confirm: '저장(Y/N)' }[writer.step];
}

export function inputLimit(): number | null {
	if (sysop.asking) return 200;
	if (!writer.board) return null;
	if (writer.step === 'url') return 300;
	if (writer.step === 'body') return LIMITS.line;
	if (writer.step === 'title') return LIMITS.title;
	if (writer.step === 'artist') return LIMITS.artist;
	return 4;
}

async function save(): Promise<number | null> {
	const b = writer.board!;
	writer.saving = true;
	writer.note = '저장 중...';
	try {
		const res = await fetch(`/api/board/${b}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				title: writer.title,
				body: writer.lines.join('\n').replace(/\n+$/, ''),
				youtube: writer.youtube,
				artist: writer.artist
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
		return data.id;
	} catch {
		writer.note = '저장하지 못했습니다: 통신 오류';
		synth.blip(false);
		return null;
	} finally {
		writer.saving = false;
	}
}

/**
 * 글쓰기 중 입력. 처리했으면 true. 저장이 끝나면 onSaved(새 글 번호)를 부른다.
 */
export function writerInput(raw: string, onSaved: (board: BoardKey, id: number) => void): boolean {
	if (!writer.board || writer.saving) return !!writer.board;
	const v = raw.replace(/\s+$/, '');
	const t = v.trim();
	if (/^\/(q|취소)$/i.test(t)) {
		cancelWrite();
		return true;
	}
	writer.note = '';
	switch (writer.step) {
		case 'url': {
			const id = youtubeId(t);
			if (!id) {
				writer.note = '유튜브 주소를 알아볼 수 없습니다. 다시 붙여 넣어 주세요.';
				synth.blip(false);
				return true;
			}
			writer.youtube = id;
			writer.step = 'title';
			break;
		}
		case 'title':
			if (!t) {
				writer.note = '제목을 입력하세요.';
				return true;
			}
			writer.title = t;
			writer.step = writer.board === 'music' ? 'artist' : 'body';
			break;
		case 'artist':
			writer.artist = t;
			writer.step = 'body';
			break;
		case 'body':
			if (t === '.') {
				if (writer.board === 'article' && !writer.lines.some((l) => l.trim())) {
					writer.note = '본문이 비었습니다. 한 줄 이상 쓰세요.';
					return true;
				}
				writer.step = 'confirm';
			} else if (/^\/d$/i.test(t)) {
				writer.lines = writer.lines.slice(0, -1);
			} else writer.lines = [...writer.lines, v];
			break;
		case 'confirm':
			if (/^(y|ㅛ|네|예)$/i.test(t)) {
				const board = writer.board;
				void save().then((id) => {
					if (id) onSaved(board, id);
				});
			} else if (/^(n|ㅜ|아니오?)$/i.test(t)) {
				writer.step = 'body';
				writer.note = '이어서 쓰세요. 마치려면 . 만 입력.';
			} else writer.note = 'Y(저장) 또는 N(이어 쓰기)을 입력하세요.';
			break;
	}
	return true;
}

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
