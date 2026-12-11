/**
 * 책상 이스터에그: 소품을 누르면 반응한다(책상 전경에서만).
 * - 스탠드: 불 끄기/켜기 · 본체: TURBO 66 ↔ 33(꺼지면 LED · 커서가 느려진다)
 * - 전화기(Modem_Root): 다이얼업(본체 데이터 LED 가 빠르게 깜빡인다) · 머그컵: 들어 올려 홀짝 + 김
 * - 디스켓 더미: 맨 위 디스크가 튀어 올라 빙그르 돈다(FloppyBox_LidPivot 이 있으면 뚜껑도 연다)
 * - 키보드: 공책 위에서 사이버 공간 캐릭터 셋(받은 3D 모델)이 칩튠에 맞춰 춤춘다
 * - 카세트: 재생 버튼을 누르듯 꾹 → 음악감상실로
 * 늘 도는 것: 자명종 바늘(보는 사람의 지금 시각) · 스탠드 불빛 속 먼지 · 철 소품(12월 성탄 · 1월 새해)
 */
import * as THREE from 'three';
import { loadCyberModels, type Rigged } from './cyberModels';

export type PropKey = 'lamp' | 'turbo' | 'modem' | 'mug' | 'floppy' | 'keyboard' | 'cassette';
export type Season = 'xmas' | 'newyear' | null;

/** 지금 달의 철: 12월 성탄 · 1월 새해. ?season=xmas|newyear|off 로 미리 볼 수 있다 */
export function currentSeason(now = new Date()): Season {
	const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('season') : null;
	if (q === 'xmas' || q === 'newyear') return q;
	if (q === 'off') return null;
	const m = now.getMonth();
	return m === 11 ? 'xmas' : m === 0 ? 'newyear' : null;
}

const DUST = 36;
const XMAS_COLORS = [0xff3030, 0x30ff60, 0xffc030];

const ROOTS: Record<string, PropKey> = {
	DeskLamp_Root: 'lamp',
	DesktopCase_Root: 'turbo',
	Modem_Root: 'modem',
	Mug_Root: 'mug',
	FloppyBox_Root: 'floppy',
	Keyboard_Root: 'keyboard',
	Cassette_Root: 'cassette'
};

/** 춤판 길이(초): synth.party 의 8마디 @128BPM 과 같다 */
export const PARTY_SEC = (32 * 60) / 128;
const SPB = 60 / 128;

export interface LampRig {
	spot: THREE.SpotLight;
	spill: THREE.PointLight;
	glow: THREE.Sprite | null;
}

interface Anim {
	t: number;
	dur: number;
}

/** obj 를 world 좌표 point 에 놓인 새 피벗 그룹 아래로 옮긴다(보이는 위치는 그대로) */
function pivotAt(obj: THREE.Object3D, point: THREE.Vector3): THREE.Group {
	const parent = obj.parent!;
	const g = new THREE.Group();
	parent.updateWorldMatrix(true, false);
	g.position.copy(parent.worldToLocal(point.clone()));
	parent.add(g);
	g.updateWorldMatrix(true, false);
	g.attach(obj);
	return g;
}

const bump = (k: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, k)));
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

function turboTexture(text: string): THREE.CanvasTexture {
	const cv = document.createElement('canvas');
	cv.width = 64;
	cv.height = 32;
	const c = cv.getContext('2d')!;
	c.fillStyle = '#140202';
	c.fillRect(0, 0, 64, 32);
	// 7세그먼트 숫자
	const SEG: Record<string, string> = { '6': 'afgedc', '3': 'abgcd' };
	const seg = (x: number, s: string) => {
		c.fillStyle = '#ff3b1f';
		const w = 20;
		const h = 24;
		const y = 4;
		const t = 3;
		const R: Record<string, [number, number, number, number]> = {
			a: [x + t, y, w - 2 * t, t],
			b: [x + w - t, y + t, t, h / 2 - t],
			c: [x + w - t, y + h / 2, t, h / 2 - t],
			d: [x + t, y + h - t, w - 2 * t, t],
			e: [x, y + h / 2, t, h / 2 - t],
			f: [x, y + t, t, h / 2 - t],
			g: [x + t, y + h / 2 - t / 2, w - 2 * t, t]
		};
		for (const k of s) c.fillRect(...R[k]);
	};
	seg(8, SEG[text[0]]);
	seg(36, SEG[text[1]]);
	const tex = new THREE.CanvasTexture(cv);
	tex.flipY = false;
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

export class RoomEggs {
	private targets: THREE.Mesh[] = [];
	private lampOn = true;
	private lampK = 1;
	private bulbMats: { m: THREE.MeshStandardMaterial; base: number }[] = [];
	private turbo = true;
	private turboMat: THREE.MeshStandardMaterial | null = null;
	private tex66: THREE.CanvasTexture | null = null;
	private tex33: THREE.CanvasTexture | null = null;
	/** 터보가 꺼지면 LED · 커서 시계가 느려진다 */
	clock = 0;
	private modemT = -1;
	private mug: THREE.Group | null = null;
	private mugY0 = 0;
	private diskY0 = 0;
	private mugAnim: Anim | null = null;
	private steam: { s: THREE.Sprite; t: number }[] = [];
	private steamOn = 0;
	private mugTop = new THREE.Vector3();
	private steamBase = new THREE.Vector3();
	private lid: THREE.Object3D | null = null;
	private lidRot = 0;
	private disk: THREE.Group | null = null;
	private diskAnim: Anim | null = null;
	private dancers: { obj: THREE.Object3D; x: number; z: number; ph: number }[] = [];
	private rigs: Rigged[] = [];
	private castLoaded = false;
	private stage = new THREE.Group();
	private disco: THREE.PointLight;
	private partyT = -1;
	private cassette: THREE.Group | null = null;
	private cassetteY0 = 0;
	private tapeAnim: Anim | null = null;
	private hands: { g: THREE.Group; axis: THREE.Vector3; rest: number; kind: 'h' | 'm' | 's' }[] = [];
	private dust: THREE.Points | null = null;
	private dustSeed: Float32Array = new Float32Array(0);
	private dustFrom = new THREE.Vector3();
	private dustDir = new THREE.Vector3();
	private dustU = new THREE.Vector3();
	private dustV = new THREE.Vector3();
	private dustLen = 0;
	private dustT = 0;
	private xmasBulbs: THREE.MeshStandardMaterial[] = [];
	readonly season: Season;

	constructor(
		scene: THREE.Scene,
		root: THREE.Object3D,
		private readonly lamp: LampRig,
		private readonly setLed: (mode: 'idle' | 'dialing' | 'online') => void
	) {
		// 누를 수 있는 메시
		for (const [name, key] of Object.entries(ROOTS)) {
			root.getObjectByName(name)?.traverse((o) => {
				const m = o as THREE.Mesh;
				if (!m.isMesh) return;
				m.userData.prop = key;
				this.targets.push(m);
			});
		}

		// 스탠드 발광 재질(전구 · 갓 안쪽)
		root.getObjectByName('DeskLamp_Root')?.traverse((o) => {
			const m = o as THREE.Mesh;
			if (!m.isMesh) return;
			const mat = m.material as THREE.MeshStandardMaterial;
			if (!mat.isMeshStandardMaterial || !(mat.emissiveIntensity > 0) || mat.emissive.getHex() === 0) return;
			const c = mat.clone();
			m.material = c;
			this.bulbMats.push({ m: c, base: c.emissiveIntensity });
		});

		// TURBO 표시창
		const disp = root.getObjectByName('Case_TurboDisplay') as THREE.Mesh | undefined;
		if (disp) {
			const mat = (disp.material as THREE.MeshStandardMaterial).clone();
			disp.material = mat;
			this.turboMat = mat;
			this.tex66 = turboTexture('66');
			this.tex33 = turboTexture('33');
			// 숫자만 빛나게: 바탕색 · 발광 모두 텍스처를 따른다
			mat.color.set(0xffffff);
			mat.emissive.set(0xffffff);
			mat.emissiveIntensity = 1.2;
			mat.map = mat.emissiveMap = this.tex66;
		}

		// 머그컵: 바닥 가운데를 축으로
		const mug = root.getObjectByName('Mug_Root');
		if (mug) {
			const box = new THREE.Box3().setFromObject(mug);
			const c = box.getCenter(new THREE.Vector3());
			this.mugTop.set(c.x + 0.01, box.max.y, c.z);
			this.mug = pivotAt(mug, new THREE.Vector3(c.x, box.min.y, c.z));
			this.mugY0 = this.mug.position.y;
		}
		const soft = softTexture();
		for (let i = 0; i < 7; i++) {
			const s = new THREE.Sprite(
				new THREE.SpriteMaterial({ map: soft, color: 0xd8d0c8, transparent: true, opacity: 0, depthWrite: false })
			);
			s.visible = false;
			scene.add(s);
			this.steam.push({ s, t: i / 7 });
		}

		// 디스켓 더미: (있으면) 뚜껑 경첩 · 맨 위 디스크
		this.lid = root.getObjectByName('FloppyBox_LidPivot') ?? null;
		if (this.lid) this.lidRot = this.lid.rotation.x;
		const d = root.getObjectByName('FloppyInBox_2');
		if (d) {
			const box = new THREE.Box3().setFromObject(d);
			this.disk = pivotAt(d, box.getCenter(new THREE.Vector3()));
			this.diskY0 = this.disk.position.y;
		}

		// 춤판: 공책 위 (공책 윗면 y≈0.75)
		const nb = root.getObjectByName('Notebook_Root');
		const nbBox = nb ? new THREE.Box3().setFromObject(nb) : new THREE.Box3(new THREE.Vector3(0.46, 0.74, -0.05), new THREE.Vector3(0.63, 0.75, 0.16));
		const cx = (nbBox.min.x + nbBox.max.x) / 2;
		const cz = (nbBox.min.z + nbBox.max.z) / 2;
		this.stage.position.set(0, nbBox.max.y, 0);
		this.stage.visible = false;
		scene.add(this.stage);
		// 사이버 공간 캐릭터(받은 모델)를 아주 작게. 모델은 처음 춤판을 열 때 불러 채운다
		const cast: [number, number, number][] = [
			[cx - 0.058, cz + 0.035, 0.065],
			[cx, cz - 0.02, 0.068],
			[cx + 0.058, cz + 0.035, 0.06]
		];
		cast.forEach(([x, z, k], i) => {
			const obj = new THREE.Group();
			obj.userData.k = k;
			this.stage.add(obj);
			this.dancers.push({ obj, x, z, ph: i });
		});
		this.disco = new THREE.PointLight(0xff3cf0, 0, 0.55, 2);
		this.disco.position.set(cx, nbBox.max.y + 0.22, cz + 0.08);
		scene.add(this.disco);

		// 카세트: 바닥 가운데를 축으로(눌리면 살짝 꾹)
		const cas = root.getObjectByName('Cassette_Root');
		if (cas) {
			const box = new THREE.Box3().setFromObject(cas);
			const c = box.getCenter(new THREE.Vector3());
			this.cassette = pivotAt(cas, new THREE.Vector3(c.x, box.min.y, c.z));
			this.cassetteY0 = this.cassette.position.y;
		}

		this.setupClock(root);
		this.setupDust(scene, softTexture());
		this.season = currentSeason();
		this.setupSeason(root);
	}

	/** 바늘마다 축(Clock_Center → Clock_Front)에 피벗을 달고, 굽던 때의 각도(extras.rest)를 기억한다 */
	private setupClock(root: THREE.Object3D): void {
		const c = root.getObjectByName('Clock_Center');
		const f = root.getObjectByName('Clock_Front');
		if (!c || !f) return;
		root.updateWorldMatrix(true, true);
		const cw = c.getWorldPosition(new THREE.Vector3());
		const axisW = f.getWorldPosition(new THREE.Vector3()).sub(cw).normalize();
		const kinds: [string, 'h' | 'm' | 's'][] = [['houd_hand', 'h'], ['minute_hand', 'm'], ['second_hand', 's']];
		for (const [name, kind] of kinds) {
			const hand = root.getObjectByName(name);
			const rest: unknown = hand?.userData.rest;
			if (!hand || typeof rest !== 'number') continue;
			const g = pivotAt(hand, cw);
			// 세계 축 → 피벗 부모 좌표
			const q = g.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
			this.hands.push({ g, axis: axisW.clone().applyQuaternion(q), rest, kind });
		}
	}

	/** 스탠드 불빛 원뿔 속을 떠도는 먼지(불을 끄면 사라진다) */
	private setupDust(scene: THREE.Scene, tex: THREE.Texture): void {
		const { spot } = this.lamp;
		this.dustFrom.copy(spot.position);
		const to = spot.target.position;
		this.dustDir.subVectors(to, this.dustFrom);
		this.dustLen = this.dustDir.length();
		this.dustDir.normalize();
		this.dustU.set(0, 1, 0).cross(this.dustDir).normalize();
		this.dustV.crossVectors(this.dustDir, this.dustU).normalize();
		// 알갱이마다 [축 위치, 각, 반지름 비율, 위상]
		this.dustSeed = new Float32Array(DUST * 4);
		for (let i = 0; i < DUST; i++) {
			this.dustSeed[i * 4] = 0.18 + Math.random() * 0.7;
			this.dustSeed[i * 4 + 1] = Math.random() * Math.PI * 2;
			this.dustSeed[i * 4 + 2] = Math.sqrt(Math.random()) * 0.55;
			this.dustSeed[i * 4 + 3] = Math.random() * 100;
		}
		const geo = new THREE.BufferGeometry();
		geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
		const mat = new THREE.PointsMaterial({
			map: tex,
			color: 0xffe2b0,
			size: 0.0065,
			transparent: true,
			opacity: 0.5,
			depthWrite: false,
			blending: THREE.AdditiveBlending
		});
		this.dust = new THREE.Points(geo, mat);
		this.dust.frustumCulled = false;
		scene.add(this.dust);
	}

	/** 철 소품: 달에 맞는 묶음만 보이고, 1월엔 달력을 넘긴다 */
	private setupSeason(root: THREE.Object3D): void {
		const xmas = root.getObjectByName('Season_Xmas');
		const ny = root.getObjectByName('Season_NewYear');
		const dec = root.getObjectByName('Calendar_Sheet');
		const jan = root.getObjectByName('Calendar_Sheet_Jan');
		if (xmas) xmas.visible = this.season === 'xmas';
		if (ny) ny.visible = this.season === 'newyear';
		if (dec) dec.visible = this.season !== 'newyear';
		if (jan) jan.visible = this.season === 'newyear';
		if (this.season !== 'xmas' || !xmas) return;
		xmas.traverse((o) => {
			const m = o as THREE.Mesh;
			if (!m.isMesh || !m.name.startsWith('XmasBulb_')) return;
			const mat = (m.material as THREE.MeshStandardMaterial).clone();
			m.material = mat;
			// 받은 모델의 전구는 다 흰색이라 묶음마다 옛 꼬마전구 색을 입힌다
			const col = XMAS_COLORS[this.xmasBulbs.length % XMAS_COLORS.length];
			mat.color.setHex(col);
			mat.emissive.setHex(col);
			mat.userData.base = Math.max(2, mat.emissiveIntensity);
			this.xmasBulbs.push(mat);
		});
	}

	/** 장면에 늘 붙어 있지 않은 캔버스 텍스처(TURBO 66/33 중 꺼진 쪽 등): dispose 때 같이 해제 */
	textures(): (THREE.Texture | null)[] {
		return [this.tex66, this.tex33];
	}

	pickTargets(): THREE.Object3D[] {
		return this.targets;
	}

	get partying(): boolean {
		return this.partyT >= 0;
	}

	/** 누른 소품에 반응한다. 실제로 반응했으면 true */
	poke(key: PropKey): boolean {
		switch (key) {
			case 'lamp':
				this.lampOn = !this.lampOn;
				return true;
			case 'turbo':
				this.turbo = !this.turbo;
				return true;
			case 'modem':
				if (this.modemT >= 0) return false;
				this.modemT = 0;
				this.setLed('dialing');
				return true;
			case 'mug':
				if (this.mugAnim) return false;
				this.mugAnim = { t: 0, dur: 1.9 };
				this.steamOn = 3.5;
				return true;
			case 'floppy':
				if (this.diskAnim) return false;
				this.diskAnim = { t: 0, dur: 2.2 };
				return true;
			case 'keyboard':
				// 춤추는 중에 다시 누르면 멈춘다
				if (this.partyT >= 0) {
					this.stopParty();
					return true;
				}
				this.partyT = 0;
				this.stage.visible = true;
				this.fillCast();
				return true;
			case 'cassette':
				if (this.tapeAnim) return false;
				this.tapeAnim = { t: 0, dur: 0.5 };
				return true;
		}
	}

	private fillCast(): void {
		if (this.castLoaded) return;
		this.castLoaded = true;
		loadCyberModels()
			.then((m) => {
				const cat = m.cat();
				const guide = m.guide();
				if (guide.screen) {
					guide.screen.emissiveIntensity = 2;
				}
				const parts = [cat.root, guide.root, m.floppy()];
				parts.forEach((o, i) => {
					const d = this.dancers[i].obj;
					// 내부 단위 1 → 공책 위 크기(사이버 공간보다 훨씬 작게)
					const inner = new THREE.Group();
					inner.scale.setScalar(d.userData.k as number);
					inner.add(o);
					d.add(inner);
				});
				this.rigs = [cat, guide];
			})
			.catch(() => {
				this.castLoaded = false;
			});
	}

	/** 춤판을 끝낸다(캐릭터가 쏙 들어간다) */
	stopParty(): void {
		if (this.partyT >= 0) this.partyT = Math.max(this.partyT, PARTY_SEC - 0.4);
	}

	get turboOn(): boolean {
		return this.turbo;
	}

	/** 책상을 떠날 때: 진행 중인 움직임을 끝 상태로 */
	settle(): void {
		if (this.modemT >= 0) {
			this.modemT = -1;
			this.setLed('idle');
		}
		this.mugAnim = this.mugAnim ? { t: 1e9, dur: 1 } : null;
		this.diskAnim = this.diskAnim ? { t: 1e9, dur: 1 } : null;
		this.tapeAnim = this.tapeAnim ? { t: 1e9, dur: 1 } : null;
		this.steamOn = 0;
		this.partyT = this.partyT >= 0 ? PARTY_SEC : -1;
		this.update(0, new THREE.Vector3());
	}

	update(dt: number, cam: THREE.Vector3): void {
		this.clock += dt * (this.turbo ? 1 : 0.3);

		// 스탠드
		this.lampK += ((this.lampOn ? 1 : 0) - this.lampK) * Math.min(1, dt * 14);
		const k = this.lampK;
		this.lamp.spot.intensity = 9 * k;
		this.lamp.spill.intensity = 0.35 * k;
		if (this.lamp.glow) this.lamp.glow.visible = k > 0.02;
		for (const b of this.bulbMats) b.m.emissiveIntensity = b.base * (0.03 + 0.97 * k);

		// TURBO 표시창
		if (this.turboMat) {
			const want = this.turbo ? this.tex66 : this.tex33;
			if (this.turboMat.map !== want) {
				this.turboMat.map = this.turboMat.emissiveMap = want;
				this.turboMat.needsUpdate = true;
			}
		}

		// 모뎀: 다이얼 2.7초 → 연결 1.3초 → 대기
		if (this.modemT >= 0) {
			const before = this.modemT;
			this.modemT += dt;
			if (before < 2.7 && this.modemT >= 2.7) this.setLed('online');
			if (this.modemT >= 4) {
				this.modemT = -1;
				this.setLed('idle');
			}
		}

		// 머그컵: 들어 올려 기울였다 내려놓기
		if (this.mug && this.mugAnim) {
			const a = this.mugAnim;
			a.t += dt;
			const p = Math.min(1, a.t / a.dur);
			const lift = smooth(0, 0.25, p) * (1 - smooth(0.75, 1, p));
			const tilt = smooth(0.25, 0.42, p) * (1 - smooth(0.62, 0.78, p));
			this.mug.position.y = this.mugY0 + lift * 0.07;
			this.mug.rotation.x = tilt * 0.5;
			if (p >= 1) {
				this.mug.position.y = this.mugY0;
				this.mug.rotation.x = 0;
				this.mugAnim = null;
			}
		}
		// 김: 컵 위에서 피어오른다
		this.steamOn = Math.max(0, this.steamOn - dt);
		const steamK = Math.min(1, this.steamOn / 0.8);
		for (const st of this.steam) {
			st.t = (st.t + dt * 0.45) % 1;
			const s = st.s;
			s.visible = steamK > 0.01;
			if (!s.visible) continue;
			const base = this.steamBase.copy(this.mugTop);
			if (this.mug) base.y += this.mug.position.y - this.mugY0;
			s.position.set(base.x + Math.sin(st.t * 9 + st.t * 3) * 0.012, base.y + st.t * 0.13, base.z);
			const sz = 0.02 + st.t * 0.05;
			s.scale.set(sz, sz, 1);
			s.material.opacity = 0.32 * steamK * bump(st.t);
		}

		// 플로피: 뚜껑 열고 → 디스크 쑥 → 빙그르 → 제자리 → 뚜껑 닫기
		if (this.diskAnim) {
			const a = this.diskAnim;
			a.t += dt;
			const p = Math.min(1, a.t / a.dur);
			const open = smooth(0, 0.18, p) * (1 - smooth(0.85, 1, p));
			if (this.lid) this.lid.rotation.x = this.lidRot - open * 1.15;
			const up = smooth(0.15, 0.35, p) * (1 - smooth(0.68, 0.86, p));
			if (this.disk) {
				this.disk.position.y = this.diskY0 + up * 0.085;
				this.disk.rotation.y = smooth(0.35, 0.68, p) * Math.PI * 2;
			}
			if (p >= 1) this.diskAnim = null;
		}

		// 카세트: 꾹 눌렀다 놓기
		if (this.cassette && this.tapeAnim) {
			const a = this.tapeAnim;
			a.t += dt;
			const p = Math.min(1, a.t / a.dur);
			const press = bump(p / 0.45) * (p < 0.45 ? 1 : 0);
			this.cassette.position.y = this.cassetteY0 - press * 0.004;
			this.cassette.scale.set(1 + press * 0.04, 1 - press * 0.08, 1 + press * 0.04);
			if (p >= 1) {
				this.cassette.position.y = this.cassetteY0;
				this.cassette.scale.set(1, 1, 1);
				this.tapeAnim = null;
			}
		}

		this.tickClock();
		this.tickDust(dt, k);
		if (this.xmasBulbs.length) {
			// 색 묶음마다 번갈아 깜빡(느린 트윙클)
			const t = performance.now() / 1000;
			this.xmasBulbs.forEach((m, i) => {
				const on = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.6 + i * 2.1));
				m.emissiveIntensity = (m.userData.base as number) * on;
			});
		}

		// 춤판
		if (this.partyT >= 0) {
			this.partyT += dt;
			const t = this.partyT;
			const pop = smooth(0, 0.35, t) * (1 - smooth(PARTY_SEC - 0.4, PARTY_SEC, t));
			const beat = t / SPB;
			const bar = Math.floor(beat / 4);
			const ph = beat % 1;
			for (const d of this.dancers) {
				const o = d.obj;
				o.scale.setScalar(Math.max(0.001, pop));
				const face = Math.atan2(cam.x - (d.x), cam.z - (d.z));
				let x = d.x;
				let y = Math.abs(Math.sin(Math.PI * beat)) * 0.012;
				let ry = face;
				let rz = 0;
				if (bar % 4 === 0 || bar % 4 === 3) {
					// 말 타듯 깡총 + 좌우 스텝
					x += Math.sin(Math.PI * beat * 0.5 + d.ph) * 0.006;
					rz = Math.sin(Math.PI * beat) * 0.18;
				} else if (bar % 4 === 1) {
					// 한 바퀴씩 돌기(차례로)
					const sp = smooth(0, 1, ((beat % 4) - d.ph) / 1.5);
					ry = face + sp * Math.PI * 2;
				} else {
					// 파도타기 점프
					const w = (beat + d.ph * 0.33) % 1;
					y = bump(w) * 0.03;
				}
				o.position.set(x, y + (1 - pop) * -0.01, d.z);
				o.rotation.set(0, ry, rz);
			}
			for (const r of this.rigs) r.mixer.update(dt * 1.4);
			this.disco.intensity = 0.28 * pop * (0.6 + 0.4 * (1 - ph));
			this.disco.color.setHex(Math.floor(beat) % 2 ? 0x40f0ff : 0xff3cf0);
			if (t >= PARTY_SEC) {
				this.partyT = -1;
				this.stage.visible = false;
				this.disco.intensity = 0;
			}
		}
	}

	/** 바늘을 지금 시각으로(초침은 1초마다 똑딱) */
	private tickClock(): void {
		if (!this.hands.length) return;
		const d = new Date();
		const sec = d.getSeconds();
		const min = d.getMinutes() + sec / 60;
		const hr = (d.getHours() % 12) + min / 60;
		const TAU = Math.PI * 2;
		for (const h of this.hands) {
			const want = h.kind === 'h' ? (hr / 12) * TAU : h.kind === 'm' ? (min / 60) * TAU : (sec / 60) * TAU;
			// 앞에서 볼 때 시계 방향 = 바깥(관람자) 축 기준 음의 회전
			h.g.quaternion.setFromAxisAngle(h.axis, -(want - h.rest));
		}
	}

	private tickDust(dt: number, lampK: number): void {
		const pts = this.dust;
		if (!pts) return;
		const mat = pts.material as THREE.PointsMaterial;
		mat.opacity = 0.75 * lampK;
		pts.visible = lampK > 0.02;
		if (!pts.visible) return;
		this.dustT += dt;
		const t = this.dustT;
		const pos = pts.geometry.attributes.position as THREE.BufferAttribute;
		const arr = pos.array as Float32Array;
		const sd = this.dustSeed;
		const tan = Math.tan(this.lamp.spot.angle);
		for (let i = 0; i < DUST; i++) {
			const ph = sd[i * 4 + 3];
			// 축을 따라 아주 천천히 오르내리며, 각도 · 반지름도 살랑
			const a = sd[i * 4] + Math.sin(t * 0.07 + ph) * 0.06;
			const along = a * this.dustLen;
			const ang = sd[i * 4 + 1] + t * 0.05 + Math.sin(t * 0.3 + ph) * 0.3;
			const r = along * tan * sd[i * 4 + 2] * (0.9 + 0.1 * Math.sin(t * 0.5 + ph));
			const cu = Math.cos(ang) * r;
			const cv = Math.sin(ang) * r;
			arr[i * 3] = this.dustFrom.x + this.dustDir.x * along + this.dustU.x * cu + this.dustV.x * cv;
			arr[i * 3 + 1] = this.dustFrom.y + this.dustDir.y * along + this.dustU.y * cu + this.dustV.y * cv;
			arr[i * 3 + 2] = this.dustFrom.z + this.dustDir.z * along + this.dustU.z * cu + this.dustV.z * cv;
		}
		pos.needsUpdate = true;
	}
}

function softTexture(): THREE.CanvasTexture {
	const cv = document.createElement('canvas');
	cv.width = cv.height = 32;
	const g = cv.getContext('2d')!;
	const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
	grd.addColorStop(0, 'rgba(255,255,255,1)');
	grd.addColorStop(1, 'rgba(255,255,255,0)');
	g.fillStyle = grd;
	g.fillRect(0, 0, 32, 32);
	return new THREE.CanvasTexture(cv);
}
