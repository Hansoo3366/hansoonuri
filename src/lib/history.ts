/** 명령줄 기록(↑↓): 게시판 · 사이버 공간 명령줄이 함께 쓰고, 탭을 닫을 때까지 남는다 */
const MAX = 50;
const KEY = 'hansoonuri:history';

function load(): string[] {
	try {
		const v: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-MAX) : [];
	} catch {
		return [];
	}
}

let list: string[] | null = null;

export const history = {
	get list(): string[] {
		list ??= typeof sessionStorage === 'undefined' ? [] : load();
		return list;
	},
	add(v: string): void {
		const t = v.trim();
		if (!t) return;
		const l = this.list;
		if (l[l.length - 1] !== t) l.push(t);
		if (l.length > MAX) l.splice(0, l.length - MAX);
		try {
			sessionStorage.setItem(KEY, JSON.stringify(l));
		} catch {
			/* 저장 공간을 못 쓰면 이번 탭에서만 */
		}
	}
};
