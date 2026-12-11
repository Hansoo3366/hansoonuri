/**
 * 사이버 공간 캐릭터(누리봇 · 고양이 · 디스켓)에 네온 홀로그램 테두리를 입힌다:
 * 시선과 비스듬한 면일수록 밝은 Fresnel 림(위쪽 시안 → 아래쪽 마젠타) + 가는 주사선.
 * 받은 모델 재질(PBR)의 발광 단계에 더하는 onBeforeCompile 패치라 그림자 · 조명은 그대로다.
 * 책상 춤판에서도 같은 모델을 쓰므로 재질을 복제해서 바꾼다.
 */
import * as THREE from 'three';

const A = new THREE.Color(0x55ffff);
const B = new THREE.Color(0xff3cf0);

type Lit = THREE.MeshStandardMaterial | THREE.MeshPhongMaterial | THREE.MeshLambertMaterial | THREE.MeshToonMaterial;

function patch(src: Lit, k: number): Lit {
	const mat = src.clone();
	mat.onBeforeCompile = (sh) => {
		sh.uniforms.uRimA = { value: A };
		sh.uniforms.uRimB = { value: B };
		sh.uniforms.uRimK = { value: k };
		sh.fragmentShader = sh.fragmentShader
			.replace('#include <common>', '#include <common>\nuniform vec3 uRimA;\nuniform vec3 uRimB;\nuniform float uRimK;')
			.replace(
				'#include <emissivemap_fragment>',
				/* glsl */ `#include <emissivemap_fragment>
				{
					vec3 rimV = normalize(vViewPosition);
					float rimF = pow(1.0 - clamp(abs(dot(normal, rimV)), 0.0, 1.0), 3.2);
					float rimS = 0.85 + 0.15 * step(0.5, fract(gl_FragCoord.y * 0.25));
					vec3 rimC = mix(uRimB, uRimA, clamp(normal.y * 0.5 + 0.5, 0.0, 1.0));
					totalEmissiveRadiance += rimC * rimF * rimS * uRimK;
				}`
			);
	};
	mat.customProgramCacheKey = () => `neon-rim-${k}`;
	return mat;
}

/** root 아래 조명 받는 재질에 림을 입힌다. skip 에 든 재질(누리봇 화면 등)은 그대로 */
export function addNeonRim(root: THREE.Object3D, k = 1.4, skip: THREE.Material[] = []): void {
	const done = new Map<THREE.Material, THREE.Material>();
	root.traverse((o) => {
		const m = o as THREE.Mesh;
		if (!m.isMesh) return;
		const swap = (mat: THREE.Material): THREE.Material => {
			if (skip.includes(mat) || !('emissive' in mat)) return mat;
			let out = done.get(mat);
			if (!out) {
				out = patch(mat as Lit, k);
				done.set(mat, out);
			}
			return out;
		};
		m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
	});
}
