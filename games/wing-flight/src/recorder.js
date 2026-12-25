import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { encodePortableAvc } from './portable-avc.js';

function drawCover(ctx, src, pw, ph) {
  if (!src || !src.width || !src.height) return;
  const scale = Math.max(pw / src.width, ph / src.height);
  const dw = src.width * scale;
  const dh = src.height * scale;
  ctx.drawImage(src, (pw - dw) * 0.5, (ph - dh) * 0.5, dw, dh);
}

// 合成 9:16 竖版翻车高光海报 / 视频封面（同时包含 3D 实机画面 + 2D 体力条与左右圆形把手）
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
  g.fillText(reason || '左手控左翅右手控右翅，你能飞多远？', pw * 0.5, ph - 48);

  try {
    return off.toDataURL('image/jpeg', 0.86);
  } catch (e) {
    return '';
  }
}

// 合成 9:16 破纪录 / 高排名专属金色荣耀奖状海报（纯定制高颜值构图 + 超大号字，不截死亡瞬间）
export function captureRecordPoster(_webglCanvas, { dist, rings, badgeTitle }) {
  const pw = 540;
  const ph = 960;
  const off = document.createElement('canvas');
  off.width = pw;
  off.height = ph;
  const g = off.getContext('2d');
  if (!g) return '';

  // 1. 明亮晴空朝霞渐变背景
  const bg = g.createLinearGradient(0, 0, 0, ph);
  bg.addColorStop(0, '#0f2c59');
  bg.addColorStop(0.42, '#1d6fd1');
  bg.addColorStop(0.78, '#58b4ff');
  bg.addColorStop(1, '#ffd97d');
  g.fillStyle = bg;
  g.fillRect(0, 0, pw, ph);

  // 2. 中心金色放射荣耀光芒
  g.save();
  g.translate(pw * 0.5, ph * 0.46);
  for (let i = 0; i < 16; i++) {
    g.rotate(Math.PI / 8);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-34, -560);
    g.lineTo(34, -560);
    g.closePath();
    g.fillStyle = 'rgba(255, 232, 130, 0.11)';
    g.fill();
  }
  g.restore();

  // 3. 金色荣耀双边框
  g.strokeStyle = 'rgba(255, 211, 42, 0.92)';
  g.lineWidth = 8;
  g.strokeRect(20, 20, pw - 40, ph - 40);
  g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  g.lineWidth = 2;
  g.strokeRect(32, 32, pw - 64, ph - 64);

  // 4. 顶部大字游戏名与超大荣耀头衔徽章
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.font = '900 34px sans-serif';
  g.fillText('我要飞着下班', pw * 0.5, 96);

  g.fillStyle = '#ffd32a';
  g.fillRect(46, 128, pw - 92, 84);
  g.fillStyle = '#172338';
  g.font = '900 38px sans-serif';
  g.fillText(badgeTitle || '🔥 刷新个人纪录！', pw * 0.5, 184);

  // 5. 居中大白翅膀勋章插画
  g.save();
  g.translate(pw * 0.5, 368);
  g.beginPath();
  g.arc(0, 0, 108, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 255, 255, 0.16)';
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = '#ffd32a';
  g.stroke();
  // 左右大白双翼剪影
  for (let side = -1; side <= 1; side += 2) {
    g.save();
    g.scale(side, 1);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(14, 18);
    g.quadraticCurveTo(90, -88, 178, -54);
    g.quadraticCurveTo(140, -10, 96, -2);
    g.quadraticCurveTo(146, 12, 124, 38);
    g.quadraticCurveTo(84, 34, 54, 42);
    g.quadraticCurveTo(78, 62, 42, 68);
    g.quadraticCurveTo(22, 54, 14, 18);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.fillStyle = '#ffd32a';
  g.font = '900 54px sans-serif';
  g.fillText('🏆', 0, 20);
  g.restore();

  // 6. 超大号里程与穿环战绩
  g.fillStyle = '#ffffff';
  g.font = '900 124px sans-serif';
  g.fillText(dist + 'm', pw * 0.5, 625);

  g.fillStyle = '#fff5b8';
  g.font = '900 36px sans-serif';
  g.fillText('连钻 ' + rings + ' 个金色续命环', pw * 0.5, 696);

  // 7. 底部大字挑衅栏
  g.fillStyle = 'rgba(15, 32, 60, 0.82)';
  g.fillRect(46, ph - 186, pw - 92, 108);
  g.fillStyle = '#ffd32a';
  g.font = '900 32px sans-serif';
  g.fillText('谁能破我下班纪录？', pw * 0.5, ph - 134);
  g.fillStyle = '#ffffff';
  g.font = 'bold 24px sans-serif';
  g.fillText('小红书搜小工具 · 我要飞着下班', pw * 0.5, ph - 96);

  try {
    return off.toDataURL('image/jpeg', 0.9);
  } catch (e) {
    return '';
  }
}

// 720P 高清 8~10 秒实时 H.264 环形录屏（支持 VideoEncoder 时实时编码压缩包，内存仅 ~2.5MB 且翻车秒出；老旧 WebView 自动降级 portable-avc）
const HD_FPS = 24;
const HD_WIDTH = 720;
const HD_HEIGHT = 1280;
const GOP_FRAMES = HD_FPS * 2; // 每 2 秒一个关键帧 GOP
const MAX_GOPS = 5;            // 保留最近 5 个 GOP（8~10 秒）

const PREVIEW_FPS = 12;
const PREVIEW_W = 270;
const PREVIEW_H = 480;
const PREVIEW_CAP = PREVIEW_FPS * 8; // 8 秒循环回放预览

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { alpha: false });
}

function drawComposite(ctx, webglCanvas, uiCanvas, w, h) {
  drawCover(ctx, webglCanvas, w, h);
  const scale = Math.min(w / uiCanvas.width, h / uiCanvas.height);
  const dw = uiCanvas.width * scale;
  const dh = uiCanvas.height * scale;
  ctx.drawImage(uiCanvas, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

export function createHighlightRecorder(webglCanvas, uiCanvas) {
  const hasWebCodecs = typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';

  // 轻量 8 秒预览环形帧表（12fps × 8s = 96 帧，每张 270×480）
  const previewSheets = [];
  const previewIndexRing = new Uint16Array(PREVIEW_CAP);
  let pNext = 0;
  let pLastSlot = -1;
  let pElapsed = 0;

  // 实时 720P H.264 GOP 环形缓存
  let hdCtx = null;
  let encoder = null;
  let hdFrameIndex = 0;
  let hdElapsed = 0;
  let hdLastSlot = -1;
  let gops = [];
  let currentGop = null;
  let codecMeta = null;
  let encodeFailed = false;

  let recording = false;
  let previousTime = 0;

  function closeEncoder() {
    if (encoder) {
      try {
        if (encoder.state !== 'closed') encoder.close();
      } catch (e) {}
      encoder = null;
    }
  }

  function startEncoder() {
    closeEncoder();
    gops = [];
    currentGop = null;
    codecMeta = null;
    encodeFailed = false;
    hdFrameIndex = 0;
    hdElapsed = 0;
    hdLastSlot = -1;
    if (!hasWebCodecs) return;
    try {
      if (!hdCtx) hdCtx = surface(HD_WIDTH, HD_HEIGHT);
      encoder = new VideoEncoder({
        output(chunk, meta) {
          if (meta && meta.decoderConfig) codecMeta = meta;
          const buf = new Uint8Array(chunk.byteLength);
          chunk.copyTo(buf);
          const item = {
            type: chunk.type,
            duration: chunk.duration || Math.round(1e6 / HD_FPS),
            data: buf,
          };
          if (chunk.type === 'key' || !currentGop) {
            currentGop = [item];
            gops.push(currentGop);
            if (gops.length > MAX_GOPS) gops.shift();
          } else {
            currentGop.push(item);
          }
        },
        error() {
          encodeFailed = true;
        },
      });
      encoder.configure({
        codec: 'avc1.42001f',
        width: HD_WIDTH,
        height: HD_HEIGHT,
        bitrate: 2800000,
        framerate: HD_FPS,
        avc: { format: 'avc' },
      });
    } catch (e) {
      encodeFailed = true;
      closeEncoder();
    }
  }

  function start() {
    recording = true;
    pNext = 0;
    pLastSlot = -1;
    pElapsed = 0;
    previousTime = 0;
    startEncoder();
  }

  function tick(now) {
    if (!recording) return;
    const dt = previousTime > 0 ? Math.min(50, Math.max(0, now - previousTime)) : 0;
    previousTime = now;

    // 1. 实时 720P 硬件 H.264 编码
    if (encoder && !encodeFailed && encoder.state === 'configured') {
      hdElapsed += dt;
      const slot = Math.floor(hdElapsed * HD_FPS / 1000);
      if (slot > hdLastSlot && encoder.encodeQueueSize < 8) {
        hdLastSlot = slot;
        try {
          drawComposite(hdCtx, webglCanvas, uiCanvas, HD_WIDTH, HD_HEIGHT);
          const frame = new VideoFrame(hdCtx.canvas, {
            timestamp: Math.round(hdFrameIndex * 1e6 / HD_FPS),
            duration: Math.round(1e6 / HD_FPS),
          });
          try {
            encoder.encode(frame, { keyFrame: hdFrameIndex % GOP_FRAMES === 0 });
            hdFrameIndex++;
          } finally {
            frame.close();
          }
        } catch (e) {
          encodeFailed = true;
          closeEncoder();
        }
      }
    }

    // 2. 8 秒 12fps 预览环形帧表（6×4 每张 24 帧 = 2 秒，共 4 张）
    pElapsed += dt;
    const pSlot = Math.floor(pElapsed * PREVIEW_FPS / 1000);
    if (pSlot === pLastSlot) return;
    const index = pNext;
    pNext = (pNext + 1) % PREVIEW_CAP;
    const sheetIdx = Math.floor(index / 24);
    const localIdx = index % 24;
    const x = (localIdx % 6) * PREVIEW_W;
    const y = Math.floor(localIdx / 6) * PREVIEW_H;
    try {
      if (!previewSheets[sheetIdx]) previewSheets[sheetIdx] = surface(PREVIEW_W * 6, PREVIEW_H * 4);
      const ctx = previewSheets[sheetIdx];
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.rect(0, 0, PREVIEW_W, PREVIEW_H);
      ctx.clip();
      drawComposite(ctx, webglCanvas, uiCanvas, PREVIEW_W, PREVIEW_H);
      ctx.restore();
      if (pLastSlot >= 0) {
        for (let i = pLastSlot + 1; i < pSlot; i++) {
          previewIndexRing[i % PREVIEW_CAP] = previewIndexRing[pLastSlot % PREVIEW_CAP];
        }
      }
      previewIndexRing[pSlot % PREVIEW_CAP] = index;
      pLastSlot = pSlot;
    } catch (e) {
      previewSheets[sheetIdx] = null;
    }
  }

  function stop() {
    recording = false;
    const activeEncoder = encoder;
    encoder = null;
    const capturedGops = gops;
    const capturedMeta = codecMeta;
    const hadError = encodeFailed;
    gops = [];
    currentGop = null;

    if (pLastSlot < 1 && (!capturedGops || capturedGops.length === 0)) {
      if (activeEncoder && activeEncoder.state !== 'closed') {
        try { activeEncoder.close(); } catch (e) {}
      }
      return null;
    }

    const count = pLastSlot >= 1 ? Math.min(PREVIEW_CAP, pLastSlot + 1) : 0;
    const first = pLastSlot + 1 - count;

    return {
      count,
      fps: PREVIEW_FPS,
      cancelled: false,
      draw(ctx, frame) {
        if (count <= 0) return;
        const index = previewIndexRing[(first + frame) % PREVIEW_CAP];
        const sh = previewSheets[Math.floor(index / 24)];
        if (!sh) return;
        const localIdx = index % 24;
        ctx.drawImage(
          sh.canvas,
          (localIdx % 6) * PREVIEW_W,
          Math.floor(localIdx / 6) * PREVIEW_H,
          PREVIEW_W,
          PREVIEW_H,
          0,
          0,
          ctx.canvas.width,
          ctx.canvas.height
        );
      },
      async flushHdGops() {
        if (!activeEncoder || hadError) return null;
        try {
          if (activeEncoder.state === 'configured') {
            await activeEncoder.flush();
          }
        } catch (e) {
          return null;
        } finally {
          try {
            if (activeEncoder.state !== 'closed') activeEncoder.close();
          } catch (e) {}
        }
        if (!capturedGops.length || !capturedMeta) return null;
        return { gops: capturedGops, meta: capturedMeta };
      },
    };
  }

  return { start, tick, stop };
}

function createMuxer(width, height, fps) {
  return new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: fps || HD_FPS },
    fastStart: 'in-memory',
  });
}

function muxHdGops({ gops, meta }) {
  const muxer = createMuxer(HD_WIDTH, HD_HEIGHT, HD_FPS);
  const frameDur = Math.round(1e6 / HD_FPS);
  let ts = 0;
  let firstChunk = true;
  for (let g = 0; g < gops.length; g++) {
    const list = gops[g];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      muxer.addVideoChunkRaw(
        c.data,
        c.type,
        ts,
        c.duration || frameDur,
        firstChunk ? meta : undefined
      );
      firstChunk = false;
      ts += c.duration || frameDur;
    }
  }
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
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
  if (!clip || clip.cancelled) return null;
  // 1. 优先直接封装已实时编码好的 720P 8~10 秒 H.264 压缩包（几乎 0 等待！）
  if (typeof clip.flushHdGops === 'function') {
    try {
      const hd = await clip.flushHdGops();
      if (hd && !clip.cancelled) {
        const blob = muxHdGops(hd);
        return await readMp4(blob);
      }
    } catch (e) {}
  }
  // 2. 老旧不支持 WebCodecs 的 WebView 降级走 portable-avc 兜底
  if (clip.count > 1 && !clip.cancelled) {
    try {
      const blob = await encodePortableAvc(clip, (w, h) => createMuxer(w, h, clip.fps));
      if (!clip.cancelled) return await readMp4(blob);
    } catch (e) {}
  }
  return null;
}
