/**
 * Web Audio API 합성기: 외부 음원 없이(전송 0 KB) 모든 소리를 실시간으로 만든다.
 * - 모뎀 접속음: 다이얼 톤 → 01443 DTMF → 2100Hz 응답음 → V.32bis 핸드셰이크 잡음
 * - 기계식 키 입력음, CRT 전원음, 워프 휘익 소리, 사이버 공간 앰비언스
 * AudioContext 는 사용자의 첫 제스처(클릭 · 키 입력) 이후에만 만든다.
 */
const KEY = 'hansoonuri:muted';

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

	constructor() {
		if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') this.muted = localStorage.getItem(KEY) === '1';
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
		q = 1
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
		src.connect(f).connect(g).connect(this.master);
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

	/** 기계식 키 클릭 */
	key(): void {
		const c = this.ctx;
		if (!c) return;
		const t = c.currentTime;
		const r = 0.85 + Math.random() * 0.3;
		this.noiseBurst(t, 0.028, 0.22, 'highpass', 2600 * r, 0.9);
		this.noiseBurst(t + 0.004, 0.05, 0.14, 'bandpass', 900 * r, 2.5);
		const o = this.tone(180 * r, t, 0.035, 0.12, 'triangle');
		o?.frequency.exponentialRampToValueAtTime(80, t + 0.035);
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
