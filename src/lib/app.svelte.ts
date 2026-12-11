/** 화면 전체가 공유하는 상태(Svelte 5 runes) */
export type Mode = 'room' | 'screen' | 'cyber';

export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
}

interface AppState {
	mode: Mode;
	cur: string | null;
	gl: boolean;
	canGl: boolean;
	booted: boolean;
	lite: boolean;
	portrait: boolean;
	busy: boolean;
	msg: string;
	muted: boolean;
	reader: boolean;
	roomReady: boolean;
	cyberReady: boolean;
	rect: Rect;
	loading: boolean;
	log: string[];
	progress: number;
	hover: 'monitor' | 'panel' | null;
	/** 마우스가 올라간 다른 패널의 글 번호 */
	hoverKey: string | null;
	/** 모니터 줌 도중 게시판을 최종 위치 기준으로 옮기고 줄이는 값(줌이 아닐 때 null) */
	zoomT: { x: number; y: number; s: number } | null;
	slow: boolean;
	page: number;
	/** 사이버 공간 비밀 패널을 보는 중 */
	secret: boolean;
	/** 줌 직후 게시판이 위에서 아래로 그려지는 중 */
	scan: boolean;
}

export const app: AppState = $state({
	/** 현재 보이는 상태 */
	mode: 'room',
	/** 사이버 공간에서 초점이 맞은 문서 키('5', 'a' …) */
	cur: null,
	/** 3D 사용 여부(WebGL 없음 · prefers-reduced-motion · 텍스트 모드면 false) */
	gl: true,
	/** WebGL 자체는 가능한지(텍스트 모드에서 3D 로 돌아가는 링크 표시용) */
	canGl: false,
	booted: false,
	lite: false,
	portrait: false,
	/** 전환 연출 중 */
	busy: false,
	msg: '',
	muted: false,
	/** '일반 텍스트로 보기' 리더 */
	reader: false,
	roomReady: false,
	cyberReady: false,
	/** 모니터 베젤 안 투영 사각형(px) */
	rect: { x: 0, y: 0, w: 0, h: 0 },
	loading: false,
	log: [],
	progress: 0,
	hover: null,
	hoverKey: null,
	zoomT: null,
	slow: false,
	/** 게시판 쪽(0부터) */
	page: 0,
	secret: false,
	scan: false
});

/** 게시판이 모니터 베젤 안에 놓이는지(하이브리드 방식 B) */
export function isFramed(): boolean {
	return app.gl && app.roomReady && !app.portrait && app.rect.w > 0;
}

/** 사이버 공간에서 글 읽기 창이 보이는지: 3D 가 없거나 '글만 보기'면 가운데, 아니면 도착한 뒤 오른쪽에 붙는다 */
export function readerShown(): boolean {
	return app.mode === 'cyber' && (!app.gl || app.reader || (!app.busy && !!app.cur));
}
/** 오른쪽에 붙는 모양인지(3D 를 보면서 읽기) */
export function readerDocked(): boolean {
	return app.gl && !app.reader;
}
