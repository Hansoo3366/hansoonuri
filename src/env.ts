import { defineEnvVars } from '@sveltejs/kit/env';

/** 서버 전용 환경 변수(브라우저로 나가지 않는다). Vercel 프로젝트 설정 · .env.local 에서 읽는다 */
export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'Neon Postgres 연결 문자열(Vercel 마켓플레이스가 넣어 준다). 없으면 글방 · 음악감상실이 꺼진다',
		schema: (v) => v || undefined
	},
	ADMIN_PASSWORD: {
		description: '시삽 로그인 비밀번호(12자 이상). 없으면 글쓰기가 꺼진다',
		schema: (v) => v || undefined
	}
});
