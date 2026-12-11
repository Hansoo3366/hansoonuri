/**
 * 사이버 공간 캐릭터 · 건물 모델(static/models/cyber.glb, scripts/build_cyber.py 가 만든다).
 * 누리봇(TV 머리 로봇) · 고양이 · 떠돌이 디스켓 · 비밀 CD · 밤의 빌딩 13채.
 * 사이버 공간과 책상 위 춤판이 함께 쓰므로 한 번만 불러 복제해 쓴다.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export interface Rigged {
	root: THREE.Object3D;
	mixer: THREE.AnimationMixer;
	walk: THREE.AnimationAction;
}

export interface GuideModel extends Rigged {
	/** TV 화면(얼굴을 그려 넣는다) */
	screen: THREE.MeshStandardMaterial | null;
}

export interface CyberModels {
	guide(): GuideModel;
	cat(): Rigged;
	floppy(): THREE.Object3D;
	disc(): THREE.Object3D;
	/** 키 1, 바닥 가운데가 원점인 빌딩 메시들 */
	buildings: THREE.Mesh[];
}

let loading: Promise<CyberModels> | null = null;

export function loadCyberModels(): Promise<CyberModels> {
	loading ??= load();
	return loading;
}

async function load(): Promise<CyberModels> {
	const draco = new DRACOLoader();
	draco.setDecoderPath('/draco/');
	const loader = new GLTFLoader();
	loader.setDRACOLoader(draco);
	const gltf = await loader.loadAsync('/models/cyber.glb');
	draco.dispose();
	const src = gltf.scene;
	src.updateMatrixWorld(true);
	src.traverse((o) => {
		const m = o as THREE.Mesh;
		if (m.isMesh) m.frustumCulled = !(m as THREE.SkinnedMesh).isSkinnedMesh;
	});
	const clip = (name: string) => gltf.animations.find((a) => a.name === name);
	const node = (name: string) => {
		const n = src.getObjectByName(name);
		if (!n) throw new Error(`cyber.glb: ${name} 없음`);
		return n;
	};

	const rig = (name: string, clipName: string): Rigged => {
		const root = cloneSkinned(node(name));
		root.position.set(0, 0, 0);
		const mixer = new THREE.AnimationMixer(root);
		const c = clip(clipName);
		const walk = mixer.clipAction(c ?? new THREE.AnimationClip(clipName, 0, []));
		walk.play();
		return { root, mixer, walk };
	};

	const buildings: THREE.Mesh[] = [];
	src.traverse((o) => {
		if ((o as THREE.Mesh).isMesh && /^Bldg_\d+/.test(o.name)) buildings.push(o as THREE.Mesh);
	});
	buildings.sort((a, b) => a.name.localeCompare(b.name));
	for (const b of buildings) b.geometry.computeBoundingBox();

	return {
		guide() {
			const r = rig('Guide_Root', 'Guide_Walk');
			let screen: THREE.MeshStandardMaterial | null = null;
			r.root.traverse((o) => {
				const m = o as THREE.Mesh;
				if (!m.isMesh) return;
				const mat = m.material as THREE.MeshStandardMaterial;
				if (mat.name === 'Guide_Screen') {
					// 복제본마다 얼굴을 따로 그릴 수 있게 재질을 나눈다
					if (!screen) {
						screen = mat.clone();
						screen.color.set(0xffffff);
						screen.emissive.set(0xffffff);
						screen.emissiveIntensity = 1.5;
						screen.map = screen.emissiveMap = guideFace(true);
						screen.toneMapped = false;
					}
					m.material = screen;
				}
			});
			return { ...r, screen };
		},
		cat: () => rig('Cat_Root', 'Cat_Walk'),
		floppy: () => {
			const o = node('Floppy_Root').clone(true);
			o.position.set(0, 0, 0);
			return o;
		},
		disc: () => {
			const o = node('Disc_Root').clone(true);
			o.position.set(0, 0, 0);
			// 톤매핑 없는 사이버 공간에서 금속 반사가 하얗게 타지 않게
			o.traverse((x) => {
				const mesh = x as THREE.Mesh;
				if (!mesh.isMesh) return;
				// 복제본끼리 재질을 나눠 두 번 어두워지지 않게
				const mm = (mesh.material as THREE.MeshStandardMaterial).clone();
				mesh.material = mm;
				if ('envMapIntensity' in mm) {
					mm.envMapIntensity = 0.35;
					mm.color.multiplyScalar(0.75);
				}
			});
			return o;
		},
		buildings
	};
}

/** 누리봇 TV 화면의 얼굴: 초록 인광 바탕 + 주사선 + 픽셀 눈 · 입 */
export function guideFace(open: boolean): THREE.CanvasTexture {
	const cv = document.createElement('canvas');
	cv.width = cv.height = 128;
	const c = cv.getContext('2d')!;
	c.fillStyle = '#04260a';
	c.fillRect(0, 0, 128, 128);
	c.fillStyle = '#9dff7a';
	if (open) {
		c.fillRect(34, 38, 16, 26);
		c.fillRect(78, 38, 16, 26);
	} else {
		c.fillRect(32, 54, 20, 6);
		c.fillRect(76, 54, 20, 6);
	}
	c.fillRect(46, 84, 36, 6);
	c.fillRect(40, 78, 6, 6);
	c.fillRect(82, 78, 6, 6);
	c.fillStyle = 'rgba(0,0,0,0.35)';
	for (let y = 0; y < 128; y += 4) c.fillRect(0, y, 128, 2);
	const tex = new THREE.CanvasTexture(cv);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.magFilter = THREE.NearestFilter;
	return tex;
}
