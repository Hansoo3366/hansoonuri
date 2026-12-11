/**
 * 장면 1: 밤의 책상(room).
 * desk.glb(Draco + WebP)를 로컬 디코더로 불러오고, 스탠드의 따뜻한 빛 + CRT 의 파란 인광빛
 * 2점 보색 야간 조명, Screen 메시의 CRT 셰이더, 본체 LED(전원 · 데이터) 점멸, 모니터 호버 강조를 담당한다.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCrt, type CrtScreen } from './crt';
import { RoomEggs, type PropKey } from './roomEggs';

export interface Pose {
	pos: THREE.Vector3;
	look: THREE.Vector3;
	fov: number;
}

const ROOM_FOV = 35;
type LedMode = 'idle' | 'dialing' | 'online';

export class RoomScene {
	readonly scene = new THREE.Scene();
	ready = false;
	private crt: CrtScreen | null = null;
	private screenMesh: THREE.Mesh | null = null;
	private monitorMeshes: THREE.Object3D[] = [];
	private monitorMats: THREE.MeshStandardMaterial[] = [];
	private leds: {
		i: number;
		mat: THREE.MeshStandardMaterial;
		base: number;
		next: number;
		on: boolean;
	}[] = [];
	private screenLight: THREE.PointLight | null = null;
	private bulbGlow: THREE.Sprite | null = null;
	readonly screenCenter = new THREE.Vector3(0, 1.12, 0.09);
	readonly screenSize = new THREE.Vector2(0.28, 0.21);
	private screenFrontZ = 0.084;
	private hover = 0;
	private hoverTarget = 0;
	private power = 0;
	private powerTarget = 0;
	private blinkAt = 0;
	private cursorOn = true;
	ledMode: LedMode = 'idle';
	/** 소품 이스터에그 */
	eggs: RoomEggs | null = null;

	constructor(private readonly renderer: THREE.WebGLRenderer) {}

	async load(
		manager: THREE.LoadingManager,
		lite: boolean,
		onBytes?: (loaded: number, total: number) => void
	): Promise<void> {
		const draco = new DRACOLoader(manager);
		draco.setDecoderPath('/draco/');
		const loader = new GLTFLoader(manager);
		loader.setDRACOLoader(draco);
		// 한 파일이 대부분이라 바이트 단위로 알려 준다(파일 수 기준이면 0 → 100% 로 튄다)
		const gltf = await loader.loadAsync('/models/desk.glb', (e) => {
			if (e.lengthComputable) onBytes?.(e.loaded, e.total);
		});
		draco.dispose();
		this.build(gltf.scene, lite);
		this.ready = true;
	}

	private build(root: THREE.Object3D, lite: boolean): void {
		const s = this.scene;
		s.background = new THREE.Color(0x04050b);
		s.fog = new THREE.Fog(0x04050b, 3.2, 7);

		// 아주 희미한 환경 반사(유리·머그·금속에 살짝 맺히게)
		const pmrem = new THREE.PMREMGenerator(this.renderer);
		s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
		s.environmentIntensity = 0.11;
		pmrem.dispose();

		s.add(new THREE.HemisphereLight(0x27305a, 0x0b0806, 0.15));
		const moon = new THREE.DirectionalLight(0x5a6cc0, 0.1);
		moon.position.set(-2.5, 2.2, 1.5);
		s.add(moon);

		s.add(root);

		root.traverse((o) => {
			const m = o as THREE.Mesh;
			if (!m.isMesh) return;
			const name = m.name;
			const emissive =
				/LED|Bulb|LampInner|Screen|Turbo/.test(name) ||
				(m.material as THREE.MeshStandardMaterial).emissiveIntensity > 1;
			m.castShadow = !lite && !emissive && !/Room_|Wall_|Corkboard|Calendar/.test(name);
			m.receiveShadow = !emissive;
		});

		// --- Screen: CRT 셰이더 ---
		const screen = root.getObjectByName('Screen') as THREE.Mesh | undefined;
		if (screen) {
			this.crt = createCrt(this.renderer.capabilities.getMaxAnisotropy());
			screen.material = this.crt.material;
			this.screenMesh = screen;
			screen.updateWorldMatrix(true, false);
			const box = new THREE.Box3().setFromObject(screen);
			box.getCenter(this.screenCenter);
			const size = box.getSize(new THREE.Vector3());
			this.screenSize.set(size.x, size.y);
			this.screenFrontZ = box.min.z + 0.003;
		}

		// --- 모니터: 호버 강조용으로 재질을 복제 ---
		const monitor = root.getObjectByName('Monitor_Root');
		if (monitor) {
			monitor.traverse((o) => {
				const m = o as THREE.Mesh;
				if (!m.isMesh) return;
				this.monitorMeshes.push(m);
				if (m === this.screenMesh) return;
				const mat = m.material as THREE.MeshStandardMaterial;
				if (mat.isMeshStandardMaterial && /Cream|Beige|Trim|Chassis/.test(mat.name)) {
					const c = mat.clone();
					c.emissive = new THREE.Color(0x3a4a8a);
					c.emissiveIntensity = 0;
					m.material = c;
					this.monitorMats.push(c);
				}
			});
		}

		// --- 모뎀 LED(있는 것만, 이름의 번호가 역할): 개별 점멸 ---
		for (let i = 0; i < 7; i++) {
			const led = root.getObjectByName(`ModemLED_${i}`) as THREE.Mesh | undefined;
			if (!led) continue;
			const mat = (led.material as THREE.MeshStandardMaterial).clone();
			led.material = mat;
			this.leds.push({ i, mat, base: mat.emissiveIntensity, next: 0, on: true });
		}

		// --- 스탠드: 전구 위치 기준 따뜻한 스포트라이트 ---
		const bulb = root.getObjectByName('DeskLamp_Bulb');
		const bulbPos = new THREE.Vector3(-0.36, 1.11, -0.09);
		if (bulb) bulb.getWorldPosition(bulbPos);
		const lamp = new THREE.SpotLight(0xffc27a, 9, 0, 0.95, 0.65, 2);
		lamp.position.copy(bulbPos);
		lamp.target.position.set(bulbPos.x + 0.22, 0.74, bulbPos.z + 0.32);
		lamp.castShadow = !lite;
		lamp.shadow.mapSize.set(lite ? 512 : 1024, lite ? 512 : 1024);
		lamp.shadow.bias = -0.0004;
		lamp.shadow.normalBias = 0.015;
		lamp.shadow.camera.near = 0.05;
		lamp.shadow.camera.far = 3;
		s.add(lamp, lamp.target);
		// 전구 둘레로 새어 나오는 은은한 빛(벽·천장 쪽)
		const spill = new THREE.PointLight(0xffb56a, 0.35, 1.6, 2);
		spill.position.copy(bulbPos).add(new THREE.Vector3(0, 0.06, -0.02));
		s.add(spill);
		this.bulbGlow = makeGlowSprite(0xffcf8a, 0.16);
		this.bulbGlow.position.copy(bulbPos);
		s.add(this.bulbGlow);

		// --- CRT 의 파란 인광빛 ---
		const blue = new THREE.PointLight(0x3f66ff, 0.17, 1.8, 2);
		blue.position.copy(this.screenCenter).add(new THREE.Vector3(0, -0.02, 0.18));
		blue.castShadow = false;
		s.add(blue);
		this.screenLight = blue;

		this.eggs = new RoomEggs(s, root, { spot: lamp, spill, glow: this.bulbGlow }, (m) => (this.ledMode = m));
	}

	/** 책상 전경 포즈(화면비에 맞춰 거리 보정) */
	roomPose(aspect: number): Pose {
		const portrait = aspect < 0.85;
		const look = new THREE.Vector3(0, portrait ? 0.98 : 1.0, -0.04);
		const dir = new THREE.Vector3(0.28, 0.36, 1.56).normalize();
		const tanH = Math.tan(THREE.MathUtils.degToRad(ROOM_FOV / 2)) * aspect;
		const halfW = portrait ? 0.4 : 0.64;
		const d = Math.max(portrait ? 1.3 : 1.62, halfW / tanH);
		return { pos: look.clone().addScaledVector(dir, d), look, fov: ROOM_FOV };
	}

	/** 모니터 정면 줌 포즈: Screen 이 화면 높이의 80% 정도를 채운다 */
	zoomPose(aspect: number): Pose {
		const t = 2 * Math.tan(THREE.MathUtils.degToRad(ROOM_FOV / 2));
		const portrait = aspect < 0.85;
		const fillH = portrait ? 0.9 : 0.8;
		const d = Math.max(
			this.screenSize.y / (fillH * t),
			this.screenSize.x / ((portrait ? 0.98 : 0.86) * t * aspect)
		);
		const look = this.screenCenter.clone();
		return {
			pos: new THREE.Vector3(look.x, look.y, this.screenFrontZ + d),
			look,
			fov: ROOM_FOV
		};
	}

	/** 주어진 카메라에서 Screen 4개 꼭짓점이 투영되는 픽셀 사각형 */
	screenRect(cam: THREE.Camera, w: number, h: number) {
		const hx = this.screenSize.x / 2;
		const hy = this.screenSize.y / 2;
		const c = this.screenCenter;
		let x0 = Infinity,
			y0 = Infinity,
			x1 = -Infinity,
			y1 = -Infinity;
		for (const [sx, sy] of [
			[-1, -1],
			[1, -1],
			[1, 1],
			[-1, 1]
		]) {
			const v = new THREE.Vector3(c.x + sx * hx, c.y + sy * hy, this.screenFrontZ).project(cam);
			const px = (v.x * 0.5 + 0.5) * w;
			const py = (-v.y * 0.5 + 0.5) * h;
			x0 = Math.min(x0, px);
			x1 = Math.max(x1, px);
			y0 = Math.min(y0, py);
			y1 = Math.max(y1, py);
		}
		return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
	}

	pickTargets(): THREE.Object3D[] {
		return this.eggs ? [...this.monitorMeshes, ...this.eggs.pickTargets()] : this.monitorMeshes;
	}

	/** 맞은 메시 → 모니터인지, 어느 소품인지 */
	whatIs(o: THREE.Object3D): 'monitor' | PropKey | null {
		if (this.monitorMeshes.includes(o)) return 'monitor';
		return (o.userData.prop as PropKey | undefined) ?? null;
	}

	setHover(on: boolean): void {
		this.hoverTarget = on ? 1 : 0;
	}

	/** 전원 켜짐 스윕을 다시 재생 */
	powerOn(instant = false): void {
		this.power = instant ? 1 : 0;
		this.powerTarget = 1;
	}

	/** 모니터 글자를 지운 정도(0 보임 → 1 빈 화면) */
	setScreenBlank(v: number): void {
		if (this.crt) this.crt.material.uniforms.uBlank.value = Math.min(1, Math.max(0, v));
	}

	update(dt: number, t: number, cam?: THREE.Vector3): void {
		if (!this.ready) return;
		// 이스터에그(터보를 끄면 LED · 커서 시계가 느려진다)
		if (this.eggs && cam) {
			this.eggs.update(dt, cam);
			t = this.eggs.clock;
		}
		// 전원 스윕 & 호버
		if (this.power < this.powerTarget) this.power = Math.min(1, this.power + dt / 1.1);
		this.hover += (this.hoverTarget - this.hover) * Math.min(1, dt * 10);
		if (this.crt) {
			const u = this.crt.material.uniforms;
			u.uTime.value = t;
			u.uPower.value = this.power;
			u.uHover.value = this.hover;
			if (t - this.blinkAt > 0.53) {
				this.blinkAt = t;
				this.cursorOn = !this.cursorOn;
				this.crt.redraw(this.cursorOn);
			}
		}
		for (const m of this.monitorMats) m.emissiveIntensity = this.hover * 0.22;

		// CRT 빛의 미세한 일렁임(화면 밝기와 연동)
		if (this.screenLight)
			this.screenLight.intensity =
				(0.17 + 0.012 * Math.sin(t * 7.3) + 0.007 * Math.sin(t * 23.1) + this.hover * 0.06) *
				(0.15 + 0.85 * this.power);
		if (this.bulbGlow) this.bulbGlow.material.opacity = 0.75 + 0.03 * Math.sin(t * 2.1);

		// 모뎀 LED: 0=MR(전원) 상시, 1=TR 상시, 2=SD, 3=RD, 4=OH, 5=CD, 6=AA
		const busy = this.ledMode !== 'idle';
		this.leds.forEach((l) => {
			const i = l.i;
			let on: boolean;
			if (i <= 1) on = true;
			else if (i === 4) on = this.ledMode === 'dialing' || this.ledMode === 'online';
			else if (i === 5) on = this.ledMode === 'online';
			else if (i === 6) on = !busy;
			else {
				if (t >= l.next) {
					l.on = !l.on;
					const rate = busy ? 0.03 + Math.random() * 0.07 : 0.15 + Math.random() * 1.4;
					l.next = t + (l.on ? rate * 0.6 : rate);
				}
				on = l.on;
			}
			l.mat.emissiveIntensity = on ? l.base : 0.04;
		});
	}

	dispose(): void {
		this.scene.traverse((o) => {
			const m = o as THREE.Mesh;
			if (m.isMesh) {
				m.geometry.dispose();
				const mats = Array.isArray(m.material) ? m.material : [m.material];
				mats.forEach((x) => x.dispose());
			}
		});
	}
}

/** 전구·LED 주변 은은한 후광(가산 합성 스프라이트) */
function makeGlowSprite(color: number, size: number): THREE.Sprite {
	const cv = document.createElement('canvas');
	cv.width = cv.height = 64;
	const g = cv.getContext('2d')!;
	const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
	grd.addColorStop(0, 'rgba(255,255,255,0.9)');
	grd.addColorStop(0.25, 'rgba(255,255,255,0.35)');
	grd.addColorStop(1, 'rgba(255,255,255,0)');
	g.fillStyle = grd;
	g.fillRect(0, 0, 64, 64);
	const tex = new THREE.CanvasTexture(cv);
	const mat = new THREE.SpriteMaterial({
		map: tex,
		color,
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		opacity: 0.75
	});
	const s = new THREE.Sprite(mat);
	s.scale.set(size, size, 1);
	return s;
}
