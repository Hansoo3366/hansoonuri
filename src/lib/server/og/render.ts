/**
 * 공유 미리보기(OG) 그림: 글마다 1200×630 PNG 를 만든다.
 * 파란 PC통신 화면 위에 글 제목 · 분류 · 날짜 · 사이트 주인(직무 · 이름)을 얹는다.
 * satori(요소 → SVG) + resvg(SVG → PNG). 글꼴은 사이트와 같은 갈무리(OFL)를 TTF 로 바꿔 함께 싣는다.
 * 외부 서버에 요청하는 것은 음악감상실 유튜브 미리보기 그림 하나뿐(서버에서만, 방문자 브라우저는 아님).
 */
import { read } from '$app/server';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { profile, site } from '#lib/content.ts';
import { role } from '#lib/seo.ts';
import regularUrl from './Galmuri11.ttf';
import boldUrl from './Galmuri11-Bold.ttf';
import deskUrl from './desk.png';

export const W = 1200;
export const H = 630;

const C = {
	bg: '#0000a8',
	bar: '#55ffff',
	hi: '#ffff55',
	text: '#d4d6ea',
	dim: '#8a8cc0',
	cyan: '#55ffff'
};

// ------------------------------------------------------------ 요소 만들기(JSX 없이 satori 가 읽는 모양)
type Style = Record<string, string | number>;
interface El {
	type: string;
	props: { style?: Style; children?: Child | Child[]; src?: string; width?: number; height?: number };
}
type Child = El | string | null | false;

const h = (type: string, style: Style, ...children: Child[]): El => ({
	type,
	props: { style: { display: 'flex', ...style }, children: children.filter((c) => c !== null && c !== false) }
});
const img = (src: string, width: number, height: number, style: Style = {}): El => ({
	type: 'img',
	props: { src, width, height, style }
});

// ------------------------------------------------------------ 글꼴 · 그림(한 번만 읽는다)
let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 400 | 700 }[]> | null = null;
function loadFonts() {
	fonts ??= Promise.all([read(regularUrl).arrayBuffer(), read(boldUrl).arrayBuffer()]).then(([r, b]) => [
		{ name: 'Galmuri', data: r, weight: 400 as const },
		{ name: 'Galmuri', data: b, weight: 700 as const }
	]);
	return fonts;
}
let desk: Promise<string> | null = null;
const deskImage = () =>
	(desk ??= read(deskUrl)
		.arrayBuffer()
		.then((b) => `data:image/png;base64,${Buffer.from(b).toString('base64')}`));

/** 너무 긴 글자는 n 자에서 자르고 … */
const cut = (s: string, n: number): string => {
	const a = [...s.trim()];
	return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join('');
};

/** 제목 길이에 맞춘 글자 크기(세 줄 안에 들게) */
const titleSize = (t: string): number => {
	const n = [...t].length;
	return n <= 14 ? 76 : n <= 24 ? 66 : n <= 36 ? 56 : 48;
};

// ------------------------------------------------------------ 공통 틀
function frame(where: string, body: El): El {
	return h(
		'div',
		{
			width: W,
			height: H,
			flexDirection: 'column',
			backgroundColor: C.bg,
			color: C.text,
				fontFamily: 'Galmuri',
			position: 'relative',
			// 한글을 낱말 중간에서 끊지 않는다(띄어쓰기에서만 줄바꿈)
			wordBreak: 'keep-all'
		},
		// 위 상태줄
		h(
			'div',
			{
				height: 64,
				padding: '0 44px',
				alignItems: 'center',
				justifyContent: 'space-between',
				backgroundColor: C.bar,
				color: '#000',
				fontSize: 28
			},
			h('div', {}, `${site.name} · ${where}`),
			h('div', {}, `ATDT ${site.dial}`)
		),
		h('div', { flex: 1, padding: '44px 56px 0', flexDirection: 'row', gap: 40 }, body),
		// 아래: 누구의 사이트인지
		h(
			'div',
			{
				height: 84,
				margin: '0 56px',
				borderTop: `2px dashed ${C.dim}`,
				alignItems: 'center',
				justifyContent: 'space-between',
				fontSize: 30
			},
			h('div', { color: '#fff' }, `${role} ${profile.name}`),
			h('div', { color: C.cyan, fontSize: 26 }, site.url.replace(/^https?:\/\//, ''))
		),
		// 주사선
		h('div', {
			position: 'absolute',
			left: 0,
			top: 0,
			width: W,
			height: H,
			backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.16) 0px, rgba(0,0,0,0.16) 2px, transparent 2px, transparent 4px)'
		})
	);
}

function titleBlock(kicker: string, title: string, sub: string | null, extra: El | null): El {
	const t = cut(title, 54);
	return h(
		'div',
		{ flex: 1, flexDirection: 'column', minWidth: 0 },
		h('div', { color: C.cyan, fontSize: 30, marginBottom: 18 }, kicker),
		h(
			'div',
			{ color: C.hi, fontSize: titleSize(t), fontWeight: 700, lineHeight: 1.22, textShadow: '4px 4px 0 #000' },
			t
		),
		sub ? h('div', { color: C.text, fontSize: 28, lineHeight: 1.45, marginTop: 22 }, cut(sub, extra ? 64 : 96)) : null,
		extra
	);
}

async function png(root: El): Promise<Uint8Array> {
	const svg = await satori(root, { width: W, height: H, fonts: await loadFonts() });
	return new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
}

// ------------------------------------------------------------ 카드 종류
/** 작업실 글: 제목 + 분류 · 기간 + 핵심 지표 배지 */
export function workCard(p: {
	no: number;
	title: string;
	category: string;
	period: string;
	summary: string;
	metrics: { value: string; label: string }[];
}): Promise<Uint8Array> {
	const badges = p.metrics.length
		? h(
				'div',
				{ gap: 18, marginTop: 'auto', marginBottom: 26 },
				...p.metrics.slice(0, 3).map((m) =>
					h(
						'div',
						{ flexDirection: 'column', border: `2px solid ${C.cyan}`, padding: '10px 18px', minWidth: 180 },
						h('div', { color: C.hi, fontSize: 40, fontWeight: 700 }, cut(m.value, 10)),
						h('div', { color: C.cyan, fontSize: 22, marginTop: 4 }, cut(m.label, 12))
					)
				)
			)
		: null;
	return png(frame(`작업실 #${p.no}`, titleBlock(`[${p.category}] ${p.period}`, p.title, p.summary, badges)));
}

/** 글방 글: 분류 · 날짜 + 제목 + 첫 문장 */
export function articleCard(p: { id: number; title: string; category: string; date: string; lead: string }): Promise<Uint8Array> {
	return png(frame(`글방 #${p.id}`, titleBlock(`[${p.category}] ${p.date}`, p.title, p.lead || null, null)));
}

/** 음악감상실 글: 제목 · 가수 + 유튜브 미리보기 그림(받아 오지 못하면 그림 없이) */
export function musicCard(p: { id: number; title: string; artist: string | null; date: string; thumb: string | null }): Promise<Uint8Array> {
	const left = titleBlock(`♪ 음악감상실 추천 · ${p.date}`, p.title, p.artist, null);
	const right = p.thumb
		? h(
				'div',
				{ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingBottom: 30 },
				h(
					'div',
					{ border: `4px solid ${C.text}`, boxShadow: '8px 8px 0 #000' },
					img(p.thumb, 448, 252, { objectFit: 'cover' })
				)
			)
		: null;
	return png(frame(`음악감상실 #${p.id}`, h('div', { flex: 1, gap: 36 }, left, right)));
}

/** 사이트 공통(홈 · 목록 · 소개): 책상 3D 장면 위에 이름 · 직무 */
export async function siteCard(): Promise<Uint8Array> {
	const bg = await deskImage();
	return png(
		h(
			'div',
			{ width: W, height: H, position: 'relative', fontFamily: 'Galmuri', wordBreak: 'keep-all' },
			img(bg, W, H, { position: 'absolute', left: 0, top: 0 }),
			// 왼쪽 아래를 어둡게 해 글자가 읽히게
			h('div', {
				position: 'absolute',
				left: 0,
				top: 0,
				width: W,
				height: H,
				backgroundImage: 'linear-gradient(90deg, rgba(2,2,20,0.92) 0%, rgba(2,2,20,0.78) 48%, rgba(2,2,20,0) 80%)'
			}),
			h(
				'div',
				{ position: 'absolute', left: 60, top: 0, height: H, flexDirection: 'column', justifyContent: 'center', width: 620 },
				h('div', { color: C.hi, fontSize: 92, fontWeight: 700, textShadow: '5px 5px 0 #000' }, site.name),
				h('div', { color: C.cyan, fontSize: 26, letterSpacing: 8, marginTop: 6 }, site.nameEn),
				h('div', { color: '#fff', fontSize: 40, marginTop: 40, lineHeight: 1.3 }, `${role} ${profile.name}`),
				h('div', { color: C.text, fontSize: 28, marginTop: 14, lineHeight: 1.45 }, '포트폴리오 통신 · 작업실 · 글방 · 음악감상실'),
				h('div', { color: C.cyan, fontSize: 26, marginTop: 34 }, site.url.replace(/^https?:\/\//, ''))
			)
		)
	);
}

/** 아이폰 홈 화면 아이콘(180×180): 파비콘과 같은 모양 */
export async function touchIcon(): Promise<Uint8Array> {
	const s = 180;
	const svg = await satori(
		h(
			'div',
			{
				width: s,
				height: s,
				backgroundColor: C.bg,
				alignItems: 'center',
				justifyContent: 'center',
				fontFamily: 'Galmuri',
				position: 'relative'
			},
			h('div', {
				position: 'absolute',
				left: 14,
				top: 14,
				right: 14,
				bottom: 14,
				border: `9px solid ${C.text}`,
				borderRadius: 16
			}),
			h('div', { color: C.hi, fontSize: 84, fontWeight: 700, marginRight: 18 }, '한'),
			h('div', { position: 'absolute', left: 122, top: 100, width: 20, height: 34, backgroundColor: C.cyan })
		),
		{ width: s, height: s, fonts: await loadFonts() }
	);
	return new Resvg(svg).render().asPng();
}

/** PNG 응답 */
export const pngResponse = (body: Uint8Array, cache: string): Response =>
	new Response(body as BodyInit, { headers: { 'content-type': 'image/png', 'cache-control': cache } });
