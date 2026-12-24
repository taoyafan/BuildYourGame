import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { encodePortableAvc } from './portable-avc.js';

function drawCover(ctx, src, pw, ph) {
  if (!src || !src.width || !src.height) return;
  const scale = Math.max(pw / src.width, ph / src.height);
  const dw = src.width * scale;
  const dh = src.height * scale;
  ctx.drawImage(src, (pw - dw) * 0.5, (ph - dh) * 0.5, dw, dh);
}

// 合成 9:16 竖版翻车高光海报（同时包含 3D 实机画面 + 2D 体力条与左右圆形把手）
export function captureCompositePoster(webglCanvas, uiCanvas, { dist, rings, reason }) {
  const pw = 540;
  const ph = 960;
  const off = document.createElement('canvas');
  off.width = pw;
  off.height = ph;
  const g = off.getContext('2d');
  if (!g) return '';

  drawCover(g, webglCanvas, pw, ph);
  drawCover(g, uiCanvas, pw, ph);

  const topGrad = g.createLinearGradient(0, 0, 0, 170);
  topGrad.addColorStop(0, 'rgba(15, 32, 60, 0.72)');
  topGrad.addColorStop(1, 'rgba(15, 32, 60, 0)');
  g.fillStyle = topGrad;
  g.fillRect(0, 0, pw, 170);

  g.fillStyle = '#ffd32a';
  g.font = 'bold 21px sans-serif';
  g.textAlign = 'center';
  g.fillText('我要飞着下班 · 实机挑战', pw * 0.5, 48);

  g.fillStyle = '#ffffff';
  g.font = '900 32px sans-serif';
  g.fillText('假如长了翅膀，但没给说明书', pw * 0.5, 92);

  const botGrad = g.createLinearGradient(0, ph - 240, 0, ph);
  botGrad.addColorStop(0, 'rgba(15, 32, 60, 0)');
  botGrad.addColorStop(1, 'rgba(15, 32, 60, 0.88)');
  g.fillStyle = botGrad;
  g.fillRect(0, ph - 240, pw, 240);

  g.fillStyle = '#ff2e4c';
  g.fillRect(42, ph - 156, pw - 84, 68);
  g.fillStyle = '#ffffff';
  g.font = '900 28px sans-serif';
  g.fillText('💥 飞出 ' + dist + 'm · 连钻 ' + rings + ' 个续命环', pw * 0.5, ph - 113);

  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.font = 'bold 19px sans-serif';
  g.fillText(reason || '左手控左翅右手控右翅，你能活过 3 秒吗？', pw * 0.5, ph - 48);

  try {
    return off.toDataURL('image/jpeg', 0.84);
  } catch (e) {
    return '';
  }
}

const FPS = 24;
const WIDTH = 270;
const HEIGHT = 480;
const CAPACITY = FPS * 4;

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { alpha: false });
}

// 每秒一张 6×4 的帧表。只在飞行中合画，翻车后由同一组帧驱动预览与导出。
export function createHighlightRecorder(webglCanvas, uiCanvas) {
  const sheets = [];
  const frames = new Uint8Array(CAPACITY);
  let next = 0;
  let recording = false;
  let elapsed = 0;
  let last = -1;
  let previousTime = 0;

  function start() {
    recording = true;
    next = 0;
    elapsed = 0;
    last = -1;
  }

  function tick(now) {
    if (!recording) return;
    if (last >= 0) elapsed += Math.min(50, Math.max(0, now - previousTime));
    previousTime = now;
    const slot = Math.floor(elapsed * FPS / 1000);
    if (last === slot) return;
    const index = next;
    next = (next + 1) % CAPACITY;
    const sheet = Math.floor(index / FPS);
    const x = (index % 6) * WIDTH;
    const y = Math.floor((index % FPS) / 6) * HEIGHT;
    try {
      if (!sheets[sheet]) sheets[sheet] = surface(WIDTH * 6, HEIGHT * 4);
      const ctx = sheets[sheet];
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.rect(0, 0, WIDTH, HEIGHT);
      ctx.clip();
      drawCover(ctx, webglCanvas, WIDTH, HEIGHT);
      // 长屏手机上下会被裁切，单独等比缩放 HUD，保留里程和两侧把手。
      const scale = Math.min(WIDTH / uiCanvas.width, HEIGHT / uiCanvas.height);
      const w = uiCanvas.width * scale, h = uiCanvas.height * scale;
      ctx.drawImage(uiCanvas, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
      ctx.restore();
      // 漏采的时间点沿用上一帧，只存索引，避免在帧表之间反复复制。
      for (let i = last + 1; i < slot; i++) frames[i % CAPACITY] = frames[last % CAPACITY];
      frames[slot % CAPACITY] = index;
      last = slot;
    } catch (e) {
      sheets[sheet] = null;
      recording = false;
      last = -1;
    }
  }

  function stop() {
    recording = false;
    if (last < 1) return null;
    const count = Math.min(CAPACITY, last + 1);
    const first = last + 1 - count;
    return {
      count, fps: FPS, cancelled: false,
      draw(ctx, frame) {
        const index = frames[(first + frame) % CAPACITY];
        ctx.drawImage(sheets[Math.floor(index / FPS)].canvas,
          (index % 6) * WIDTH, Math.floor((index % FPS) / 6) * HEIGHT,
          WIDTH, HEIGHT, 0, 0, ctx.canvas.width, ctx.canvas.height);
      },
    };
  }

  return { start, tick, stop };
}

function createMuxer(width, height) {
  return new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: FPS },
    fastStart: 'in-memory',
  });
}

async function encodeFrames(clip) {
  const ctx = surface(WIDTH, HEIGHT);
  const muxer = createMuxer(WIDTH, HEIGHT);
  let written = 0;
  let failure;
  const encoder = new VideoEncoder({
    output(chunk, meta) {
      try {
        muxer.addVideoChunk(chunk, meta);
        written++;
      } catch (e) { failure = e; }
    },
    error(e) { failure = e; },
  });
  const timeout = setTimeout(() => {
    if (encoder.state !== 'closed') encoder.close();
  }, 6000);
  try {
    encoder.configure({
      codec: 'avc1.42001f', width: WIDTH, height: HEIGHT, bitrate: 1200000,
      framerate: FPS, avc: { format: 'avc' },
    });
    for (let i = 0; i < clip.count; i++) {
      if (clip.cancelled || failure) throw failure || new Error('cancelled');
      clip.draw(ctx, i);
      const frame = new VideoFrame(ctx.canvas, {
        timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS),
      });
      try {
        encoder.encode(frame, { keyFrame: i % FPS === 0 });
      } finally {
        frame.close();
      }
      if (i % 12 === 11) await encoder.flush();
    }
    await encoder.flush();
    if (failure || written !== clip.count) throw new Error('Incomplete AVC');
    muxer.finalize();
    return new Blob([muxer.target.buffer], { type: 'video/mp4' });
  } finally {
    clearTimeout(timeout);
    if (encoder.state !== 'closed') encoder.close();
  }
}

function readMp4(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const data = reader.result;
      const header = atob(data.slice(data.indexOf(',') + 1, data.indexOf(',') + 17));
      if (blob.size < 1024 || header.slice(4, 8) !== 'ftyp') reject(new Error('Invalid MP4'));
      else resolve(data);
    };
    reader.readAsDataURL(blob);
  });
}

export async function exportHighlight(clip) {
  const encoders = typeof VideoEncoder === 'function' && typeof VideoFrame === 'function'
    ? [encodeFrames, encodePortableAvc] : [encodePortableAvc];
  for (const encode of encoders) {
    if (clip.cancelled) return null;
    try {
      const blob = await encode(clip, createMuxer);
      if (!clip.cancelled) return await readMp4(blob);
    } catch (e) {
      // 容器的编码能力因设备而异，继续尝试下一种 MP4 编码方式。
    }
  }
  return null;
}
