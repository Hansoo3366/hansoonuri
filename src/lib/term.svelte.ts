/**
 * 게시판 숨은 유닉스풍 명령어(도움말에는 싣지 않는다):
 * neofetch(sysinfo) · grep <말>(/<말>) · whoami · ls · ping · sudo · matrix · llms · help.
 * 게시판 화면에서만 터미널 창(egg.kind = 'term')에 출력한다.
 * neofetch 의 신상은 공개해 둔 것만: 이름 · 하는 일 · 기술 · GitHub(전자우편 · 전화번호는 넣지 않는다).
 */
import { synth } from './audio/synth';
import { contact, posts, profile, site } from './content';
import { egg, endEgg, push } from './eggs.svelte';
import { gpuName, phoneBill, tele, uptime } from './telemetry.svelte';

/** 화면 효과: matrix 는 끝나는 시각(performance.now 기준, 0 이면 꺼짐) */
export const fx = $state({ matrix: 0 });

const PROMPT = 'guest@hansoonuri:~$';
const COMMANDS = ['neofetch', 'sysinfo', 'grep', 'whoami', 'ls', 'ping', 'sudo', 'matrix', 'llms', 'help', 'clear'];

/** Tab 자동완성 후보(숨은 명령 포함, 게시판 이동 명령 먼저) */
export const COMPLETIONS = [
	'go WORK',
	'go ARTICLE',
	'go MUSIC',
	'go PROFILE',
	'neofetch',
	'grep ',
	'whoami',
	'ls',
	'ping 01443',
	'matrix',
	'llms',
	'KEY',
	'GAME',
	'CHAT',
	'login'
];

let timers: ReturnType<typeof setTimeout>[] = [];

function startTerm(): void {
	if (egg.kind !== 'term') {
		egg.kind = 'term';
		egg.title = PROMPT;
		egg.lines = [];
	}
}

function out(text = '') {
	push('out', text);
}

/** "AX 엔지니어. 콘센트릭스…" → "AX 엔지니어" */
function firstSentence(s: string): string {
	return s.split(/[.。]\s/)[0].replace(/\.$/, '');
}

function line(key: string): string {
	return profile.lines.find(([k]) => k === key)?.[1] ?? '';
}

function stackOf(key: string, n: number): string {
	return line(key)
		.split(/\s*·\s*/)
		.map((t) => t.replace(/\(.*?\)/g, '').trim())
		.filter(Boolean)
		.slice(0, n)
		.join(' · ');
}

const LOGO = [
	"  .______________.  ",
	'  | .----------. |  ',
	'  | | HANSOO   | |  ',
	'  | | NURI _   | |  ',
	"  | '----------' |  ",
	"  '-----.  .-----'  ",
	'   _____|__|_____   ',
	'  [______________]  ',
	'   14400  V.32bis   '
];

/** neofetch 줄들(왼쪽 ASCII 모니터 + 오른쪽 정보). 콘솔 디버그 API 도 쓴다 */
export function neofetchLines(): string[] {
	const gh = contact.links.find((l) => /github\.com/.test(l.url));
	const info: [string, string][] = [
		['이름', `${profile.name} (${profile.nick})`],
		['하는 일', firstSentence(line('하는 일'))],
		['OS', `${site.name} 통신 v1.0 (SvelteKit · three.js)`],
		['모뎀', `14400bps V.32bis · ATDT ${site.dial}`],
		['AI', stackOf('AI', 4)],
		['개발', stackOf('개발', 5)],
		['GPU', gpuName()],
		['화면', `${screen.width}x${screen.height} @${Math.round(devicePixelRatio * 100) / 100}x`],
		['FPS', tele.fps ? String(tele.fps) : '재는 중'],
		['접속', `${uptime()} · 전화 요금 ₩${phoneBill()}`],
		...(gh ? [['GitHub', gh.url.replace(/^https?:\/\//, '')] as [string, string]] : [])
	];
	const right = [`${profile.id}@hansoonuri`, '-'.repeat(17), ...info.map(([k, v]) => `${k}: ${v}`)];
	const n = Math.max(LOGO.length, right.length);
	return Array.from({ length: n }, (_, i) => `${LOGO[i] ?? ' '.repeat(20)} ${right[i] ?? ''}`);
}

function neofetch(): void {
	neofetchLines().forEach((l) => out(l));
	push('pal', '');
}

function grep(word: string): void {
	const w = word.trim().toLowerCase();
	if (!w) {
		out('사용법: grep <찾을 말>   예) grep three.js · grep AI · /자동화');
		return;
	}
	const hits = posts.flatMap((p) => {
		const fields: [string, string][] = [
			['제목', p.title],
			['분류', p.category],
			['도구', p.tools.join(', ')],
			['요약', p.summary],
			['한 일', (p.did ?? []).join(' ')],
			['결과', p.result]
		];
		const f = fields.find(([, v]) => v.toLowerCase().includes(w));
		return f ? [{ p, field: f[0] }] : [];
	});
	if (!hits.length) {
		out(`"${word}" 와(과) 맞는 글이 없습니다.`);
		synth.blip(false);
		return;
	}
	for (const { p, field } of hits) out(`${String(p.no).padStart(3, ' ')}  ${p.title}  [${p.category}] · ${field}`);
	out(`-- ${hits.length}건. 번호를 입력하면 그 글로 날아갑니다.`);
	synth.blip(true);
}

function ls(): void {
	out(`drwxr-xr-x  hansoo  work/      ${posts.length} files`);
	out('drwxr-xr-x  hansoo  article/');
	out('drwxr-xr-x  hansoo  music/');
	out('-rw-r--r--  hansoo  about.txt');
	out('-rw-r--r--  hansoo  llms.txt');
	out('-rw-------  hansoo  .secret       (사이버 공간 하늘 어딘가)');
}

function ping(host: string): void {
	const h = host || site.dial;
	out(`PING ${h} (${site.name}): 56 data bytes`);
	const times: number[] = [];
	for (let i = 0; i < 4; i++) {
		timers.push(
			setTimeout(
				() => {
					if (egg.kind !== 'term') return;
					const t = 118 + Math.random() * 64;
					times.push(t);
					out(`64 bytes from ${h}: seq=${i} ttl=64 time=${t.toFixed(1)} ms`);
					synth.blip(true);
					if (i === 3) {
						const avg = times.reduce((a, b) => a + b, 0) / times.length;
						out(`--- ${h} ping 통계: 4 보냄, 4 받음, 0% 손실, 평균 ${avg.toFixed(1)} ms (14.4k 모뎀 기준 쾌적)`);
					}
				},
				420 * (i + 1)
			)
		);
	}
}

function help(): void {
	out('숨은 명령어(도움말에는 없음):');
	out('  neofetch   시스템 정보        grep <말>  작업 글 찾기(/<말> 도 됨)');
	out('  whoami     나는 누구          ls         디렉터리 보기');
	out('  ping       01443 지연 시간    matrix     잠깐 코드 비');
	out('  llms       /llms.txt 안내     clear      화면 지우기');
	out('  KEY        글쇠 소리 바꾸기(타자기 · 기계식 · 비프)');
	out('  GAME · CHAT 도 있습니다. ↑↓ 이전 명령 · Tab 자동완성');
}

/**
 * 숨은 터미널 명령. 처리했으면 true, 게시판 화면이 아니라 못 했으면 안내 문장, 명령이 아니면 false.
 * raw 는 대소문자를 살린 입력(grep 검색어용)
 */
export function termCommand(raw: string, board: boolean): boolean | string {
	const v = raw.trim();
	const m = /^(\S+)\s*(.*)$/.exec(v);
	if (!m) return false;
	let [, cmd, arg] = m;
	cmd = cmd.toLowerCase();
	if (cmd.startsWith('/') && cmd.length > 1) {
		arg = v.slice(1);
		cmd = 'grep';
	}
	if (!COMMANDS.includes(cmd)) return false;
	if (!board) return '게시판 화면(P)에서 입력해 보세요.';
	startTerm();
	push('me', `${PROMPT} ${v}`);
	switch (cmd) {
		case 'neofetch':
		case 'sysinfo':
			neofetch();
			break;
		case 'grep':
			grep(arg);
			break;
		case 'whoami':
			out('guest');
			out(`(이 통신망의 시삽은 ${profile.id} — ${profile.name}, ${firstSentence(line('하는 일'))})`);
			break;
		case 'ls':
			ls();
			break;
		case 'ping':
			ping(arg);
			break;
		case 'sudo':
			out(`[sudo] guest 의 암호: ********`);
			out('guest 은(는) sudoers 파일에 없습니다. 이 일은 시삽에게 보고됩니다. ^^;');
			synth.blip(false);
			break;
		case 'matrix':
			if (matchMedia('(prefers-reduced-motion: reduce)').matches) out('(움직임 줄이기 설정이라 코드 비는 쉽니다)');
			else {
				fx.matrix = performance.now() + 4200;
				out('접속 신호를 해독하는 중... 아무 키나 누르면 멈춥니다.');
			}
			break;
		case 'llms':
			out('AX 엔지니어의 사이트답게 /llms.txt 가 있습니다.');
			out('LLM(ChatGPT · Claude · Gemini 등)이 이 포트폴리오를 읽기 좋게 모든 글을 한 장의 텍스트로 정리한 파일입니다.');
			out(`AI 에게 "${location.origin}/llms.txt 읽고 요약해 줘" 라고 해 보세요.`);
			break;
		case 'help':
			help();
			break;
		case 'clear':
			egg.lines = [];
			break;
	}
	return true;
}

/** 터미널 창에서 친 입력. 터미널 명령이 아니면 창을 닫고 false(평소 명령으로 넘긴다) */
export function termInput(raw: string): boolean {
	if (termCommand(raw, true) === true) return true;
	stopTerm();
	endEgg();
	return false;
}

export function stopTerm(): void {
	timers.forEach(clearTimeout);
	timers = [];
	fx.matrix = 0;
}
