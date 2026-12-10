/** 분류 · 가수 단추가 많아지면 많은 순으로 몇 개만 보이고 나머지는 '더보기'로 접는다 */
export const CHIP_MAX = 6;

/** 보일 단추: 접혀 있으면 앞 CHIP_MAX 개 + (밖에 있으면) 지금 고른 것 */
export function visibleChips<T extends [string, number]>(all: T[], sel: string | null, open: boolean): T[] {
	if (open || all.length <= CHIP_MAX) return all;
	const head = all.slice(0, CHIP_MAX);
	const picked = sel && !head.some(([g]) => g === sel) ? all.find(([g]) => g === sel) : undefined;
	return picked ? [...head, picked] : head;
}
