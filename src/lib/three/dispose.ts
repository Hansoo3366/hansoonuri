/**
 * 장면을 버릴 때 GPU 자원을 빠짐없이 해제한다:
 * 메시 · 점 · 선 · 스프라이트의 지오메트리와 재질, 재질에 물린 모든 텍스처(map · emissiveMap … · ShaderMaterial uniform),
 * 그리고 scene.environment(PMREM) · scene.background 텍스처.
 * 같은 자원을 여러 오브젝트가 나눠 써도 한 번만 해제한다.
 */
import * as THREE from 'three';

interface Disposable {
	dispose(): void;
}

function texturesOf(mat: THREE.Material): Disposable[] {
	const out: Disposable[] = [];
	for (const v of Object.values(mat)) if (v instanceof THREE.Texture) out.push(v);
	const u = (mat as THREE.ShaderMaterial).uniforms;
	if (u) for (const { value } of Object.values(u)) if (value instanceof THREE.Texture) out.push(value);
	return out;
}

export function disposeScene(scene: THREE.Scene, extra: (THREE.Texture | null | undefined)[] = []): void {
	const done = new Set<{ dispose(): void }>();
	const free = (x: { dispose(): void } | null | undefined) => {
		if (!x || done.has(x)) return;
		done.add(x);
		x.dispose();
	};
	scene.traverse((o) => {
		const m = o as THREE.Mesh;
		if (m.geometry) free(m.geometry);
		const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
		for (const mat of mats) {
			texturesOf(mat).forEach(free);
			free(mat);
		}
	});
	if (scene.environment) free(scene.environment);
	if (scene.background instanceof THREE.Texture) free(scene.background);
	extra.forEach(free);
	scene.environment = null;
}
