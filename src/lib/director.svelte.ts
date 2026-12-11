/**
 * 연출 감독: 주소(라우트) → 상태(room/screen/cyber) 전환, 명령 체계, 3D 엔진 제어.
 *
 * - 주소가 바뀌면 sync(path) 가 불리고, 현재 보이는 상태에서 목표 상태까지 연출을 순서대로 실행한다.
 * - 더 깊이 들어갈 때는 history 에 push(fromParent 표시), 같은 층 이동(N, 패널 클릭)은 replace.
 *   그래서 사이트 안에서 쌓인 브라우저 뒤로 가기는 P 와 같게 동작한다.
 */
import { goto } from '$app/navigation';
import { page } from '$app/state';
import { app, type Mode } from './app.svelte';
import { detectCaps, isPortrait, TEXT_MODE_KEY } from './caps';
import { docByKey, docByPath, nextPost, pageCount, pageOfPost, postDocs, prevPost, site } from './content';
import { KEY_MODES, synth, type KeyMode } from './audio/synth';
import type { Engine } from './three/engine';
import type { PropKey } from './three/roomEggs';
import { egg, eggInput, endEgg, SECRET_KEY, secretCommand } from './eggs.svelte';
import { neofetchLines, termCommand } from './term.svelte';
import { gpuName, phoneBill, tele, uptime } from './telemetry.svelte';
import { aboutHref, bbsHref, boardHref, boardPostHref, docHref, homeHref } from './paths';
import type { BbsPost, BbsRow, BoardKey } from './boards';
import {
	askPassword,
	cancelWrite,
	deletePost,
	logoutSysop,
	passwordInput,
	saveWrite,
	startWrite,
	sysop,
	writer,
	writerInput
} from './bbs.svelte';

interface Target {
	mode: Mode;
	key: string | null;
}

let engine: Engine | null = null;
let enginePromise: Promise<Engine> | null = null;
let roomPromise: Promise<void> | null = null;
let canvasEl: HTMLCanvasElement | null = null;
let shown: Target | null = null;
let wantPath = '/';
let pumping = false;
let instantNext = false;
let hiddenWasRunning = false;
let fine = true;
let cmdFocus: (() => void) | null = null;
/** 비밀 패널에 들어가기 전에 보던 패널 */
let secretFrom: string | null = null;
let stopParty: (() => void) | null = null;

const ZOOM_MS = 1400;
const UNZOOM_MS = 1300;
const WARP_MS = 1800;
const FLY_MS = 1450;
const UNZOOM_FROM_CYBER_MS = 900;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function targetOf(path: string, gl = app.gl): Target {
	const p = path.replace(/\/+$/, '') || '/';
	if (p === '/') return { mode: gl ? 'room' : 'screen', key: null };
	if (p === '/bbs' || p === '/about') return { mode: 'screen', key: null };
	const d = docByPath(p);
	return d ? { mode: 'cyber', key: d.key } : { mode: 'screen', key: null };
}

export function say(t = ''): void {
	app.msg = t;
}

export function registerCmdFocus(fn: (() => void) | null): void {
	cmdFocus = fn;
}

export function focusCmd(): void {
	if (fine) setTimeout(() => cmdFocus?.(), 30);
}

function log(line: string) {
	app.log = [...app.log.slice(-9), line];
}

// ------------------------------------------------------------ 엔진
async function getEngine(): Promise<Engine> {
	if (engine) return engine;
	enginePromise ??= import('./three/engine').then((mod) => {
		const e = new mod.Engine({
			canvas: canvasEl!,
			lite: app.lite,
			hooks: {
				onMonitorClick: () => {
					synth.unlock();
					connect();
				},
				onPanelClick: (key) => (key === SECRET_KEY ? void openSecret() : openKey(key)),
				onPropClick: pokeProp,
				onCharClick: pokeChar,
				onHover: (k, key) => {
					app.hover = k === 'monitor' || k === 'panel' ? k : null;
					app.hoverKey = k === 'panel' ? (key ?? null) : null;
				},
				onSlow: handleSlow,
				onProgress: (ratio, label) => {
					// 바이트 진행(최대 85%)을 되돌리지 않고, 다 받으면 100%
					app.progress = Math.max(app.progress, ratio < 1 ? ratio * 0.85 : 1);
					if (!app.loading) return;
					const line = `RECV ${label.padEnd(22, ' ').slice(0, 22)} ${Math.round(ratio * 100)}%`;
					// 같은 이름이 이어지면(텍스처 여러 장) 한 줄을 고쳐 쓴다
					if (app.log.at(-1)?.startsWith(line.slice(0, 27))) app.log = [...app.log.slice(0, -1), line];
					else log(line);
				},
				onBytes: (loaded, total, label) => {
					app.progress = Math.max(app.progress, (loaded / total) * 0.85);
					// 전화를 건(ATDT) 다음부터 수신 카운터를 보여 준다
					if (!app.loading || !app.log.some((l) => l.startsWith('ATDT'))) return;
					const kb = (n: number) => String(Math.round(n / 1024)).padStart(5, ' ');
					const line = `RX ${label.padEnd(10, ' ')} ${kb(loaded)}/${kb(total)} KB`;
					// 같은 줄을 고쳐 쓴다(모뎀 수신 카운터처럼)
					if (app.log.at(-1)?.startsWith('RX ')) app.log = [...app.log.slice(0, -1), line];
					else log(line);
				}
			}
		});
		engine = e;
		if (import.meta.env.DEV) (window as unknown as { __engine: Engine }).__engine = e;
		return e;
	});
	return enginePromise;
}

function ensureRoom(): Promise<void> {
	roomPromise ??= (async () => {
		const e = await getEngine();
		await e.loadRoom();
		app.roomReady = true;
		updateRect();
	})();
	return roomPromise;
}

async function ensureCyber(): Promise<void> {
	const e = await getEngine();
	await e.loadCyber();
	app.cyberReady = true;
}

function updateRect() {
	if (!engine || !app.roomReady) return;
	const r = engine.screenRect();
	app.rect = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) };
}

function handleSlow() {
	if (!engine) return;
	if (!app.lite) {
		app.lite = true;
		engine.setLite(true);
		updateRect();
		say('화면이 느려 가벼운 모드로 바꿨습니다.');
	} else {
		app.slow = true;
	}
}

// ------------------------------------------------------------ 이스터에그
function pokeProp(key: PropKey) {
	const eggs = engine?.room.eggs;
	if (!eggs || app.mode !== 'room' || app.busy) return;
	synth.unlock();
	const wasPartying = eggs.partying;
	if (!eggs.poke(key)) return;
	if (key === 'lamp') synth.click();
	else if (key === 'turbo') synth.fan(eggs.turboOn);
	else if (key === 'modem') synth.modem(site.dial);
	else if (key === 'mug') synth.slurp();
	else if (key === 'floppy') synth.disk();
	else if (key === 'cassette') {
		synth.tape();
		// 철컥 → 음악감상실로
		setTimeout(() => {
			if (app.mode === 'room' && !app.busy) goBoard('music');
		}, 550);
	}
	else if (key === 'keyboard') {
		stopParty?.();
		stopParty = wasPartying ? null : synth.party();
	}
}

/** 책상에서 Esc: 춤판이 있으면 멈춘다. 멈췄으면 true */
export function stopDance(): boolean {
	const eggs = engine?.room.eggs;
	if (app.mode !== 'room' || !eggs?.partying) return false;
	stopParty?.();
	stopParty = null;
	eggs.stopParty();
	return true;
}

function endParty() {
	stopParty?.();
	stopParty = null;
	engine?.room.eggs?.settle();
}

function pokeChar(key: string) {
	const c = engine?.cyber;
	if (!c || app.mode !== 'cyber' || app.busy) return;
	synth.unlock();
	const who = c.poke(key);
	if (who === 'qblock') void openSecret();
	else if (who === 'guide') synth.beep('bot');
	else if (who === 'cat') synth.meow();
	else if (who === 'floppy') synth.beep('disk');
}

/** 사이버 공간 비밀 패널로 날아간다(주소는 그대로) */
async function openSecret() {
	const e = engine;
	if (!e || app.mode !== 'cyber' || app.busy || app.secret) return;
	secretFrom = app.cur;
	app.secret = true;
	e.clearHover();
	synth.chime();
	app.busy = true;
	try {
		await e.flyTo(SECRET_KEY, FLY_MS + 400);
	} finally {
		app.busy = false;
	}
	say('비밀 통로를 찾았습니다! P 를 누르면 돌아갑니다.');
}

async function leaveSecret() {
	const e = engine;
	app.secret = false;
	say('');
	const key = secretFrom ?? app.cur;
	secretFrom = null;
	if (!e || !key) return;
	app.busy = true;
	try {
		await e.flyTo(key, FLY_MS);
	} finally {
		app.busy = false;
	}
}

/** 3D 를 끄고 게시판 · 일반 HTML 로만 본다(저사양 폴백) */
export function textMode(persist = true): void {
	if (persist) {
		try {
			sessionStorage.setItem(TEXT_MODE_KEY, '1');
		} catch {
			/* 무시 */
		}
	}
	document.documentElement.classList.add('nogl');
	app.slow = false;
	app.msg = '';
	app.gl = false;
	engine?.stop();
	synth.ambience(false);
	app.busy = false;
	const t = targetOf(page.url.pathname, false);
	shown = t;
	app.mode = t.mode;
	app.cur = t.key;
	focusCmd();
}

// ------------------------------------------------------------ 부팅
let postSkip = false;
let scanTimer: ReturnType<typeof setTimeout> | null = null;

/** 줌이 끝난 직후 14.4k 단말처럼 게시판이 위에서 아래로 그려진다(움직임 줄이기면 생략) */
function scanDraw(): void {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	app.scan = true;
	if (scanTimer) clearTimeout(scanTimer);
	scanTimer = setTimeout(() => (app.scan = false), 320);
}

/** Award BIOS 풍 POST: 메모리를 세다가 책상이 다 오거나 키를 누르면 바로 끝낸다 */
async function biosPost(done: Promise<unknown>): Promise<void> {
	let fin = false;
	done.then(
		() => (fin = true),
		() => (fin = true)
	);
	log('Award Modular BIOS v4.51PG, An Energy Star Ally');
	log('Main Processor : 486DX2-66MHz');
	const MEM = 16384;
	const set = (k: number) => {
		const line = `Memory Testing : ${String(k).padStart(5, ' ')}K${k >= MEM ? ' OK' : ''}`;
		const i = app.log.findIndex((l) => l.startsWith('Memory Testing'));
		if (i < 0) log(line);
		else app.log = app.log.map((l, j) => (j === i ? line : l));
	};
	for (let k = 0; k < MEM && !fin && !postSkip; k += 1024) {
		set(k);
		await wait(30);
	}
	set(MEM);
	postSkip = false;
}

export async function boot(canvas: HTMLCanvasElement, path: string): Promise<void> {
	canvasEl = canvas;
	fine = matchMedia('(pointer: fine)').matches;
	const caps = detectCaps();
	app.gl = caps.gl;
	app.canGl = caps.webgl && !caps.reduce;
	app.lite = caps.lite;
	app.portrait = isPortrait();
	app.muted = synth.muted;
	wantPath = path;

	window.addEventListener('resize', onResize);
	document.addEventListener('visibilitychange', onVisibility);

	if (!app.gl) {
		document.documentElement.classList.add('nogl');
		const t = targetOf(path, false);
		shown = t;
		app.mode = t.mode;
		app.cur = t.key;
		if (t.key) app.page = pageOfPost(t.key);
		app.booted = true;
		focusCmd();
		return;
	}

	const t = targetOf(path);
	app.booted = true;
	app.busy = true;
	try {
		if (t.mode === 'room') {
			app.mode = 'room';
			app.loading = true;
			app.log = [];
			// 받기를 먼저 시작하고, 그동안 BIOS 메모리 검사를 보여 준다(기다리게 하려고 늦추지 않는다)
			const roomP = ensureRoom();
			await biosPost(roomP);
			log('MODEM INIT... OK');
			log('ATZ');
			log('OK');
			log(`ATDT ${site.dial}...`);
			const e = await getEngine();
			await roomP;
			log('CARRIER DETECT...');
			e.setActive('room');
			e.snapRoom();
			e.renderOnce();
			log(site.connect);
			await wait(260);
			app.loading = false;
			e.room.powerOn();
			e.start();
		} else if (t.mode === 'screen') {
			app.mode = 'screen';
			// 모니터 테두리(책상 정면 줌 프레임)가 준비될 때까지 접속 화면으로 덮는다. 세로 화면은 테두리가 없으니 바로 보여 준다
			const cover = !app.portrait;
			if (cover) {
				app.loading = true;
				app.log = [];
				log('MODEM INIT... OK');
				log(`ATDT ${site.dial}...`);
			} else focusCmd();
			try {
				await ensureRoom();
				if (engine && app.mode === 'screen' && app.gl) {
					engine.setActive('room');
					engine.room.powerOn(true);
					engine.snapZoom();
					engine.renderOnce();
				}
				if (cover) {
					log('CARRIER DETECT...');
					log(site.connect);
					await wait(220);
				}
			} catch (err) {
				// 책상을 못 불러와도 게시판은 테두리 없이 그대로 쓸 수 있다
				console.error(err);
			}
			app.loading = false;
			if (cover) focusCmd();
			void ensureCyber();
		} else {
			app.mode = 'cyber';
			app.cur = t.key;
			app.page = pageOfPost(t.key!);
			app.loading = true;
			app.log = [];
			log('MODEM INIT... OK');
			log(`ATDT ${site.dial}...`);
			await ensureCyber();
			log('CARRIER DETECT...');
			log(site.connect);
			const e = engine!;
			e.setActive('cyber');
			app.loading = false;
			e.start();
			await e.warpTo(t.key!, WARP_MS);
			// 뒤로 나올 때 모니터가 바로 보이도록 책상을 미리 불러 두고 화면을 켜 둔다
			void ensureRoom().then(() => engine?.room.powerOn(true));
		}
		shown = t;
	} catch (err) {
		console.error(err);
		say('3D 장면을 불러오지 못해 텍스트 화면으로 전환합니다.');
		app.loading = false;
		textMode(false);
	} finally {
		app.busy = false;
	}
	void pump();
}

export function sync(path: string): void {
	wantPath = path;
	if (!app.booted) return;
	if (app.busy) engine?.skip();
	void pump();
}

async function pump(): Promise<void> {
	if (pumping || !app.booted || !shown) return;
	pumping = true;
	try {
		for (let guard = 0; guard < 8; guard++) {
			const t = targetOf(wantPath);
			if (shown && t.mode === shown.mode && t.key === shown.key) break;
			await transition(shown, t);
			shown = t;
		}
	} finally {
		pumping = false;
	}
}

async function transition(from: Target, to: Target): Promise<void> {
	say('');
	app.reader = false;
	app.secret = false;
	secretFrom = null;
	if (to.mode !== 'screen') endEgg();
	if (from.mode === 'room') endParty();
	if (!app.gl) {
		app.mode = to.mode;
		app.cur = to.key;
		if (to.key) app.page = pageOfPost(to.key);
		focusCmd();
		return;
	}
	app.busy = true;
	try {
		const e = await getEngine();
		if (to.mode === 'room') await toRoom(e, from.mode);
		else if (to.mode === 'screen') {
			if (from.mode === 'room') await roomToScreen(e);
			else await cyberToScreen(e);
		} else if (from.mode === 'cyber') await fly(e, to.key!);
		else await warpIn(e, to.key!);
	} finally {
		app.busy = false;
	}
}

async function roomToScreen(e: Engine) {
	const instant = instantNext;
	instantNext = false;
	if (!app.roomReady || instant) {
		app.mode = 'screen';
		if (app.roomReady) {
			e.setActive('room');
			e.snapZoom();
			e.renderOnce();
		}
		e.stop();
		focusCmd();
		void ensureCyber();
		return;
	}
	synth.modem(site.dial);
	e.room.ledMode = 'dialing';
	e.clearHover();
	e.start();
	// 줌 후반부터 게시판(HTML)을 모니터 크기에 맞춰 따라붙이며 서서히 드러낸다
	updateRect();
	const R = app.rect;
	await e.zoomIn(
		ZOOM_MS,
		() => {
			app.mode = 'screen';
		},
		(k) => {
			e.room.setScreenBlank((k - 0.55) / 0.12);
			if (k < 0.55 || k >= 1 || !R.w) return;
			const c = e.liveScreenRect();
			app.zoomT = {
				x: c.x + c.w / 2 - (R.x + R.w / 2),
				y: c.y + c.h / 2 - (R.y + R.h / 2),
				s: c.w / R.w
			};
		},
		0.6
	);
	app.zoomT = null;
	scanDraw();
	synth.crtOn();
	e.room.ledMode = 'online';
	e.renderOnce();
	e.stop(); // 게시판에 머무는 동안 3D 루프 완전 정지
	focusCmd();
	void ensureCyber(); // 사이버 공간 모듈 지연 로드(백그라운드)
}

async function toRoom(e: Engine, from: Mode) {
	synth.ambience(false);
	app.cur = null;
	app.mode = 'room';
	app.hover = null;
	if (!app.roomReady) {
		app.loading = true;
		app.log = [];
		log(`ATDT ${site.dial}...`);
		await ensureRoom();
		app.loading = false;
	}
	e.setActive('room');
	e.room.ledMode = 'idle';
	if (from !== 'room') e.snapZoom();
	e.start();
	// 게시판(HTML)이 사라지는 동안 모니터 글자가 서서히 돌아온다
	await e.zoomOut(UNZOOM_MS, (k) => e.room.setScreenBlank(1 - k / 0.3));
}

async function warpIn(e: Engine, key: string) {
	app.cur = key;
	app.page = pageOfPost(key);
	if (!app.cyberReady) {
		say('접속 중...');
		await ensureCyber();
		say('');
	}
	app.mode = 'cyber';
	focusCmd();
	e.setActive('cyber');
	synth.warp(WARP_MS / 1000);
	synth.ambience(true);
	e.start();
	await e.warpTo(key, WARP_MS);
}

async function fly(e: Engine, key: string) {
	app.cur = key;
	app.page = pageOfPost(key);
	if (!e.isRunning) e.start();
	await e.flyTo(key, FLY_MS);
}

async function cyberToScreen(e: Engine) {
	synth.ambience(false);
	app.cur = null;
	if (!app.roomReady) {
		app.mode = 'screen';
		focusCmd();
		await wait(520);
		if (app.mode !== 'screen') return;
		e.stop();
		void ensureRoom().then(() => {
			if (!engine || app.mode !== 'screen') return;
			engine.setActive('room');
			engine.snapZoom();
			engine.renderOnce();
		});
		return;
	}
	// 줌인을 거꾸로: 화면 바로 앞에서 카메라가 물러나고, 게시판(HTML)은 모니터 크기에 붙어 함께 줄어든다
	e.setActive('room');
	e.room.setScreenBlank(1);
	updateRect();
	const R = app.rect;
	const follow = () => {
		if (!R.w) return;
		const c = e.liveScreenRect();
		app.zoomT = { x: c.x + c.w / 2 - (R.x + R.w / 2), y: c.y + c.h / 2 - (R.y + R.h / 2), s: c.w / R.w };
	};
	if (!e.isRunning) e.start();
	const done = e.unzoomFromScreen(UNZOOM_FROM_CYBER_MS, follow);
	follow(); // 첫 프레임부터 게시판이 화면 앞 크기로 시작하게
	app.mode = 'screen';
	focusCmd();
	await done;
	app.zoomT = null;
	if (app.mode !== 'screen') return;
	e.renderOnce();
	e.stop();
}

// ------------------------------------------------------------ 이벤트
function onResize() {
	app.portrait = isPortrait();
	if (!engine) return;
	engine.resize();
	updateRect();
}

function onVisibility() {
	if (!engine) return;
	if (document.hidden) {
		hiddenWasRunning = engine.isRunning;
		engine.stop();
	} else if (hiddenWasRunning && app.gl && app.mode !== 'screen') {
		engine.start();
	}
}

export function setReader(on: boolean): void {
	app.reader = on;
	engine?.setDock(!on);
	if (!engine || !app.gl || app.mode !== 'cyber') return;
	// 리더가 화면을 덮는 동안에는 3D 를 멈춘다
	if (on) engine.stop();
	else engine.start();
}

/** 전환 중 아무 키나 누르면 건너뛴다 */
export function skipTransition(): boolean {
	if (app.loading) postSkip = true;
	if (app.scan) {
		app.scan = false;
		return true;
	}
	if (!app.busy || !engine?.tweening) return false;
	engine.skip();
	return true;
}

export function shutdown(): void {
	window.removeEventListener('resize', onResize);
	document.removeEventListener('visibilitychange', onVisibility);
	engine?.dispose();
	engine = null;
	enginePromise = null;
	roomPromise = null;
}

// ------------------------------------------------------------ 명령 체계
type Href = ReturnType<typeof homeHref>;

function navDeeper(href: Href) {
	void goto(href, { state: { fromParent: true }, reset: false });
}

function navLateral(href: Href) {
	void goto(href, { replace: true, state: { ...page.state }, reset: false });
}

function navUp(parent: Href) {
	if (page.state.fromParent) history.back();
	else void goto(parent, { replace: true, reset: false });
}

/** 모니터 클릭 / Enter */
export function connect(): void {
	if (app.mode !== 'room' || app.busy || app.loading) return;
	synth.unlock();
	navDeeper(bbsHref());
}

/** 3D 건너뛰고 글 목록으로 */
export function skipToBoard(): void {
	if (app.mode !== 'room') return;
	instantNext = true;
	navDeeper(bbsHref());
}

export function openKey(key: string): void {
	const k = key.trim().toLowerCase();
	const d = docByKey(k);
	if (!d) {
		say('없는 번호나 명령입니다. H를 입력해 보세요.');
		return;
	}
	if (app.mode === 'room' || app.busy) return;
	say('');
	// 자기소개는 3D 로 날아가지 않고 게시판 화면의 탭으로 연다
	if (d.kind === 'about') {
		if (app.mode === 'cyber') navLateral(aboutHref());
		else goBoard('about');
		return;
	}
	if (app.mode === 'cyber') {
		if (app.cur === d.key) {
			if (app.secret) void leaveSecret();
			return;
		}
		navLateral(docHref(d));
	} else navDeeper(docHref(d));
}

/** 지금 보고 있는 DB 게시판(글방 · 음악감상실)과 글 번호 */
function boardAt(): { board: BoardKey; id: number | null } | null {
	const r = page.route.id ?? '';
	if (!r.startsWith('/board/')) return null;
	const board = page.params.board as BoardKey;
	return { board, id: page.params.id ? Number(page.params.id) : null };
}

const BOARD_WORDS: Record<string, 'work' | 'about' | BoardKey> = {
	work: 'work',
	작업실: 'work',
	blog: 'article',
	write: 'article',
	article: 'article',
	글방: 'article',
	music: 'music',
	음악: 'music',
	노래: 'music',
	음악감상실: 'music',
	about: 'about',
	profile: 'about',
	자기소개: 'about'
};

/** 게시판 메뉴(작업실 · 글방 · 음악감상실) 사이 이동 */
export function goBoard(to: 'work' | 'about' | BoardKey) {
	const href = to === 'work' ? bbsHref() : to === 'about' ? aboutHref() : boardHref(to);
	if (page.url.pathname === href) return;
	if (boardAt()) navLateral(href);
	else navDeeper(href);
}

/** 게시판 화면 전용 명령. 처리했으면 true */
function boardCommand(v: string): boolean {
	const word = BOARD_WORDS[v.replace(/^go\s+/, '')];
	if (word) {
		goBoard(word);
		return true;
	}
	if (v === 'login' || v === '로그인' || (v === 'l' && boardAt())) {
		if (page.data.admin) say('이미 시삽으로 로그인했습니다.');
		else {
			askPassword();
			say('비밀번호를 입력하세요. (빈칸으로 Enter: 취소)');
		}
		return true;
	}
	if (v === 'logout' || v === '로그아웃' || (v === 'o' && boardAt() && page.data.admin)) {
		void logoutSysop().then(say);
		return true;
	}
	const at = boardAt();
	if (!at) return false;
	const admin = !!page.data.admin;
	if (v === 'w') {
		if (!admin) say('시삽만 글을 쓸 수 있습니다.');
		else {
			startWrite(at.board);
			say('');
		}
		return true;
	}
	if (at.id === null && /^\d+$/.test(v)) {
		const rows = (page.data.bbs as { rows?: BbsRow[] } | undefined)?.rows ?? [];
		const n = Number(v);
		if (rows.some((r) => r.id === n)) navDeeper(boardPostHref(at.board, n));
		else say('없는 글 번호입니다.');
		return true;
	}
	if (at.id !== null) {
		const read = page.data.read as { older: number | null; newer: number | null } | undefined;
		if (v === 'n') {
			if (read?.older) navLateral(boardPostHref(at.board, read.older));
			else say('마지막 글입니다.');
			return true;
		}
		if (v === 'e' || v === 'edit' || v === '고치기') {
			const post = (page.data.read as { post?: BbsPost } | undefined)?.post;
			if (!admin) say('시삽만 고칠 수 있습니다.');
			else if (post) {
				startWrite(at.board, post);
				say('');
			}
			return true;
		}
		if (v === 'd' || v === 'del') {
			if (!admin) say('시삽만 지울 수 있습니다.');
			else {
				sysop.confirmDelete = { board: at.board, id: at.id };
				say(`${at.id}번 글을 지울까요? (Y/N)`);
			}
			return true;
		}
	}
	return false;
}

async function confirmDelete(input: string) {
	const c = sysop.confirmDelete!;
	sysop.confirmDelete = null;
	if (!/^(y|ㅛ|네|예)$/i.test(input.trim())) {
		say('지우지 않았습니다.');
		return;
	}
	if (await deletePost(c.board, c.id)) {
		say(`${c.id}번 글을 지웠습니다.`);
		navLateral(boardHref(c.board));
	} else say('지우지 못했습니다.');
}

export function back(): void {
	if (app.busy) return;
	if (egg.kind) {
		endEgg();
		return;
	}
	if (writer.board) {
		// 쓴 내용이 있으면 한 번 더 눌러야 버린다
		const dirty = !!(writer.title.trim() || writer.body.trim() || writer.youtube.trim());
		if (dirty && !escArmed) {
			escArmed = true;
			writer.note = '쓴 내용을 버리려면 Esc 를 한 번 더 누르세요.';
			setTimeout(() => (escArmed = false), 2500);
			return;
		}
		escArmed = false;
		cancelWrite();
		say('글쓰기를 취소했습니다.');
		return;
	}
	if (sysop.asking || sysop.confirmDelete) {
		sysop.asking = false;
		sysop.confirmDelete = null;
		say('');
		return;
	}
	if (app.mode === 'screen' && page.url.pathname === aboutHref()) {
		void goto(bbsHref(), { replace: true, reset: false });
		return;
	}
	const at = app.mode === 'screen' ? boardAt() : null;
	if (at) {
		// 게시판 안에서는 글쓰기 · 지우기 · 게시판 바꾸기로 기록이 섞이므로 브라우저 뒤로 가기 대신 위 단계로 바로 간다
		void goto(at.id === null ? bbsHref() : boardHref(at.board), { replace: true, reset: false });
		return;
	}
	if (app.mode === 'cyber' && app.secret) void leaveSecret();
	else if (app.mode === 'cyber') navUp(bbsHref());
	else if (app.mode === 'screen') {
		if (!app.gl) {
			say('여기가 초기화면입니다.');
			return;
		}
		navUp(homeHref());
	}
}

export function next(): void {
	const d = app.cur ? docByKey(app.cur) : undefined;
	if (app.mode !== 'cyber' || !d || d.kind !== 'post') {
		say('다음 글이 없습니다.');
		return;
	}
	const n = nextPost(d.key);
	if (n) navLateral(docHref(n));
}

/** 사이버 공간에서 이전 글로 (화면 버튼 전용, 명령어는 그대로) */
export function prev(): void {
	const d = app.cur ? docByKey(app.cur) : undefined;
	if (app.mode !== 'cyber' || !d || d.kind !== 'post') return;
	const n = prevPost(d.key);
	if (n) navLateral(docHref(n));
}

/** 사이버 공간에서 휠 · ←/→: 이전 · 다음 패널로. 처음(전경)이면 앞으로 가면 첫 글로. 움직였으면 true */
export function cyberStep(dir: 1 | -1): boolean {
	if (app.mode !== 'cyber' || app.busy || app.secret) return false;
	const d = app.cur ? docByKey(app.cur) : undefined;
	if (d?.kind === 'post') {
		if (dir > 0) next();
		else prev();
		return true;
	}
	if (dir > 0 && postDocs[0]) {
		openKey(postDocs[0].key);
		return true;
	}
	return false;
}

export function pageMove(delta: number): void {
	if (app.mode !== 'screen') {
		say('게시판 화면에서만 쪽을 넘길 수 있습니다.');
		return;
	}
	const p = app.page + delta;
	if (p < 0 || p >= pageCount) {
		say(delta > 0 ? '마지막 쪽입니다.' : '첫 쪽입니다.');
		return;
	}
	app.page = p;
	say(`${p + 1}/${pageCount}쪽`);
}

let escArmed = false;

/** 편집기 저장 → 새 글로 이동 */
export async function submitWrite(): Promise<void> {
	const r = await saveWrite();
	if (r) navLateral(boardPostHref(r.board, r.id));
}

/** KEY [타자기|기계식|비프]: 글쇠 소리 바꾸기(어디서나). 인자가 없으면 다음 모드로. 명령이 아니면 null */
function keyCommand(v: string): string | null {
	const m = /^key(?:\s+(\S+))?$/.exec(v);
	if (!m) return null;
	const order: KeyMode[] = ['type', 'mech', 'beep'];
	const alias: Record<string, KeyMode> = {
		타자기: 'type',
		type: 'type',
		'1': 'type',
		기계식: 'mech',
		mech: 'mech',
		'2': 'mech',
		비프: 'beep',
		beep: 'beep',
		'3': 'beep'
	};
	const want = m[1] ? alias[m[1]] : order[(order.indexOf(synth.keyMode) + 1) % order.length];
	if (!want) return `KEY 다음에 ${order.map((k) => KEY_MODES[k]).join(' · ')} 중 하나를 쓰세요.`;
	synth.unlock();
	synth.setKeyMode(want);
	synth.key();
	return `글쇠 소리: ${KEY_MODES[want]}  (KEY ${order.map((k) => KEY_MODES[k]).join('|')})`;
}

export function run(input: string): void {
	if (app.mode === 'screen') {
		if (sysop.asking) {
			void passwordInput(input.trim()).then(say);
			return;
		}
		if (sysop.confirmDelete) {
			void confirmDelete(input);
			return;
		}
		if (writerInput(input)) return;
		// grep 결과에서 번호를 치면 터미널을 닫고 그 글로
		if (egg.kind === 'term' && /^\d+$/.test(input.trim()) && docByKey(input.trim())) {
			endEgg();
			openKey(input.trim());
			return;
		}
		if (eggInput(input)) return;
	}
	const v = input.trim().toLowerCase();
	if (!v) return;
	const keyMsg = keyCommand(v);
	if (keyMsg) {
		say(keyMsg);
		return;
	}
	const term = termCommand(input, app.mode === 'screen');
	if (term !== false) {
		if (typeof term === 'string') say(term);
		else say('');
		return;
	}
	const secret = secretCommand(v, app.mode === 'screen');
	if (secret !== null) {
		say(secret);
		return;
	}
	if (app.mode === 'screen' && boardCommand(v)) return;
	if (v === 'p' || v === 'x') back();
	else if (v === 'n') next();
	else if (v === 'f' && pageCount > 1) pageMove(1);
	else if (v === 'b' && pageCount > 1) pageMove(-1);
	else openKey(v);
}

// ------------------------------------------------------------ F12 콘솔
/** 개발자 도구를 연 사람에게: ASCII 배너 + 안전한 디버그 API(window.hansoonuri) */
export function installDevConsole(): void {
	const w = window as unknown as { hansoonuri?: unknown };
	if (w.hansoonuri) return;
	const banner = [
		' _   _    _    _   _ ____   ___   ___  _   _ _   _ ____  ___ ',
		'| | | |  / \\  | \\ | / ___| / _ \\ / _ \\| \\ | | | | |  _ \\|_ _|',
		'| |_| | / _ \\ |  \\| \\___ \\| | | | | | |  \\| | | | | |_) || | ',
		'|  _  |/ ___ \\| |\\  |___) | |_| | |_| | |\\  | |_| |  _ < | | ',
		'|_| |_/_/   \\_\\_| \\_|____/ \\___/ \\___/|_| \\_|\\___/|_| \\_\\___|'
	].join('\n');
	console.log(
		`%c${banner}\n%c ATDT ${site.dial} · CONNECT 14400/ARQ/V32bis %c\n\nSvelteKit 2 · Svelte 5 runes · three.js · Draco · Web Audio · Neon Postgres · Vercel\n외부 CDN 0개 · 3D 모델은 Blender 스크립트로 조립(scripts/build_scene.py)\n\n%c숨은 명령어가 몇 개 있습니다. 게시판에서 neofetch 를 쳐 보세요. 콘솔에서는 hansoonuri.help()`,
		'color:#55ffff;font-family:monospace;font-weight:bold',
		'background:#0000a8;color:#ffff55;font-family:monospace;padding:2px 4px',
		'color:#8a8cc0;font-family:monospace',
		'color:#55ff55;font-family:monospace'
	);
	const keys = ['work', 'article', 'music', 'about'] as const;
	w.hansoonuri = Object.freeze({
		help() {
			console.table({
				'help()': '이 표',
				'stats()': 'FPS · 접속 시간 · 전화 요금 · GPU · 렌더 정보',
				"goto('15')": "글 번호나 'work' · 'article' · 'music' · 'about' 으로 이동",
				'turbo()': '책상 본체 TURBO 66 ↔ 33',
				'neofetch()': '시스템 정보'
			});
		},
		stats() {
			const info = engine?.renderer.info;
			return {
				fps: tele.fps,
				online: uptime(),
				bill: `₩${phoneBill()}`,
				gpu: gpuName(),
				mode: app.mode,
				drawCalls: info?.render.calls ?? 0,
				triangles: info?.render.triangles ?? 0,
				textures: info?.memory.textures ?? 0
			};
		},
		goto(key: string) {
			const k = String(key).toLowerCase();
			if ((keys as readonly string[]).includes(k)) goBoard(k as (typeof keys)[number]);
			else if (app.mode === 'room') connect();
			else openKey(k);
			return `→ ${k}`;
		},
		turbo() {
			const eggs = engine?.room.eggs;
			if (!eggs) return 'TURBO 는 책상 장면에서만';
			eggs.poke('turbo');
			synth.fan(eggs.turboOn);
			return `TURBO ${eggs.turboOn ? 66 : 33}MHz`;
		},
		neofetch() {
			console.log(`%c${neofetchLines().join('\n')}`, 'color:#55ffff;font-family:monospace');
		}
	});
}
