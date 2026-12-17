/**
 * 글방 본문 서식: 마크다운 일부 + PC통신풍 [big] 꼬리표. DB 에는 이 글자 그대로 저장하고, 읽을 때 HTML 로 바꾼다.
 *
 *   ## 제목  · ### 소제목          (h1 은 글 제목 몫)
 *   - 목록  · 1. 번호 목록
 *   **굵게** · ==형광펜== · [big]크게[/big] · [small]작게[/small]
 *   빈 줄 = 문단 나눔, 그냥 줄바꿈 = 줄바꿈
 *
 * 먼저 모든 글자를 이스케이프한 뒤 우리가 정한 태그만 만들므로, 본문에 HTML 을 써도 그대로 글자로 보인다.
 * 서식이 없던 예전 글은 문단 · 줄바꿈만 살아 예전과 똑같이 보인다.
 */

const esc = (s: string): string =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** 이스케이프된 한 덩어리 안의 글자 서식. ** · == 는 안쪽 양끝이 공백이 아닐 때만(a == b 같은 글을 건드리지 않게) */
function inline(s: string): string {
	return s
		.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<strong>$1</strong>')
		.replace(/==(?=\S)(.+?)(?<=\S)==/g, '<mark>$1</mark>')
		.replace(/\[big\]([\s\S]+?)\[\/big\]/g, '<span class="t-big">$1</span>')
		.replace(/\[small\]([\s\S]+?)\[\/small\]/g, '<span class="t-small">$1</span>');
}

interface List {
	tag: 'ul' | 'ol';
	start: number;
	items: string[];
}

const HEAD = /^(#{1,3})\s+(.+)$/;
const UL = /^\s*[-*•]\s+(.*)$/;
const OL = /^\s*(\d{1,3})[.)]\s+(.*)$/;

/** 본문 → HTML(이스케이프 끝난 안전한 문자열) */
export function renderRich(src: string): string {
	const lines = src.replace(/\r\n?/g, '\n').split('\n');
	const out: string[] = [];
	let para: string[] = [];
	// 클로저(flushList)가 null 로 되돌리므로 TS 가 null 로 좁히지 않게 단언해 둔다
	let list = null as List | null;

	const flushPara = () => {
		if (para.length) out.push(`<p>${inline(para.map(esc).join('<br>'))}</p>`);
		para = [];
	};
	const flushList = () => {
		if (!list) return;
		const start = list.tag === 'ol' && list.start !== 1 ? ` start="${list.start}"` : '';
		out.push(`<${list.tag}${start}>${list.items.map((t) => `<li>${inline(esc(t))}</li>`).join('')}</${list.tag}>`);
		list = null;
	};

	for (const line of lines) {
		const h = HEAD.exec(line);
		const u = UL.exec(line);
		const o = OL.exec(line);
		if (h) {
			flushPara();
			flushList();
			// '#' 하나도 h2 로: 글 제목(h1) 아래 단계만 쓴다
			const tag = h[1].length === 3 ? 'h3' : 'h2';
			out.push(`<${tag}>${inline(esc(h[2].trim()))}</${tag}>`);
		} else if (u || o) {
			flushPara();
			const tag = u ? 'ul' : 'ol';
			if (list?.tag !== tag) {
				flushList();
				list = { tag, start: o ? Number(o[1]) : 1, items: [] };
			}
			list.items.push(u ? u[1] : (o?.[2] ?? ''));
		} else if (!line.trim()) {
			flushPara();
			flushList();
		} else {
			flushList();
			para.push(line);
		}
	}
	flushPara();
	flushList();
	return out.join('\n');
}

/** 서식 기호를 걷어 낸 맨 글자(검색 설명 · 미리보기용) */
export function plainText(src: string): string {
	return src
		.replace(/^\s*#{1,3}\s+/gm, '')
		.replace(/^\s*(?:[-*•]|\d{1,3}[.)])\s+/gm, '')
		.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '$1')
		.replace(/==(?=\S)(.+?)(?<=\S)==/g, '$1')
		.replace(/\[\/?(?:big|small)\]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}
