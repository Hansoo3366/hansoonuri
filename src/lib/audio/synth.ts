/**
 * Web Audio API 합성기: 대부분의 소리를 실시간으로 만든다.
 * - 모뎀 접속음: 다이얼 톤 → 01443 DTMF → 2100Hz 응답음 → V.32bis 핸드셰이크 잡음
 * - CRT 전원음, 워프 휘익 소리, 사이버 공간 앰비언스
 * - 글쇠 소리 3가지(KEY 명령): 타자기(실제 녹음, static/sounds · Freesound CC0 — static/sounds/CREDITS.md) ·
 *   기계식(버클링 스프링 키보드풍 합성) · 비프(PC 스피커 사각파)
 * AudioContext 는 사용자의 첫 제스처(클릭 · 키 입력) 이후에만 만든다.
 */
const KEY = 'hansoonuri:muted';
const KEY_MODE = 'hansoonuri:keys';

export type KeyMode = 'type' | 'mech' | 'beep';
export const KEY_MODES: Record<KeyMode, string> = { type: '타자기', mech: '기계식', beep: '비프' };

const DTMF: Record<string, [number, number]> = {
	'1': [697, 1209],
	'2': [697, 1336],
	'3': [697, 1477],
	'4': [770, 1209],
	'5': [770, 1336],
	'6': [770, 1477],
	'7': [852, 1209],
	'8': [852, 1336],
	'9': [852, 1477],
	'0': [941, 1336]
};

class Synth {
	private ctx: AudioContext | null = null;
	private master: GainNode | null = null;
	private noise: AudioBuffer | null = null;
	private amb: { gain: GainNode; stop: () => void } | null = null;
	muted = false;
	/** 글쇠 소리 모드(KEY 명령으로 바꾸고 이 브라우저에 기억한다) */
	keyMode: KeyMode = 'type';

	constructor() {
		if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
			this.muted = localStorage.getItem(KEY) === '1';
			const m = localStorage.getItem(KEY_MODE);
			if (m === 'type' || m === 'mech' || m === 'beep') this.keyMode = m;
		}
	}

	setKeyMode(m: KeyMode): void {
		this.keyMode = m;
		try {
			localStorage.setItem(KEY_MODE, m);
		} catch {
			// 저장소를 못 쓰면 이번 방문 동안만
		}
	}

	get ready(): boolean {
		return !!this.ctx && this.ctx.state === 'running';
	}

	/** 사용자 제스처 안에서 호출한다 */
	unlock(): void {
		if (typeof window === 'undefined') return;
		if (!this.ctx) {
			const AC =
				window.AudioContext ??
				(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
			if (!AC) return;
			this.ctx = new AC();
			this.master = this.ctx.createGain();
			this.master.gain.value = this.muted ? 0 : 0.7;
			const comp = this.ctx.createDynamicsCompressor();
			comp.threshold.value = -14;
			comp.ratio.value = 4;
			this.master.connect(comp).connect(this.ctx.destination);
			const len = this.ctx.sampleRate * 2;
			this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
			const d = this.noise.getChannelData(0);
			for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
			this.loadSamples();
		}
		if (this.ctx.state === 'suspended') void this.ctx.resume();
	}

	setMuted(m: boolean): void {
		this.muted = m;
		try {
			localStorage.setItem(KEY, m ? '1' : '0');
		} catch {
			/* 저장 불가 환경 무시 */
		}
		if (this.ctx && this.master)
			this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.03);
	}

	// ------------------------------------------------------------ 기본 블록
	private tone(
		freq: number,
		start: number,
		dur: number,
		vol: number,
		type: OscillatorType = 'sine',
		dest?: AudioNode
	): OscillatorNode | null {
		const c = this.ctx;
		if (!c || !this.master) return null;
		const o = c.createOscillator();
		const g = c.createGain();
		o.type = type;
		o.frequency.value = freq;
		g.gain.setValueAtTime(0, start);
		g.gain.linearRampToValueAtTime(vol, start + 0.006);
		g.gain.setValueAtTime(vol, start + Math.max(0.006, dur - 0.01));
		g.gain.linearRampToValueAtTime(0, start + dur);
		o.connect(g).connect(dest ?? this.master);
		o.start(start);
		o.stop(start + dur + 0.02);
		return o;
	}

	private noiseBurst(
		start: number,
		dur: number,
		vol: number,
		filter: BiquadFilterType,
		freq: number,
		q = 1,
		dest?: AudioNode
	): { src: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | null {
		const c = this.ctx;
		if (!c || !this.master || !this.noise) return null;
		const src = c.createBufferSource();
		src.buffer = this.noise;
		src.loop = true;
		const f = c.createBiquadFilter();
		f.type = filter;
		f.frequency.value = freq;
		f.Q.value = q;
		const g = c.createGain();
		g.gain.setValueAtTime(0, start);
		g.gain.linearRampToValueAtTime(vol, start + 0.01);
		g.gain.setValueAtTime(vol, start + Math.max(0.01, dur - 0.04));
		g.gain.linearRampToValueAtTime(0, start + dur);
		src.connect(f).connect(g).connect(dest ?? this.master);
		src.start(start, Math.random());
		src.stop(start + dur + 0.05);
		return { src, f, g };
	}

	// ------------------------------------------------------------ 효과음
	/** ATDT 01443 + V.32bis 핸드셰이크 (약 2.6초) */
	modem(dial = '01443'): void {
		const c = this.ctx;
		if (!c) return;
		let t = c.currentTime + 0.03;
		// 발신음(350+440Hz)
		this.tone(350, t, 0.32, 0.08);
		this.tone(440, t, 0.32, 0.08);
		t += 0.38;
		for (const ch of dial) {
			const f = DTMF[ch];
			if (!f) continue;
			this.tone(f[0], t, 0.085, 0.11);
			this.tone(f[1], t, 0.085, 0.11);
			t += 0.14;
		}
		t += 0.12;
		// 응답음 2100Hz(위상 반전 흉내: 짧은 끊김)
		this.tone(2100, t, 0.2, 0.07);
		this.tone(2100, t + 0.22, 0.2, 0.07);
		t += 0.46;
		// V.32bis 훈련 신호: 600Hz/3000Hz 교대 + 1800Hz
		for (let i = 0; i < 6; i++) {
			this.tone(i % 2 ? 3000 : 600, t + i * 0.045, 0.045, 0.045, 'square');
		}
		this.tone(1800, t + 0.27, 0.16, 0.05);
		t += 0.42;
		// 스크램블 잡음: 대역 통과 잡음이 쉬익-
		const n = this.noiseBurst(t, 0.75, 0.16, 'bandpass', 1800, 0.8);
		if (n) {
			n.f.frequency.setValueAtTime(1200, t);
			n.f.frequency.linearRampToValueAtTime(2400, t + 0.75);
		}
		this.noiseBurst(t + 0.05, 0.6, 0.05, 'highpass', 3200, 0.7);
	}

	// ------------------------------------------------------------ 타자기 녹음(static/sounds, Freesound CC0)
	/** 글쇠 5종 · 띄어쓰기 · 줄 끝(종 + 캐리지). 첫 제스처 뒤에 한 번만 불러온다 */
	private samples: Record<'key' | 'space' | 'ret', AudioBuffer[]> = { key: [], space: [], ret: [] };
	private samplesLoading = false;

	private loadSamples(): void {
		const c = this.ctx;
		if (!c || this.samplesLoading) return;
		this.samplesLoading = true;
		const files: [keyof Synth['samples'], string][] = [
			['key', 'key1'],
			['key', 'key2'],
			['key', 'key3'],
			['key', 'key4'],
			['key', 'key5'],
			['space', 'space'],
			['ret', 'return']
		];
		for (const [set, name] of files) {
			fetch(`/sounds/${name}.mp3`)
				.then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
				.then((b) => c.decodeAudioData(b))
				.then((buf) => void this.samples[set].push(buf))
				.catch(() => {
					/* 못 불러오면 그 소리만 조용히 빠진다 */
				});
		}
	}

	private playSample(set: keyof Synth['samples'], vol: number, jitter = 0): void {
		const c = this.ctx;
		const list = this.samples[set];
		if (!c || !this.master || !list.length) return;
		const src = c.createBufferSource();
		src.buffer = list[Math.floor(Math.random() * list.length)];
		// 같은 소리만 반복되지 않게 빠르기(음높이)를 조금씩 흔든다
		src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
		const g = c.createGain();
		g.gain.value = vol;
		src.connect(g).connect(this.master);
		src.start();
	}

	/** 글쇠 하나. space 는 띄어쓰기 소리. 모드에 따라 타자기(녹음) · 기계식 · 비프 */
	key(kind: 'char' | 'space' = 'char'): void {
		if (this.keyMode === 'mech') this.mechKey(kind === 'space' ? 0.75 : 1, 1);
		else if (this.keyMode === 'beep') this.beepKey(kind === 'space' ? 660 : 1180 + Math.random() * 120, 0.022);
		else if (kind === 'space') this.playSample('space', 0.7, 0.04);
		else this.playSample('key', 0.8, 0.07);
	}

	/** Enter: 타자기는 종 '띵' + 캐리지(녹음), 기계식은 큰 글쇠 철컥, 비프는 '삑' */
	carriage(): void {
		if (this.keyMode === 'mech') this.mechKey(0.6, 1.5);
		else if (this.keyMode === 'beep') this.beepKey(880, 0.11);
		else this.playSample('ret', 1);
	}

	/** 버클링 스프링풍: 스프링이 꺾이는 높은 '딸깍' + 스프링 울림 + 바닥에 닿는 '탁'. pitch < 1 이면 큰 글쇠 */
	private mechKey(pitch: number, vol: number): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		const j = 1 + (Math.random() * 2 - 1) * 0.06;
		this.noiseBurst(t, 0.012, 0.32 * vol, 'bandpass', 3600 * pitch * j, 2.2);
		const ping = this.tone(2300 * pitch * j, t, 0.05, 0.022 * vol, 'triangle');
		ping?.frequency.exponentialRampToValueAtTime(1900 * pitch * j, t + 0.05);
		this.noiseBurst(t + 0.022, 0.03, 0.22 * vol, 'lowpass', 900 * pitch, 1);
		this.tone(150 * pitch, t + 0.022, 0.04, 0.12 * vol, 'sine');
	}

	/** PC 스피커: 짧은 사각파 */
	private beepKey(freq: number, dur: number): void {
		const c = this.ctx;
		if (!c) return;
		this.tone(freq, c.currentTime, dur, 0.05, 'square');
	}

	/** CRT 전원: 쿵 + 디가우스 웅- + 아주 약한 고주파 */
	crtOn(): void {
		const c = this.ctx;
		if (!c || !this.master) return;
		const t = c.currentTime + 0.01;
		const thump = this.tone(90, t, 0.32, 0.32, 'sine');
		thump?.frequency.exponentialRampToValueAtTime(38, t + 0.3);
		const g = c.createGain();
		const lp = c.createBiquadFilter();
		lp.type = 'lowpass';
		lp.frequency.value = 420;
		g.gain.setValueAtTime(0, t);
		g.gain.linearRampToValueAtTime(0.09, t + 0.04);
		g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
		lp.connect(g).connect(this.master);
		this.tone(60, t, 0.7, 1, 'sawtooth', lp);
		this.tone(15734, t + 0.05, 1.1, 0.006, 'sine');
		this.noiseBurst(t, 0.08, 0.08, 'bandpass', 3000, 1.2);
	}

	/** 화면을 뚫고 들어가는 휘익 */
	warp(dur = 1.6): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		const n = this.noiseBurst(t, dur, 0.2, 'bandpass', 300, 1.6);
		if (n) {
			n.f.frequency.setValueAtTime(260, t);
			n.f.frequency.exponentialRampToValueAtTime(4200, t + dur * 0.55);
			n.f.frequency.exponentialRampToValueAtTime(700, t + dur);
		}
		const o = this.tone(880, t, dur * 0.8, 0.05, 'sawtooth');
		o?.frequency.exponentialRampToValueAtTime(110, t + dur * 0.8);
	}

	// ------------------------------------------------------------ 이스터에그 효과음
	/** 스탠드 스위치 딸깍 */
	click(): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		this.noiseBurst(t, 0.018, 0.3, 'bandpass', 3800, 3);
		this.noiseBurst(t + 0.05, 0.014, 0.18, 'bandpass', 2600, 3);
	}

	/** 카세트 재생 버튼 철컥 + 모터가 도는 웅- */
	tape(): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		this.noiseBurst(t, 0.03, 0.35, 'bandpass', 1800, 2);
		this.noiseBurst(t + 0.06, 0.02, 0.22, 'bandpass', 900, 2);
		const o = this.tone(55, t + 0.1, 0.5, 0.04, 'sawtooth');
		o?.frequency.exponentialRampToValueAtTime(95, t + 0.45);
		this.noiseBurst(t + 0.1, 0.5, 0.05, 'bandpass', 3200, 1);
	}

	/** 본체 팬이 빨라지거나(up) 느려지는(down) 웅- 소리 */
	fan(up: boolean): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		const n = this.noiseBurst(t, 1.3, 0.09, 'bandpass', up ? 300 : 1400, 2);
		n?.f.frequency.exponentialRampToValueAtTime(up ? 1400 : 260, t + 1.2);
		const o = this.tone(up ? 70 : 160, t, 1.2, 0.05, 'sawtooth');
		o?.frequency.exponentialRampToValueAtTime(up ? 160 : 60, t + 1.1);
		this.tone(up ? 1320 : 660, t + 0.02, 0.07, 0.04, 'square');
	}

	/** 커피 홀짝 */
	slurp(): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime + 0.35;
		const n = this.noiseBurst(t, 0.42, 0.12, 'bandpass', 900, 4);
		n?.f.frequency.exponentialRampToValueAtTime(2600, t + 0.4);
		const o = this.tone(320, t + 0.55, 0.12, 0.06, 'sine');
		o?.frequency.exponentialRampToValueAtTime(140, t + 0.66);
	}

	/** 플로피 드라이브 드르륵 탐색음 */
	disk(): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		for (let i = 0; i < 14; i++) {
			const f = i < 7 ? 140 : 190;
			this.tone(f, t + i * 0.045, 0.02, 0.14, 'square');
		}
		this.noiseBurst(t + 0.7, 0.05, 0.12, 'bandpass', 1200, 2);
	}

	/** 네온 고양이 야옹 */
	meow(): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		const o = this.tone(620, t, 0.42, 0.09, 'triangle');
		if (o) {
			o.frequency.setValueAtTime(620, t);
			o.frequency.linearRampToValueAtTime(980, t + 0.14);
			o.frequency.exponentialRampToValueAtTime(520, t + 0.42);
		}
		const o2 = this.tone(1240, t, 0.4, 0.02, 'sine');
		o2?.frequency.exponentialRampToValueAtTime(1040, t + 0.4);
	}

	/** 삐빅(플로피 · 누리봇) */
	beep(kind: 'disk' | 'bot' = 'bot'): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		const notes = kind === 'bot' ? [880, 1175, 1568] : [1568, 1046];
		notes.forEach((f, i) => this.tone(f, t + i * 0.07, 0.06, 0.06, 'square'));
	}

	/** 비밀을 찾았을 때 짠- */
	chime(): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
			this.tone(f, t + i * 0.08, 0.5 - i * 0.05, 0.05, 'triangle')
		);
	}

	/** 숫자야구 · 대화방 알림음 */
	blip(ok = true): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		this.tone(ok ? 988 : 330, t, 0.06, 0.05, 'square');
		if (ok) this.tone(1319, t + 0.07, 0.08, 0.05, 'square');
	}

	/**
	 * 춤판 음악: 자체 작곡한 128 BPM 칩튠 8마디(약 15초). 멈추는 함수를 돌려준다.
	 * 킥 · 하이햇 · 스퀘어 베이스 · 삼각파 멜로디. onBeat(i) 는 박자마다 불린다.
	 */
	party(onBeat?: (beat: number) => void): () => void {
		const c = this.ctx;
		if (!c || !this.master) return () => {};
		const bus = c.createGain();
		bus.gain.value = 0.9;
		bus.connect(this.master);
		const spb = 60 / 128;
		const t0 = c.currentTime + 0.08;
		const bars = 8;
		// 베이스 근음(마디마다): Am - F - C - G 진행 두 번
		const roots = [110, 87.31, 130.81, 98, 110, 87.31, 130.81, 98];
		// 멜로디(8분음표 단위, 0 은 쉼표) — 직접 만든 4마디 프레이즈를 두 번
		const A = [880, 0, 880, 988, 1047, 0, 988, 880, 698, 0, 698, 784, 880, 0, 784, 698];
		const B = [784, 0, 784, 880, 1047, 0, 1175, 1047, 784, 0, 880, 784, 659, 0, 587, 659];
		const mel = [...A, ...B, ...A, ...B];
		const nodes: AudioScheduledSourceNode[] = [];
		const timers: ReturnType<typeof setTimeout>[] = [];
		const push = (o: AudioScheduledSourceNode | null | undefined) => o && nodes.push(o);
		for (let b = 0; b < bars * 4; b++) {
			const t = t0 + b * spb;
			// 킥
			const k = this.tone(150, t, 0.16, 0.5, 'sine', bus);
			k?.frequency.exponentialRampToValueAtTime(45, t + 0.15);
			push(k);
			// 하이햇(뒷박)
			push(this.noiseBurst(t + spb / 2, 0.04, 0.08, 'highpass', 7000, 0.7, bus)?.src);
			// 손뼉(2·4박)
			if (b % 2 === 1) push(this.noiseBurst(t, 0.09, 0.12, 'bandpass', 1500, 0.8, bus)?.src);
			// 베이스: 8분음표 옥타브 왕복
			const r = roots[Math.floor(b / 4)];
			push(this.tone(r, t, spb / 2 - 0.02, 0.09, 'square', bus));
			push(this.tone(r * 2, t + spb / 2, spb / 2 - 0.02, 0.07, 'square', bus));
			if (onBeat) timers.push(setTimeout(() => onBeat(b), (t - c.currentTime) * 1000));
		}
		mel.forEach((f, i) => {
			if (f) push(this.tone(f, t0 + (i * spb) / 2, spb / 2 - 0.03, 0.05, 'triangle', bus));
		});
		return () => {
			timers.forEach(clearTimeout);
			bus.gain.setTargetAtTime(0, c.currentTime, 0.05);
			setTimeout(() => {
				nodes.forEach((n) => {
					try {
						n.stop();
					} catch {
						/* 이미 멈춤 */
					}
				});
				bus.disconnect();
			}, 300);
		};
	}

	/** 사이버 공간 앰비언스(낮은 드론 + 바람 + 반짝임) */
	ambience(on: boolean): void {
		const c = this.ctx;
		if (!c || !this.master) return;
		const now = c.currentTime;
		if (!on) {
			if (this.amb) {
				const a = this.amb;
				a.gain.gain.cancelScheduledValues(now);
				a.gain.gain.setTargetAtTime(0, now, 0.35);
				setTimeout(() => a.stop(), 1800);
				this.amb = null;
			}
			return;
		}
		if (this.amb) return;
		const gain = c.createGain();
		gain.gain.value = 0;
		gain.gain.setTargetAtTime(1, now, 0.8);
		gain.connect(this.master);
		const nodes: AudioScheduledSourceNode[] = [];
		const lp = c.createBiquadFilter();
		lp.type = 'lowpass';
		lp.frequency.value = 380;
		lp.Q.value = 3;
		const dg = c.createGain();
		dg.gain.value = 0.05;
		lp.connect(dg).connect(gain);
		for (const f of [55, 55.4, 82.4]) {
			const o = c.createOscillator();
			o.type = 'sawtooth';
			o.frequency.value = f;
			o.connect(lp);
			o.start();
			nodes.push(o);
		}
		const lfo = c.createOscillator();
		const lfoG = c.createGain();
		lfo.frequency.value = 0.07;
		lfoG.gain.value = 220;
		lfo.connect(lfoG).connect(lp.frequency);
		lfo.start();
		nodes.push(lfo);
		if (this.noise) {
			const ns = c.createBufferSource();
			ns.buffer = this.noise;
			ns.loop = true;
			const bp = c.createBiquadFilter();
			bp.type = 'bandpass';
			bp.frequency.value = 700;
			bp.Q.value = 0.6;
			const ng = c.createGain();
			ng.gain.value = 0.018;
			ns.connect(bp).connect(ng).connect(gain);
			ns.start();
			nodes.push(ns);
		}
		const sh = c.createOscillator();
		const shG = c.createGain();
		const trem = c.createOscillator();
		const tremG = c.createGain();
		sh.frequency.value = 1318.5;
		shG.gain.value = 0.004;
		trem.frequency.value = 0.31;
		tremG.gain.value = 0.004;
		trem.connect(tremG).connect(shG.gain);
		sh.connect(shG).connect(gain);
		sh.start();
		trem.start();
		nodes.push(sh, trem);
		this.amb = {
			gain,
			stop: () => {
				nodes.forEach((n) => {
					try {
						n.stop();
					} catch {
						/* 이미 멈춤 */
					}
				});
				gain.disconnect();
			}
		};
	}
}

export const synth = new Synth();
