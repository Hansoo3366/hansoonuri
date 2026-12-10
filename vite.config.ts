import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * three 의 DRACOLoader 는 기본 디코더 경로를 new URL(…, import.meta.url) 로 들고 있어
 * Vite 가 쓰지도 않는 디코더 사본(약 1.2 MB)을 빌드에 내보낸다.
 * 실제로는 setDecoderPath('/draco/') 로 static/draco/ 의 파일만 쓰므로 그 기본값을 문자열로 바꿔 둔다.
 */
function dracoDefaults(): Plugin {
	return {
		name: 'hansoonuri:draco-defaults',
		enforce: 'pre',
		transform(code, id) {
			if (!id.includes('DRACOLoader.js')) return null;
			return code.replace(
				/new URL\(\s*'\.\.\/libs\/draco\/(?:gltf\/)?([\w.]+)',\s*import\.meta\.url\s*\)\.toString\(\)/g,
				"'/draco/$1'"
			);
		}
	};
}

export default defineConfig({
	plugins: [
		dracoDefaults(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// 대부분 페이지는 빌드 때 HTML 로 프리렌더하고, 글방 · 음악감상실(DB)만 Vercel 함수로 그린다(DB 와 같은 싱가포르).
			adapter: adapter({ runtime: 'nodejs22.x', regions: ['sin1'] }),
			prerender: { handleHttpError: 'fail' }
		})
	],
	server: { fs: { allow: ['content'] } },
	// three 코어(약 650 kB, gzip 165 kB)는 3D 를 쓸 때만 동적으로 불러오는 한 덩어리라 경고 기준만 올린다.
	build: { chunkSizeWarningLimit: 700 }
});
