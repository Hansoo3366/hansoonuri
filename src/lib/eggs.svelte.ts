/**
 * 게시판 숨은 명령어 이스터에그: 숫자야구(GAME) · 누리봇 대화방(CHAT) · 짧은 대답(VER · TIME · DANCE).
 * 유닉스풍 명령(neofetch · grep …)은 term.svelte.ts 가 같은 창(kind 'term')에 출력한다.
 * 도움말에는 싣지 않는다. 비밀 패널 · 누리봇 말풍선이 힌트를 준다.
 */
import { synth } from './audio/synth';
import { stopTerm, termInput } from './term.svelte';

/** 사이버 공간 비밀 패널의 키(글 목록 · 주소에는 없다) */
export const SECRET_KEY = 'secret';

export interface EggLine {
	/** out: 터미널 출력(공백 그대로) · pal: 16색 견본 줄 */
	who: 'sys' | 'bot' | 'me' | 'out' | 'pal';
	text: string;
}

interface EggState {
	kind: 'baseball' | 'chat' | 'term' | null;
	title: string;
	lines: EggLine[];
	answer: string;
	tries: number;
	done: boolean;
}

export const egg: EggState = $state({
	kind: null,
	title: '',
	lines: [],
	answer: '',
	tries: 0,
	done: false
});

const MAX_TRIES = 10;
const KEEP = 60;

export function push(who: EggLine['who'], text: string) {
	egg.lines = [...egg.lines.slice(-(KEEP - 1)), { who, text }];
}

export function endEgg(): void {
	if (egg.kind === 'term') stopTerm();
	egg.kind = null;
	egg.lines = [];
}

// ------------------------------------------------------------ 숫자야구
function newAnswer(): string {
	const d = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
	for (let i = d.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[d[i], d[j]] = [d[j], d[i]];
	}
	return d.slice(0, 3).join('');
}

export function startBaseball(): void {
	egg.kind = 'baseball';
	egg.title = '숫자야구 (go GAME)';
	egg.lines = [];
	egg.answer = newAnswer();
	egg.tries = 0;
	egg.done = false;
	push('sys', '1~9 가운데 서로 다른 숫자 3개를 맞혀 보세요.');
	push('sys', `자리와 숫자가 맞으면 S, 숫자만 맞으면 B. 기회는 ${MAX_TRIES}번. (P: 나가기)`);
}

function baseball(v: string) {
	if (egg.done) {
		if (v === 'game' || v === 'y' || v === '야구') startBaseball();
		else push('sys', '다시 하려면 GAME, 나가려면 P.');
		return;
	}
	if (!/^[1-9]{3}$/.test(v) || new Set(v).size !== 3) {
		synth.blip(false);
		push('sys', '서로 다른 숫자 3개(1~9)를 입력하세요. 예: 384');
		return;
	}
	egg.tries++;
	let s = 0;
	let b = 0;
	[...v].forEach((ch, i) => {
		if (egg.answer[i] === ch) s++;
		else if (egg.answer.includes(ch)) b++;
	});
	const res = s === 0 && b === 0 ? 'OUT' : `${s}S ${b}B`;
	push('me', `${egg.tries}회  ${v}  →  ${res}`);
	if (s === 3) {
		egg.done = true;
		synth.chime();
		push('sys', `홈런! ${egg.tries}번 만에 맞혔습니다. 다시 하려면 GAME, 나가려면 P.`);
	} else if (egg.tries >= MAX_TRIES) {
		egg.done = true;
		synth.blip(false);
		push('sys', `아쉽네요. 정답은 ${egg.answer}. 다시 하려면 GAME, 나가려면 P.`);
	} else synth.blip(true);
}

// ------------------------------------------------------------ 누리봇 대화방
const REPLIES: [RegExp, string][] = [
	[/안녕|하이|ㅎㅇ|hi|hello|반가/, '안녕하세요! 반가워요 :)'],
	[/누구|이름|정체/, '저는 이 통신망을 지키는 누리봇입니다. 삐빅.'],
	[/포트폴리오|작업|프로젝트|글/, '게시판에서 번호를 치면 작업 글로 날아갈 수 있어요.'],
	[/연락|메일|편지|이메일/, '게시판에서 M 을 치면 편지 보내기 화면이 나와요.'],
	[/게임|심심|놀/, 'GAME 을 쳐 보세요. 숫자야구가 기다리고 있어요.'],
	[/비밀|이스터|숨은|힌트/, '사이버 공간 도움말 패널 위 하늘을 올려다보세요... 쉿!'],
	[/춤|댄스|dance|음악/, '책상 위 키보드를 눌러 보세요. 친구들이 춤을 춰요!'],
	[/고양이|냥/, '네온 고양이는 쓰다듬으면 하트를 뿜어요.'],
	[/고마|감사|땡큐|thx|thank/, '천만에요! (꾸벅)'],
	[/ㅋㅋ|ㅎㅎ|lol|웃/, '^^ 즐거우시다니 다행이에요.'],
	[/잘\s?자|바이|bye|잘\s?가|ㅂㅂ/, '안녕히 가세요~ P 를 누르면 나갈 수 있어요.'],
	[/전화비|요금|모뎀/, '분당 요금 나가는 중이에요. 용건만 간단히! ^^;'],
	[/사랑|좋아/, '저도요! ♥']
];
const FALLBACK = [
	'음... 그렇군요.',
	'삐빅. 잘 모르겠어요. 다른 말을 해 볼래요?',
	'오, 흥미로운데요?',
	'그 얘기 좀 더 해 주세요.',
	'(누리봇이 고개를 갸웃합니다)'
];
let fallbackAt = 0;
let replyTimer: ReturnType<typeof setTimeout> | null = null;

export function startChat(): void {
	egg.kind = 'chat';
	egg.title = '대화방 #한수누리 (go CHAT)';
	egg.lines = [];
	push('sys', '*** 대화방에 입장하셨습니다. 참가자: 누리봇, 손님 ***');
	push('bot', '어서 오세요! 아무 말이나 해 보세요. (P: 나가기)');
}

function chat(raw: string) {
	push('me', raw);
	const v = raw.toLowerCase();
	const hit = REPLIES.find(([re]) => re.test(v));
	const text = hit ? hit[1] : FALLBACK[fallbackAt++ % FALLBACK.length];
	if (replyTimer) clearTimeout(replyTimer);
	replyTimer = setTimeout(() => {
		replyTimer = null;
		if (egg.kind !== 'chat') return;
		push('bot', text);
		synth.blip(true);
	}, 520);
}

/** 이스터에그 중일 때 명령줄 입력. 처리했으면 true */
export function eggInput(raw: string): boolean {
	if (!egg.kind) return false;
	const v = raw.trim();
	if (!v) return true;
	if (/^(p|x|q|\/q|exit|나가기)$/i.test(v)) {
		endEgg();
		return true;
	}
	if (egg.kind === 'term') return termInput(v);
	if (egg.kind === 'baseball') baseball(v.toLowerCase());
	else chat(v);
	return true;
}

/** 숨은 명령어. 처리했으면 짧은 대답 문자열(없으면 null), 게임 · 대화방은 ''. board: 게시판 화면인지 */
export function secretCommand(v: string, board: boolean): string | null {
	switch (v) {
		case 'game':
		case '야구':
		case '게임':
			if (!board) return '게시판 화면(P)에서 입력해 보세요.';
			startBaseball();
			return '';
		case 'chat':
		case '대화':
		case '대화방':
			if (!board) return '게시판 화면(P)에서 입력해 보세요.';
			startChat();
			return '';
		case 'ver':
			return '한수누리 통신 v1.0 · 14400bps · 숨은 재미가 몇 개 있습니다.';
		case 'time': {
			const hm = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }).format(
				Date.now()
			);
			return `지금 ${hm}. 전화 요금이 올라가고 있습니다...`;
		}
		case 'dance':
		case '춤':
			return '책상으로 나가서(P) 키보드를 눌러 보세요.';
		default:
			return null;
	}
}
