/**
 * 사이버 공간 작업실 패널(화면 캡처가 없는 글): 터미널 대시보드풍 카드.
 * 핵심 지표(portfolio.json 의 metrics: 결과 문장에 있는 숫자만)를 배지로 · 도구를 흐름 상자로 · 결과 한 줄을 로그로.
 */
import type { Post } from '#lib/content.ts';
import { FONT } from './crt';

const C = {
	bg: '#0000a8',
	line: '#d4d6ea',
	text: '#d4d6ea',
	dim: '#8a8cc0',
	cyan: '#55ffff',
	yellow: '#ffff55',
	green: '#55ff55',
	box: '#000070'
};

export interface Metric {
	value: string;
	label: string;
}

/** 글에 적어 둔 핵심 지표(portfolio.json metrics) 최대 n개. 모자라면 글의 짜임(한 일 · 도구 수)으로 채운다 */
export function metricsOf(p: Post, n = 3): Metric[] {
	const out: Metric[] = [...(p.metrics ?? [])];
	if (out.length < n && p.did?.length) out.push({ value: `${p.did.length}가지`, label: '한 일' });
	if (out.length < n) out.push({ value: `${p.tools.length}종`, label: '도구' });
	return out.slice(0, n);
}

function wrapText(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
	const out: string[] = [];
	let line = '';
	for (const ch of text.split(/(\s+)/)) {
		const t = line + ch;
		if (c.measureText(t).width <= maxW || !line.trim()) {
			line = t;
			continue;
		}
		out.push(line.trim());
		line = ch.trimStart();
	}
	if (line.trim()) out.push(line.trim());
	// 한 낱말이 너무 길면 글자 단위로 자른다
	return out.flatMap((l) => {
		if (c.measureText(l).width <= maxW) return [l];
		const parts: string[] = [];
		let cur = '';
		for (const ch of l) {
			if (c.measureText(cur + ch).width > maxW && cur) {
				parts.push(cur);
				cur = '';
			}
			cur += ch;
		}
		if (cur) parts.push(cur);
		return parts;
	});
}

function heading(c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, fs: number) {
	c.font = `${fs}px ${FONT}`;
	c.fillStyle = C.cyan;
	c.textBaseline = 'middle';
	c.fillText(text, x, y);
	const tw = c.measureText(text).width + 12;
	c.strokeStyle = C.dim;
	c.lineWidth = 2;
	c.setLineDash([6, 6]);
	c.beginPath();
	c.moveTo(x + tw, y);
	c.lineTo(x + w, y);
	c.stroke();
	c.setLineDash([]);
}

/** 캡처 없는 작업실 글 카드. 패널 캔버스 전체를 그린다(주사선은 부르는 쪽에서) */
export function drawRichCard(c: CanvasRenderingContext2D, p: Post, W: number, H: number, portrait: boolean): void {
	const pad = portrait ? 40 : 48;
	const innerW = W - pad * 2;
	c.setLineDash([]);
	c.textAlign = 'left';
	c.fillStyle = C.bg;
	c.fillRect(0, 0, W, H);
	c.strokeStyle = C.line;
	c.lineWidth = 4;
	c.strokeRect(8, 8, W - 16, H - 16);
	c.strokeRect(18, 18, W - 36, H - 36);

	// 머리띠: 번호 · 분류 · 기간
	c.fillStyle = C.cyan;
	c.fillRect(20, 20, W - 40, 50);
	c.fillStyle = '#000';
	c.font = `28px ${FONT}`;
	c.textBaseline = 'middle';
	c.fillText(`[■] 작업실 #${p.no}`, pad - 18, 46);
	c.textAlign = 'right';
	c.fillText(`${p.category} · ${p.period}`, W - pad + 18, 46);
	c.textAlign = 'left';

	// 제목(최대 2줄)
	let y = 96;
	let tfs = portrait ? 50 : 54;
	c.font = `${tfs}px ${FONT}`;
	let tl = wrapText(c, p.title, innerW);
	while (tl.length > 2 && tfs > 32) {
		tfs -= 4;
		c.font = `${tfs}px ${FONT}`;
		tl = wrapText(c, p.title, innerW);
	}
	c.fillStyle = C.yellow;
	c.textBaseline = 'top';
	for (const l of tl.slice(0, 2)) {
		c.fillText(l, pad, y);
		y += Math.round(tfs * 1.2);
	}
	y += portrait ? 18 : 10;

	// 핵심 지표 배지
	const metrics = metricsOf(p, 3);
	heading(c, '▶ 핵심 지표', pad, y + 16, innerW, 28);
	y += 42;
	const gap = 16;
	const bw = (innerW - gap * (metrics.length - 1)) / metrics.length;
	const bh = portrait ? 170 : 150;
	metrics.forEach((m, i) => {
		const bx = pad + i * (bw + gap);
		c.fillStyle = C.box;
		c.fillRect(bx, y, bw, bh);
		c.strokeStyle = i === 0 ? C.yellow : C.cyan;
		c.lineWidth = 3;
		c.strokeRect(bx, y, bw, bh);
		// 숫자: 상자에 맞게 글자 크기 조절
		let fs = portrait ? 60 : 66;
		c.font = `${fs}px ${FONT}`;
		while (c.measureText(m.value).width > bw - 24 && fs > 22) {
			fs -= 2;
			c.font = `${fs}px ${FONT}`;
		}
		c.textAlign = 'center';
		c.textBaseline = 'middle';
		c.fillStyle = i === 0 ? C.yellow : C.green;
		c.fillText(m.value, bx + bw / 2, y + bh * 0.42);
		c.font = `26px ${FONT}`;
		c.fillStyle = C.dim;
		c.fillText(m.label || '결과', bx + bw / 2, y + bh * 0.8);
		c.textAlign = 'left';
	});
	y += bh + (portrait ? 30 : 22);

	// 도구 흐름: [A]──[B]──[C] (줄바꿈하면 다음 줄로 이어 붙인다)
	heading(c, '▶ 도구 흐름', pad, y + 16, innerW, 28);
	y += 44;
	c.font = `28px ${FONT}`;
	c.textBaseline = 'middle';
	const chipH = 48;
	const link = 26;
	let x = pad;
	let row = 0;
	const maxRows = portrait ? 3 : 1;
	const chip = (t: string, w: number, more = false) => {
		if (x > pad) {
			c.strokeStyle = C.cyan;
			c.lineWidth = 2;
			c.beginPath();
			c.moveTo(x - link, y + chipH / 2);
			c.lineTo(x - 2, y + chipH / 2);
			c.stroke();
		}
		c.fillStyle = C.box;
		c.fillRect(x, y, w, chipH);
		c.strokeStyle = more ? C.dim : C.line;
		c.lineWidth = 2;
		c.strokeRect(x, y, w, chipH);
		c.fillStyle = more ? C.dim : C.text;
		c.fillText(t, x + 13, y + chipH / 2 + 1);
		x += w + link;
	};
	const width = (t: string) => Math.min(innerW, c.measureText(t).width + 26);
	for (let i = 0; i < p.tools.length; i++) {
		const t = p.tools[i];
		const w = width(t);
		const rest = p.tools.length - i - 1;
		// 마지막 줄: 뒤에 남은 도구가 있으면 '+N' 칸 자리까지 남겨 둔다
		const reserve = row === maxRows - 1 && rest > 0 ? width(`+${rest}`) + link : 0;
		if (x + w + reserve > pad + innerW && x > pad) {
			if (row === maxRows - 1) {
				chip(`+${p.tools.length - i}`, width(`+${p.tools.length - i}`), true);
				break;
			}
			row++;
			x = pad;
			y += chipH + 14;
		}
		chip(t, w);
	}
	y += chipH + (portrait ? 30 : 22);

	// 결과 로그: $ tail result.log
	const footY = H - pad - 30;
	c.font = `28px ${FONT}`;
	c.textBaseline = 'top';
	c.fillStyle = C.green;
	c.fillText('$ tail result.log', pad, y);
	y += 40;
	let fs = portrait ? 32 : 32;
	c.font = `${fs}px ${FONT}`;
	let lines = wrapText(c, p.result, innerW - 24);
	const room = () => Math.floor((footY - 10 - y) / Math.round(fs * 1.4));
	while (lines.length > room() && fs > 24) {
		fs -= 2;
		c.font = `${fs}px ${FONT}`;
		lines = wrapText(c, p.result, innerW - 24);
	}
	const fit = room();
	c.fillStyle = C.text;
	lines.slice(0, fit).forEach((l, i) => {
		const last = i === fit - 1 && lines.length > fit;
		c.fillText(last ? `${l.slice(0, -1)}…` : l, pad + 24, y);
		y += Math.round(fs * 1.4);
	});

	// 꼬리: 글의 짜임 + 안내
	c.font = `26px ${FONT}`;
	c.textBaseline = 'middle';
	c.fillStyle = C.dim;
	const parts = [
		p.did?.length ? `한 일 ${p.did.length}` : '',
		p.decisions?.length ? `고민 ${p.decisions.length}` : '',
		`결과 ${1 + (p.results?.length ?? 0)}`
	].filter(Boolean);
	c.fillText(parts.join(' · '), pad, footY + 12);
	c.textAlign = 'right';
	c.fillStyle = C.cyan;
	c.fillText('누르면 자세히 ▶', W - pad, footY + 12);
	c.textAlign = 'left';
}
