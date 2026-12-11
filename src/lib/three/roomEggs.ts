/**
 * 책상 이스터에그: 소품을 누르면 반응한다(책상 전경에서만).
 * - 스탠드: 불 끄기/켜기 · 본체: TURBO 66 ↔ 33(꺼지면 LED · 커서가 느려진다)
 * - 전화기(Modem_Root): 다이얼업(본체 데이터 LED 가 빠르게 깜빡인다) · 머그컵: 들어 올려 홀짝 + 김
 * - 디스켓 더미: 맨 위 디스크가 튀어 올라 빙그르 돈다(FloppyBox_LidPivot 이 있으면 뚜껑도 연다)
 * - 키보드: 공책 위에서 사이버 공간 캐릭터 셋(받은 3D 모델)이 칩튠에 맞춰 춤춘다
 */
import * as THREE from 'three';
import { loadCyberModels, type Rigged } from './cyberModels';

export type PropKey = 'lamp' | 'turbo' | 'modem' | 'mug' | 'floppy' | 'keyboard';

const ROOTS: Record<string, PropKey> = {
	DeskLamp_Root: 'lamp',
	DesktopCase_Root: 'turbo',
	Modem_Root: 'modem',
	Mug_Root: 'mug',
	FloppyBox_Root: 'floppy',
	Keyboard_Root: 'keyboard'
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
			const base = this.mugTop.clone();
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
