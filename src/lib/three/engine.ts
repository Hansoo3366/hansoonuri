/**
 * 3D 엔진: 렌더러 · 카메라 · 렌더 루프 · 카메라 트윈 · 포인터 처리.
 * 책상(room)은 이 모듈과 함께 오고, 사이버 공간(cyber)은 게시판에 들어갈 때 동적 import() 한다.
 */
import * as THREE from 'three';
import { RoomScene, type Pose } from './room';
import type { PropKey } from './roomEggs';
import type { CyberScene } from './cyber';

export interface EngineHooks {
	onMonitorClick(): void;
	onPanelClick(key: string): void;
	onHover(kind: HitKind | null, key?: string): void;
	/** 책상 소품(이스터에그) */
	onPropClick(key: PropKey): void;
	/** 사이버 공간 캐릭터(이스터에그) */
	onCharClick(key: string): void;
	/** 지속 저프레임 감지 */
	onSlow(): void;
	onProgress(ratio: number, label: string): void;
	/** 큰 파일(desk.glb)을 받는 중: 받은 바이트 / 전체 바이트 */
	onBytes(loaded: number, total: number, label: string): void;
}

export interface EngineOptions {
	canvas: HTMLCanvasElement;
	lite: boolean;
	hooks: EngineHooks;
}

interface Tween {
	t0: number;
	dur: number;
	p0: THREE.Vector3;
	q0: THREE.Quaternion;
	f0: number;
	p1: THREE.Vector3;
	q1: THREE.Quaternion;
	f1: number;
	pose: Pose;
	ease: (k: number) => number;
	onUpdate?: (k: number) => void;
	resolve: () => void;
}

const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOutExpo = (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -9 * k));

export type SceneKey = 'room' | 'cyber';
export type HitKind = 'monitor' | 'panel' | 'prop' | 'char';

export class Engine {
	readonly renderer: THREE.WebGLRenderer;
	readonly camera = new THREE.PerspectiveCamera(35, 1, 0.01, 400);
	readonly room: RoomScene;
	cyber: CyberScene | null = null;
	active: SceneKey = 'room';
	lite: boolean;

	private canvas: HTMLCanvasElement;
	private hooks: EngineHooks;
	private tmpCam = new THREE.PerspectiveCamera();
	private tween: Tween | null = null;
	private rest: Pose | null = null;
	private restKind: 'room' | 'zoom' | 'panel' | 'free' = 'room';
	private restKey: string | null = null;
	private mouse = new THREE.Vector2();
	private par = new THREE.Vector2();
	/** 렌더 루프 · 포인터용 스크래치(매 프레임 새로 만들지 않는다) */
	private sv = { right: new THREE.Vector3(), side: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), ndc: new THREE.Vector2() };
	private raycaster = new THREE.Raycaster();
	private raf = 0;
	private running = false;
	private prev = 0;
	private clock0 = performance.now();
	private w = 1;
	private h = 1;
	/** 사이버 공간 오른쪽 읽기 창이 차지하는 폭(px). 그 절반만큼 화면을 왼쪽으로 밀어 패널이 가려지지 않게 한다 */
	private dockOn = true;
	private dockCur = 0;
	private dockCurY = 0;
	private resizePending = false;
	private dprMax: number;
	private hoverKind: HitKind | null = null;
	private hoverKey: string | null = null;
	private reduceParallax = false;
	// 저프레임 감시
	private fpsT0 = 0;
	private fpsFrames = 0;
	private slowStreak = 0;
	private warmupUntil = 0;
	private cyberLoading: Promise<CyberScene> | null = null;

	constructor(opts: EngineOptions) {
		this.canvas = opts.canvas;
		this.hooks = opts.hooks;
		this.lite = opts.lite;
		this.renderer = new THREE.WebGLRenderer({
			canvas: this.canvas,
			antialias: !opts.lite,
			powerPreference: 'high-performance',
			stencil: false
		});
		this.dprMax = opts.lite ? 1.5 : 2;
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.dprMax));
		this.renderer.outputColorSpace = THREE.SRGBColorSpace;
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.05;
		this.renderer.shadowMap.enabled = !opts.lite;
		this.renderer.shadowMap.type = THREE.PCFShadowMap;
		this.room = new RoomScene(this.renderer);

		this.canvas.addEventListener('pointermove', this.onPointerMove);
		this.canvas.addEventListener('pointerleave', this.onPointerLeave);
		this.canvas.addEventListener('click', this.onClick);
		this.resize();
	}

	// ------------------------------------------------------------ 로딩
	async loadRoom(): Promise<void> {
		const manager = new THREE.LoadingManager();
		manager.onProgress = (url, loaded, total) => {
			// GLB 안에 든 텍스처는 blob: 주소(이름이 UUID)로 온다 → 한 줄로 묶는다
			const label = url.startsWith('blob:') ? 'textures' : (url.split('/').pop() ?? url);
			this.hooks.onProgress(total ? loaded / total : 0, label);
		};
		await this.room.load(manager, this.lite, (l, t) => this.hooks.onBytes(l, t, 'desk.glb'));
		this.renderer.compile(this.room.scene, this.camera);
	}

	loadCyber(): Promise<CyberScene> {
		if (this.cyber) return Promise.resolve(this.cyber);
		this.cyberLoading ??= import('./cyber').then(async (mod) => {
			const c = new mod.CyberScene(this.renderer, this.camera, this.lite, this.w / this.h);
			// 모델을 못 받아도 사이버 공간은 열린다(캐릭터 · 빌딩만 빠짐)
			await c.loadModels().catch((e) => console.warn('[cyber] models', e));
			c.setSize(this.w, this.h);
			this.cyber = c;
			return c;
		});
		return this.cyberLoading;
	}

	// ------------------------------------------------------------ 루프
	start(): void {
		if (this.running) return;
		this.running = true;
		this.prev = performance.now();
		this.fpsT0 = this.prev;
		this.fpsFrames = 0;
		this.warmupUntil = this.prev + 2500;
		this.raf = requestAnimationFrame(this.frame);
	}

	stop(): void {
		this.running = false;
		cancelAnimationFrame(this.raf);
	}

	get isRunning(): boolean {
		return this.running;
	}

	renderOnce(): void {
		this.render(0, (performance.now() - this.clock0) / 1000);
	}

	private frame = (now: number) => {
		if (!this.running) return;
		this.raf = requestAnimationFrame(this.frame);
		const dt = Math.min(0.05, (now - this.prev) / 1000);
		this.prev = now;
		this.stepTween(now);
		this.stepDock(dt);
		this.render(dt, (now - this.clock0) / 1000);
		this.watchFps(now);
	};

	/** 읽기 창 폭: CSS .reader-wrap.dock 과 같은 식(폭 min(520px, 42vw) + 오른쪽 여백 84px) */
	private dockPx(): number {
		// 세로 화면은 아래쪽에 붙으므로 옆으로 밀지 않는다
		const wide = this.w / this.h >= 0.85;
		return this.dockOn && wide && this.active === 'cyber' ? Math.min(520, this.w * 0.42) + 84 : 0;
	}

	/** 세로 화면: 읽기 창이 아래 절반(48%~)을 덮으므로 패널이 위쪽 절반 가운데 오도록 올린다 */
	private dockPy(): number {
		const tall = this.w / this.h < 0.85;
		return this.dockOn && tall && this.active === 'cyber' ? this.h * 0.27 : 0;
	}

	/** 읽기 창 자리를 켜고 끈다(패널 거리 계산에도 반영) */
	setDock(on: boolean): void {
		this.dockOn = on;
		this.cyber?.setDockFrac(this.w ? this.dockPx() / this.w : 0, this.dockPy() > 0);
		// 서 있던 자리도 새 폭에 맞춰 다시 잡는다('글만 보기'를 끄고 켤 때)
		if (this.active === 'cyber' && this.cyber && this.restKey && !this.tween) {
			this.snap(this.cyber.viewPose(this.restKey, this.aspect));
		}
	}

	private stepDock(dt: number) {
		const tx = this.dockPx();
		const ty = this.dockPy();
		if (this.dockCur === tx && this.dockCurY === ty) return;
		const ease = Math.min(1, dt * 4);
		this.dockCur = Math.abs(tx - this.dockCur) < 0.5 ? tx : this.dockCur + (tx - this.dockCur) * ease;
		this.dockCurY = Math.abs(ty - this.dockCurY) < 0.5 ? ty : this.dockCurY + (ty - this.dockCurY) * ease;
		this.applyDock();
	}

	private applyDock() {
		if (this.dockCur < 0.5 && this.dockCurY < 0.5) this.camera.clearViewOffset();
		else this.camera.setViewOffset(this.w, this.h, this.dockCur / 2, this.dockCurY, this.w, this.h);
	}

	private watchFps(now: number) {
		this.fpsFrames++;
		if (now - this.fpsT0 < 1000) return;
		const fps = (this.fpsFrames * 1000) / (now - this.fpsT0);
		this.fpsT0 = now;
		this.fpsFrames = 0;
		if (now < this.warmupUntil || document.hidden) return;
		this.slowStreak = fps < 20 ? this.slowStreak + 1 : 0;
		if (this.slowStreak >= 2) {
			this.slowStreak = 0;
			this.warmupUntil = now + 4000;
			this.hooks.onSlow();
		}
	}

	private render(dt: number, t: number) {
		if (!this.tween && this.rest && !this.reduceParallax) {
			// 마우스 미세 시점 추종
			this.par.lerp(this.mouse, Math.min(1, dt * 3));
			// 사이버 공간은 읽는 곳이라 시점 흔들림을 작게
			const a = this.active === 'room' ? (this.restKind === 'zoom' ? 0.006 : 0.05) : 0.015;
			const bob = 0;
			void t;
			const { right, side, up } = this.sv;
			right.subVectors(this.rest.pos, this.rest.look);
			side.crossVectors(up, right).normalize();
			this.camera.position.copy(this.rest.pos).addScaledVector(side, this.par.x * a);
			this.camera.position.y += this.par.y * a * 0.6 + bob;
			this.camera.lookAt(this.rest.look);
		}
		if (this.active === 'room') {
			this.room.update(dt, t, this.camera.position);
			this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
			this.renderer.render(this.room.scene, this.camera);
		} else if (this.cyber) {
			this.cyber.update(dt, t);
			this.cyber.render(dt);
		}
	}

	// ------------------------------------------------------------ 카메라
	private setFov(f: number) {
		if (this.camera.fov !== f) {
			this.camera.fov = f;
			this.camera.updateProjectionMatrix();
		}
	}

	snap(pose: Pose): void {
		this.finishTween();
		this.camera.position.copy(pose.pos);
		this.camera.lookAt(pose.look);
		this.setFov(pose.fov);
		this.rest = pose;
		this.par.set(0, 0);
	}

	/** 진행 중 트윈을 즉시 끝낸다(아무 키나 눌러 건너뛰기) */
	skip(): void {
		if (!this.tween) return;
		this.tween.t0 = -1e9;
		this.stepTween(performance.now());
	}

	private finishTween() {
		const tw = this.tween;
		this.tween = null;
		tw?.resolve();
	}

	tweenTo(
		pose: Pose,
		dur: number,
		opt: {
			ease?: (k: number) => number;
			from?: Pose;
			onUpdate?: (k: number) => void;
		} = {}
	): Promise<void> {
		this.finishTween();
		if (opt.from) {
			this.camera.position.copy(opt.from.pos);
			this.camera.lookAt(opt.from.look);
			this.setFov(opt.from.fov);
		}
		if (dur <= 0) {
			this.snap(pose);
			opt.onUpdate?.(1);
			return Promise.resolve();
		}
		this.tmpCam.position.copy(pose.pos);
		this.tmpCam.lookAt(pose.look);
		return new Promise((resolve) => {
			this.tween = {
				t0: performance.now(),
				dur,
				p0: this.camera.position.clone(),
				q0: this.camera.quaternion.clone(),
				f0: this.camera.fov,
				p1: pose.pos.clone(),
				q1: this.tmpCam.quaternion.clone(),
				f1: pose.fov,
				pose,
				ease: opt.ease ?? easeInOut,
				onUpdate: opt.onUpdate,
				resolve
			};
			if (!this.running) this.start();
		});
	}

	private stepTween(now: number) {
		const tw = this.tween;
		if (!tw) return;
		const k = Math.min(1, Math.max(0, (now - tw.t0) / tw.dur));
		const e = tw.ease(k);
		this.camera.position.lerpVectors(tw.p0, tw.p1, e);
		this.camera.quaternion.copy(tw.q0).slerp(tw.q1, e);
		this.setFov(tw.f0 + (tw.f1 - tw.f0) * e);
		tw.onUpdate?.(k);
		if (k >= 1) {
			this.tween = null;
			this.rest = tw.pose;
			this.par.set(0, 0);
			tw.resolve();
			if (this.resizePending) {
				this.resizePending = false;
				this.resize();
			}
		}
	}

	get tweening(): boolean {
		return this.tween !== null;
	}

	get aspect(): number {
		return this.w / this.h;
	}

	// ------------------------------------------------------------ 장면 전환 API
	setActive(key: SceneKey): void {
		this.active = key;
		if (key === 'cyber') this.renderer.toneMapping = THREE.NoToneMapping;
		// 읽기 창 자리는 사이버 공간에서만, 장면이 바뀔 때는 바로(미끄러지지 않게) 맞춘다
		this.cyber?.setDockFrac(this.w ? this.dockPx() / this.w : 0, this.dockPy() > 0);
		this.dockCur = this.dockPx();
		this.dockCurY = this.dockPy();
		this.applyDock();
	}

	snapRoom(): void {
		this.restKind = 'room';
		this.snap(this.room.roomPose(this.aspect));
	}

	snapZoom(): void {
		this.restKind = 'zoom';
		this.snap(this.room.zoomPose(this.aspect));
	}

	/** room → screen: 1.4초 줌인. nearEnd 는 끝나기 0.25초 전에 한 번 불린다 */
	/** nearEnd 는 줌이 fireAt 지점을 지날 때 한 번, onStep 은 매 프레임(k: 0→1) */
	zoomIn(dur: number, nearEnd: () => void, onStep?: (k: number) => void, fireAt = 0.82): Promise<void> {
		this.restKind = 'zoom';
		let fired = false;
		const fire = () => {
			if (!fired) {
				fired = true;
				nearEnd();
			}
		};
		return this.tweenTo(this.room.zoomPose(this.aspect), dur, {
			onUpdate: (k) => {
				onStep?.(k);
				if (k >= fireAt) fire();
			}
		}).then(fire);
	}

	/** 지금 카메라에서 모니터 Screen 이 화면에 차지하는 사각형(줌 도중 HTML 게시판을 따라붙이는 데 쓴다) */
	liveScreenRect() {
		this.camera.updateMatrixWorld();
		return this.room.screenRect(this.camera, this.w, this.h);
	}

	/** cyber → screen: 화면 바로 앞에서 모니터 정면 줌 포즈로 물러난다(줌인을 거꾸로) */
	unzoomFromScreen(dur: number, onStep?: (k: number) => void): Promise<void> {
		const p = this.room.zoomPose(this.aspect);
		const from = {
			pos: p.look.clone().add(p.pos.clone().sub(p.look).multiplyScalar(0.42)),
			look: p.look.clone(),
			fov: p.fov
		};
		this.restKind = 'zoom';
		return this.tweenTo(p, dur, { from, ease: (k) => 1 - Math.pow(1 - k, 3), onUpdate: onStep });
	}

	zoomOut(dur: number, onStep?: (k: number) => void): Promise<void> {
		this.restKind = 'room';
		return this.tweenTo(this.room.roomPose(this.aspect), dur, { onUpdate: onStep });
	}

	/** screen → cyber: 화면을 뚫고 들어가는 워프 */
	warpTo(key: string, dur: number): Promise<void> {
		const c = this.cyber;
		if (!c) return Promise.resolve();
		this.restKind = 'panel';
		this.restKey = key;
		c.focus(key);
		c.beginWarp();
		return this.tweenTo(c.viewPose(key, this.aspect), dur, {
			from: c.warpStart(),
			ease: easeOutExpo,
			onUpdate: (k) => c.setWarp(k)
		});
	}

	flyTo(key: string, dur: number): Promise<void> {
		const c = this.cyber;
		if (!c) return Promise.resolve();
		this.restKind = 'panel';
		this.restKey = key;
		c.focus(key);
		return this.tweenTo(c.viewPose(key, this.aspect), dur);
	}

	screenRect() {
		const cam = this.tmpCam;
		const pose = this.room.zoomPose(this.aspect);
		cam.fov = pose.fov;
		cam.aspect = this.aspect;
		cam.near = 0.01;
		cam.far = 100;
		cam.position.copy(pose.pos);
		cam.lookAt(pose.look);
		cam.updateProjectionMatrix();
		cam.updateMatrixWorld();
		return this.room.screenRect(cam, this.w, this.h);
	}

	setReduceParallax(on: boolean): void {
		this.reduceParallax = on;
	}

	/** 지속 저프레임 시 가벼운 모드로 낮춘다 */
	setLite(on: boolean): void {
		if (this.lite === on) return;
		this.lite = on;
		this.dprMax = on ? 1 : 2;
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.dprMax));
		this.renderer.shadowMap.enabled = !on;
		this.cyber?.setLite(on);
		this.resize();
	}

	// ------------------------------------------------------------ 크기 · 입력
	resize(): void {
		const parent = this.canvas.parentElement;
		const w = parent?.clientWidth || window.innerWidth;
		const h = parent?.clientHeight || window.innerHeight;
		if (!w || !h) return;
		this.w = w;
		this.h = h;
		this.renderer.setSize(w, h, false);
		this.camera.aspect = w / h;
		this.camera.updateProjectionMatrix();
		// 가로/세로가 바뀌면 패널 비율부터 맞춘다(다른 장면에 있거나 날아가는 중이어도).
		// 안 그러면 창을 줄였다 늘렸을 때 세로용(3:4) 패널이 가로 화면에 남는다
		this.cyber?.relayout(w / h);
		this.cyber?.setDockFrac(this.dockPx() / w, this.dockPy() > 0);
		this.dockCur = this.dockPx();
		this.dockCurY = this.dockPy();
		this.applyDock();
		this.cyber?.setSize(w, h);
		if (this.tween) {
			// 날아가는 중에 바뀐 크기는 도착한 뒤 자리를 다시 잡는다
			this.resizePending = true;
			return;
		}
		if (this.active === 'room' && this.room.ready) {
			if (this.restKind === 'zoom') this.snapZoom();
			else if (this.restKind === 'room') this.snapRoom();
		} else if (this.active === 'cyber' && this.cyber && this.restKey) {
			this.snap(this.cyber.viewPose(this.restKey, this.aspect));
		}
		if (!this.running) this.renderOnce();
	}

	private ndc(e: PointerEvent | MouseEvent) {
		const r = this.canvas.getBoundingClientRect();
		return this.sv.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
	}

	private pick(e: PointerEvent | MouseEvent): { kind: HitKind; key?: string } | null {
		if (this.tween || !this.running) return null;
		this.raycaster.setFromCamera(this.ndc(e), this.camera);
		if (this.active === 'room') {
			if (this.restKind !== 'room') return null;
			const hit = this.raycaster.intersectObjects(this.room.pickTargets(), false)[0];
			const what = hit ? this.room.whatIs(hit.object) : null;
			if (!what) return null;
			return what === 'monitor' ? { kind: 'monitor' } : { kind: 'prop', key: what };
		}
		if (this.cyber) {
			const ch = this.cyber.pickChar(this.raycaster);
			if (ch) return { kind: 'char', key: ch };
			const key = this.cyber.pick(this.raycaster, this.restKey);
			return key ? { kind: 'panel', key } : null;
		}
		return null;
	}

	private onPointerMove = (e: PointerEvent) => {
		const n = this.ndc(e);
		this.mouse.copy(n);
		if (e.pointerType !== 'mouse') return;
		const hit = this.pick(e);
		const kind = hit ? hit.kind : null;
		const key = hit?.key ?? null;
		if (kind !== this.hoverKind || key !== this.hoverKey) {
			this.hoverKind = kind;
			this.hoverKey = key;
			this.canvas.style.cursor = kind ? 'pointer' : '';
			this.room.setHover(kind === 'monitor');
			this.cyber?.setHover(kind === 'panel' ? key : null);
			this.hooks.onHover(kind, key ?? undefined);
		}
	};

	private onPointerLeave = () => {
		this.mouse.set(0, 0);
		if (this.hoverKind) {
			this.hoverKind = null;
			this.hoverKey = null;
			this.canvas.style.cursor = '';
			this.room.setHover(false);
			this.cyber?.setHover(null);
			this.hooks.onHover(null);
		}
	};

	private onClick = (e: MouseEvent) => {
		const hit = this.pick(e);
		if (!hit) return;
		if (hit.kind === 'monitor') this.hooks.onMonitorClick();
		else if (hit.kind === 'prop') this.hooks.onPropClick(hit.key as PropKey);
		else if (hit.kind === 'char') this.hooks.onCharClick(hit.key!);
		else if (hit.key && hit.key !== this.restKey) this.hooks.onPanelClick(hit.key);
	};

	clearHover(): void {
		this.onPointerLeave();
	}

	dispose(): void {
		this.stop();
		this.canvas.removeEventListener('pointermove', this.onPointerMove);
		this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
		this.canvas.removeEventListener('click', this.onClick);
		this.room.dispose();
		this.cyber?.dispose();
		this.renderer.dispose();
	}
}
