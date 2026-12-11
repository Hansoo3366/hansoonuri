/**
 * 콘텐츠 단일 원천: content/portfolio.json 하나를 읽어
 * 게시판 목록 · 사이버 공간 패널 · 정적 HTML 페이지 · <title>/OG 메타가 모두 쓰는 Doc 모델을 만든다.
 */
import raw from '../../content/portfolio.json';

export interface LinkItem {
	label: string;
	url: string;
}
export interface ImageItem {
	src: string;
	alt: string;
}
export interface Post {
	no: number;
	slug: string;
	title: string;
	category: string;
	period: string;
	hits?: number;
	summary: string;
	role: string;
	tools: string[];
	result: string;
	/** 자세한 글(읽기 창에만): 왜 만들었나 · 한 일 · 고민한 점 · 결과 더 */
	background?: string;
	did?: string[];
	decisions?: string[];
	results?: string[];
	/** 사이버 공간 카드의 핵심 지표(결과 문장에 있는 숫자만) */
	metrics?: { value: string; label: string }[];
	links: LinkItem[];
	images: (ImageItem | string)[];
}
/** 읽기 창에만 나오는 소제목 단락 */
export interface DocSection {
	title: string;
	text?: string;
	items?: string[];
}
export interface Portfolio {
	site: {
		name: string;
		nameEn: string;
		description: string;
		dial: string;
		connect: string;
		welcome: string;
		boardName: string;
		sample: boolean;
		notice: string;
		url: string;
		pageSize: number;
	};
	profile: {
		name: string;
		nick: string;
		id: string;
		joined: string;
		grade: string;
		lines: [string, string][];
		sections?: DocSection[];
	};
	contact: { email: string; note: string; links: LinkItem[]; notice: string };
	posts: Post[];
}

export type DocKind = 'post' | 'about' | 'contact' | 'help';

/** 게시판 글 · 소개 · 연락처 · 도움말을 같은 모양으로 다루는 문서 */
export interface Doc {
	/** 명령 키: 글 번호('5') 또는 'a' | 'm' | 'h' */
	key: string;
	kind: DocKind;
	/** 글이면 주소용 slug */
	slug?: string;
	path: string;
	where: string;
	title: string;
	meta: string;
	/** 짧은 요약 줄(3D 패널 · 읽기 창 위쪽) */
	lines: [string, string][];
	/** 자세한 단락(읽기 창 · llms.txt) */
	sections?: DocSection[];
	links: LinkItem[];
	images: ImageItem[];
	/** 메타 description 용 한 줄 요약 */
	description: string;
}

export const portfolio = raw as unknown as Portfolio;
export const site = portfolio.site;
export const profile = portfolio.profile;
export const contact = portfolio.contact;

/** 번호 내림차순(최신 글이 위) */
export const posts: Post[] = [...portfolio.posts].sort((a, b) => b.no - a.no);

function normImages(list: (ImageItem | string)[], title: string): ImageItem[] {
	return (list ?? []).map((im, i) =>
		typeof im === 'string' ? { src: im, alt: `${title} 이미지 ${i + 1}` } : im
	);
}

function postDoc(p: Post): Doc {
	return {
		key: String(p.no),
		kind: 'post',
		slug: p.slug,
		path: `/work/${p.slug}`,
		where: `작업실 #${p.no}`,
		title: p.title,
		meta: `올린이 ${profile.nick} · ${p.period} · ${p.category}`,
		lines: p.did?.length
			? [
					['요약', p.summary],
					['역할', p.role],
					['도구', p.tools.join(', ')]
				]
			: [
					['요약', p.summary],
					['역할', p.role],
					['도구', p.tools.join(', ')],
					['결과', p.result]
				],
		sections: p.did?.length
			? [
					...(p.background ? [{ title: '왜 만들었나', text: p.background }] : []),
					{ title: '한 일', items: p.did },
					...(p.decisions?.length ? [{ title: '고민한 점', items: p.decisions }] : []),
					{ title: '결과', items: [p.result, ...(p.results ?? [])] }
				]
			: undefined,
		links: p.links ?? [],
		images: normImages(p.images, p.title),
		description: p.summary
	};
}

const nums = posts.map((p) => p.no);
const range = nums.length ? `${Math.min(...nums)} ~ ${Math.max(...nums)}` : '번호';

export const pageSize = Math.max(1, site.pageSize || 10);
export const pageCount = Math.max(1, Math.ceil(posts.length / pageSize));

const aboutDoc: Doc = {
	key: 'a',
	kind: 'about',
	path: '/about',
	where: '자기소개 (go PROFILE)',
	title: profile.name,
	meta: `ID ${profile.id} · 생년월 ${profile.joined} · 등급 ${profile.grade}`,
	lines: profile.lines,
	sections: profile.sections,
	links: [],
	images: [],
	description: profile.lines.map((l) => l[1]).join(' ')
};

const contactDoc: Doc = {
	key: 'm',
	kind: 'contact',
	path: '/contact',
	where: '편지 보내기 (go MAIL)',
	title: '연락처',
	meta: contact.note,
	lines: [
		...(contact.email ? [['전자우편', contact.email] as [string, string]] : []),
		...contact.links.map((l) => [l.label, l.url.replace(/^https?:\/\//, '')] as [string, string]),
		...(contact.notice ? [['안내', contact.notice] as [string, string]] : [])
	],
	links: contact.links,
	images: [],
	description: `${profile.name}에게 연락하기: ${contact.email || contact.links.map((l) => l.url).join(', ')}`
};

const helpLines: [string, string][] = [
	[range, '해당 번호의 글로 날아갑니다.'],
	['A / M', '자기소개 / 편지 보내기'],
	['글방 / 음악', '게시판 화면에서 입력하면 글방 · 음악감상실로 갑니다. (작업실: 처음 게시판)'],
	['N', '다음 글로 넘어갑니다.'],
	['P, Esc', '한 단계 뒤로 나갑니다.']
];
if (pageCount > 1) helpLines.push(['F / B', '게시판 다음 쪽 / 이전 쪽']);

const helpDoc: Doc = {
	key: 'h',
	kind: 'help',
	path: '/help',
	where: '도움말 (H)',
	title: '명령어 안내',
	meta: '명령을 입력하고 Enter를 누르세요',
	lines: helpLines,
	links: [],
	images: [],
	description: `${site.name} 명령어 안내와 에셋 크레딧`
};

/** 도움말(H) 화면 아래에 붙는 에셋 크레딧 — docs/assets.md 와 같은 내용 */
export const credits: [string, string][] = [
	['글꼴', 'Galmuri11 · GalmuriMono11 © Lee Minseo (quiple) · SIL OFL 1.1'],
	['3D', 'three.js © three.js authors · MIT'],
	['후처리', 'postprocessing © Raoul van Rüschen · Zlib'],
	['압축', 'Draco 디코더 © Google · Apache-2.0'],
	['컴퓨터', '"Retro CRT Computer (1990s Desktop PC)" © MadeByYeshe · CC BY 4.0 (화면 유리 교체 · 상표 글씨 지움)'],
	['전화기', '"Office Phone" © maxdragonn · CC BY 4.0'],
	['산타 모자(12월)', '"Santa Hat" © 3d-Pauer · CC BY 4.0'],
	['꼬마전구(12월)', '"Christmas Lights" © tronk · CC BY 4.0 (전구 색 입힘)'],
	['소 인형(1월)', '"Toy Cow" © Kai Christmann · CC BY 4.0 (면 수 줄임)'],
	['연하장(1월)', '"Blank Greeting Card with Envelope" © Rodrigo E. Maranzana · CC BY 4.0 (속지 교체)'],
	['머그컵', '"Coffee Mug (School Project)" © Ole Gunnar Isager · CC BY 4.0'],
	['코르크판', '"Corkboard" © Sousinho · CC BY 4.0 (압정 위치 변경)'],
	['디스켓', '「Floppy Disk 3.5"」 © Kyan0s · CC BY 4.0 (라벨 교체)'],
	['누리봇', '"Robot Television" © Cupencil Productions · CC BY 4.0 (화면 얼굴 추가)'],
	['고양이', '"Toon Cat FREE" © Omabuarts Studio · CC BY 4.0'],
	['빌딩', '"Low Poly Night City Building Skyline" © 99.Miles · CC BY 4.0'],
	['비밀 CD', '"CD + Jewel Case" © blue man group · CC BY 4.0 (원판만 사용)'],
	['소품 · 질감', 'Poly Haven · ambientCG · CC0'],
	['메모 글씨', '나눔손글씨 펜 · Gothic A1 · SIL OFL 1.1'],
	['타자기 소리', 'Freesound (exterminat · yottasounds · ramsamba) · CC0'],
	['그 밖의 소리', '자체 합성 (Web Audio API)']
];

export const postDocs: Doc[] = posts.map(postDoc);
export const extraDocs: Doc[] = [aboutDoc, contactDoc, helpDoc];
export const allDocs: Doc[] = [...postDocs, ...extraDocs];

const byKey = new Map(allDocs.map((d) => [d.key, d]));
const byPath = new Map(allDocs.map((d) => [d.path, d]));

export const docByKey = (key: string): Doc | undefined => byKey.get(key.toLowerCase());
export const docByPath = (path: string): Doc | undefined =>
	byPath.get(path.replace(/\/+$/, '') || '/');
export const docBySlug = (slug: string): Doc | undefined => byPath.get(`/work/${slug}`);

/** 글 순서상 다음 글(마지막이면 처음으로) */
export function nextPost(key: string): Doc | undefined {
	const i = postDocs.findIndex((d) => d.key === key);
	if (i < 0) return undefined;
	return postDocs[(i + 1) % postDocs.length];
}

export function prevPost(key: string): Doc | undefined {
	const i = postDocs.findIndex((d) => d.key === key);
	if (i < 0) return undefined;
	return postDocs[(i - 1 + postDocs.length) % postDocs.length];
}

export function pageOfPost(key: string): number {
	const i = postDocs.findIndex((d) => d.key === key);
	return i < 0 ? 0 : Math.floor(i / pageSize);
}

/** 페이지별 <title> · OG 메타 */
export function pageTitle(doc?: Doc, fallback?: string): string {
	if (doc) return `${doc.title} · ${site.name}`;
	return fallback ? `${fallback} · ${site.name}` : `${site.name} (${site.nameEn})`;
}
