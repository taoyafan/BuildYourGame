let flightMusic;
let bars;

// 两版音轨均为 120 BPM，每小节 2 秒。
export function configureMusic(track, barCount) {
  flightMusic = track;
  bars = barCount;
}

let ctx = null;
let master;
// 存储读取完成前可以解锁和解码，但保持静音。
let muted = null;
let musicBuffer = null;
let decodeStarted = false;
let musicWanted = false;
let playing = null;
let startBar = 0;

function ensureCtx() {
  if (muted || document.hidden) return null;
  try {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted === false ? 1 : 0;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
    return ctx;
  } catch (e) {
    return null;
  }
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.004);
  if (!muted && musicWanted) unlockAudio();
}

function startIfReady() {
  // 解码有可能在坠机或切后台之后才完成。
  if (!musicWanted || playing || !musicBuffer || muted || document.hidden) return;
  const source = ctx.createBufferSource();
  const volume = ctx.createGain();
  volume.gain.setValueAtTime(0, ctx.currentTime);
  volume.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.006);
  source.buffer = musicBuffer;
  source.loop = true;
  // 部分解码器保留 MP3 编码前后的填充。
  const length = Math.min(bars * 2, musicBuffer.duration);
  const padding = (musicBuffer.duration - length) / 2;
  source.loopStart = padding;
  source.loopEnd = padding + length;
  source.connect(volume);
  volume.connect(master);
  source.onended = () => {
    source.disconnect();
    volume.disconnect();
  };
  // 短局重开从下一乐句进入，避免每次都听到同一段开头。
  source.start(0, padding + startBar * 2);
  startBar = (startBar + 4) % bars;
  playing = { source, volume };
}

export function unlockAudio() {
  const ac = ensureCtx();
  if (!ac) return;
  if (musicBuffer) return startIfReady();
  if (decodeStarted) return;
  // 音轨只解码一次。设备不支持 MP3 时仍保留合成音效。
  decodeStarted = true;
  try {
    const bytes = Uint8Array.from(atob(flightMusic), c => c.charCodeAt(0));
    ac.decodeAudioData(bytes.buffer, buffer => {
      musicBuffer = buffer;
      startIfReady();
    }, () => {});
  } catch (e) {}
}

export function startMusic() {
  musicWanted = true;
  unlockAudio();
}

export function stopMusic() {
  musicWanted = false;
  if (!playing) return;
  const now = ctx.currentTime;
  playing.volume.gain.cancelScheduledValues(now);
  playing.volume.gain.setValueAtTime(playing.volume.gain.value, now);
  playing.volume.gain.linearRampToValueAtTime(0, now + 0.012);
  playing.source.stop(now + 0.012);
  playing = null;
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else if (musicWanted) unlockAudio();
});

export function playFlap(strength) {
  const ac = ensureCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'triangle';
  const base = 150 + Math.min(1, strength) * 90;
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(65, now + 0.11);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.14 * Math.min(1, strength + 0.3), now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  osc.connect(gain);
  gain.connect(master);
  osc.start(now);
  osc.stop(now + 0.13);
}

export function playDragWarn() {
  const ac = ensureCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(110, now);
  osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  osc.connect(gain);
  gain.connect(master);
  osc.start(now);
  osc.stop(now + 0.1);
}

export function playRingBoost(combo) {
  const ac = ensureCtx();
  if (!ac) return;
  const now = ac.currentTime;
  // 随连穿环数逐级升调（半音递升，像连击奖励一样越穿越爽）
  const pitchMul = Math.pow(1.05946, Math.min(10, Math.max(0, (combo || 1) - 1)));
  const notes = [523.25, 659.25, 783.99, 1046.5];
  for (let i = 0; i < notes.length; i++) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    const t = now + i * 0.04;
    osc.frequency.setValueAtTime(notes[i] * pitchMul, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.23);
  }
}

export function playCrash() {
  const ac = ensureCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(170, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.28);
  gain.gain.setValueAtTime(0.22, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  osc.connect(gain);
  gain.connect(master);
  osc.start(now);
  osc.stop(now + 0.31);
}

export function playWin() {
  const ac = ensureCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  for (let i = 0; i < notes.length; i++) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    const t = now + i * 0.08;
    osc.frequency.setValueAtTime(notes[i], t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.34);
  }
}
