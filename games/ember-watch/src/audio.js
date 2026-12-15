/**
 * 纯 Web Audio API 程序化音效（零外部音频文件）
 */
import { createScore } from './score.js';
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicOff=false;
    this.score=createScore();
  }

  unlock() {
    if (this.muted && this.musicOff) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || this.unsupported) return;
      try {
        const ctx = new AC();
        const nodes = ['createGain','createBuffer','createBufferSource','createBiquadFilter','createOscillator'];
        if (nodes.every(name => typeof ctx[name] === 'function')) this.ctx = ctx;
        else this.unsupported = true;
      } catch { this.unsupported = true; }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {Promise.resolve(this.ctx.resume?.()).catch(()=>{});} catch {}
    }
  }

  playThrow(isCharged) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // 呼啸破风声（带通滤波白噪）
    const dur = isCharged ? 0.28 : 0.22;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isCharged ? 1280 : 760, now);
    filter.frequency.exponentialRampToValueAtTime(isCharged ? 260 : 190, now + dur);
    filter.Q.value = isCharged ? 1.1 : 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isCharged ? 0.36 : 0.26, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);

    if (isCharged) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
      og.gain.setValueAtTime(0.18, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(og);
      og.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  playChargeReady() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [784, 1174.66].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      g.gain.setValueAtTime(0.001, now + idx * 0.04);
      g.gain.linearRampToValueAtTime(0.12, now + idx * 0.04 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.28);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.3);
    });
  }

  _getCrackBuffer() {
    if (this._crackBuf || !this.ctx) return this._crackBuf;
    const len = Math.floor(this.ctx.sampleRate * 0.04);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    this._crackBuf = buf;
    return buf;
  }

  playHit(isHeadshot, isKill, combo = 1, subtle = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const step = Math.min(6, Math.max(0, combo - 1));
    const comboMul = Math.pow(1.06, step);

    // 约 30ms 高通白噪脆裂瞬态：强化贯穿/碎裂的“咔嚓/嘭”冲击感
    const crackBuf = this._getCrackBuffer();
    if (crackBuf) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = crackBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(isHeadshot ? 1700 : 1200, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(subtle ? .18 : isKill ? (isHeadshot ? 0.34 : 0.26) : 0.16, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(this.ctx.destination);
      noise.start(now);
      noise.stop(now + 0.04);
    }

    // 扎实击中低频
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((isHeadshot ? 230 : 165) * (1 + step * 0.03), now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.14);
    g.gain.setValueAtTime(subtle ? .2 : isKill ? 0.36 : 0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    // 暗影碎光清脆高频（击杀或爆头，连杀逐级升调）
    if (isKill || isHeadshot) {
      const freqs = subtle ? [990] : isHeadshot ? [880, 1320, 1760] : [660, 990];
      freqs.forEach((f, idx) => {
        const o = this.ctx.createOscillator();
        const og = this.ctx.createGain();
        o.type = 'sine';
        const baseF = f * comboMul;
        o.frequency.setValueAtTime(baseF, now + idx * 0.022);
        o.frequency.exponentialRampToValueAtTime(baseF * 1.28, now + idx * 0.022 + 0.16);
        og.gain.setValueAtTime(subtle ? .07 : .11, now + idx * 0.022);
        og.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.022 + 0.18);
        o.connect(og);
        og.connect(this.ctx.destination);
        o.start(now + idx * 0.022);
        o.stop(now + idx * 0.022 + 0.19);
      });
    }
  }

  playSnowStick() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playWolfLeap() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.24);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playGameOver() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  playWaveHorn() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [196, 293.66].forEach((f) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.1, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.75);
    });
  }

  playVictory() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [392, 493.88, 587.33, 783.99].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      g.gain.setValueAtTime(0.14, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.45);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.46);
    });
  }

  playIgnite() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.14);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playFlameBoom() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.34);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playArmorClang() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // 不谐和双频金属泛音，清脆“铛！”打铁声
    [1380, 2090].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 0.16);
      g.gain.setValueAtTime(idx === 0 ? 0.22 : 0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    });
  }

  playWeakspotBreak() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // 沉实低频贯入 + 高亮破防双音
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(240, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.19);
    sg.gain.setValueAtTime(0.38, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    sub.connect(sg);
    sg.connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.22);

    [740, 1110, 1480].forEach((f, idx) => {
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now + idx * 0.02);
      o.frequency.exponentialRampToValueAtTime(f * 1.18, now + idx * 0.02 + 0.18);
      og.gain.setValueAtTime(0.14, now + idx * 0.02);
      og.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.02 + 0.2);
      o.connect(og);
      og.connect(this.ctx.destination);
      o.start(now + idx * 0.02);
      o.stop(now + idx * 0.02 + 0.21);
    });
  }

  playWolfHowl() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.26);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.72);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.value = 2.4;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.12);
    g.gain.exponentialRampToValueAtTime(.044,now+1);
    g.gain.exponentialRampToValueAtTime(.001,now+3.5);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 3.55);
    let ended=false;
    osc.onended=()=>{ended=true;};
    return ()=>{
      if(!ended){osc.stop(this.ctx.currentTime+.015);ended=true;}
    };
  }

  playFenceHit() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playGachaCharge() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.62);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.15);
    g.gain.linearRampToValueAtTime(0.2, now + 0.58);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  playGachaReveal(isRare = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isRare ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [587.33, 880];
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = isRare ? 'triangle' : 'sine';
      const t = now + i * (isRare ? 0.065 : 0.07);
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(isRare ? 0.18 : 0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (isRare ? 0.55 : 0.28));
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + (isRare ? 0.58 : 0.3));
    });
  }

  playUpgradePick() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 1046.5].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      g.gain.setValueAtTime(0.14, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.26);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.28);
    });
  }
}

export const sound = new SoundEngine();
