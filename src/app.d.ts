// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
	namespace App {
		interface PageState {
			/** 이 기록 항목이 사이트 안의 한 단계 위(부모 화면)에서 들어온 것인지 */
			fromParent?: boolean;
		}
	}
}

export {};
