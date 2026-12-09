import { say } from '#lib/director.svelte.ts';

/** 주소 복사(클립보드 API → 실패 시 선택 영역 방식) */
export async function copyText(text: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		say(`복사했습니다: ${text}`);
		return;
	} catch {
		/* 아래 방식으로 재시도 */
	}
	const ta = document.createElement('textarea');
	ta.value = text;
	ta.setAttribute('readonly', '');
	ta.style.position = 'fixed';
	ta.style.opacity = '0';
	document.body.appendChild(ta);
	ta.select();
	let ok: boolean;
	try {
		ok = document.execCommand('copy');
	} catch {
		ok = false;
	}
	ta.remove();
	say(ok ? `복사했습니다: ${text}` : `복사하지 못했습니다. 직접 선택해 주세요: ${text}`);
}
