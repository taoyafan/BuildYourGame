import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { encodePortableAvc, WIDTH as PREVIEW_W, HEIGHT as PREVIEW_H } from './portable-avc.js';

function drawCover(ctx, src, pw, ph) {
  if (!src || !src.width || !src.height) return;
  const scale = Math.max(pw / src.width, ph / src.height);
  const dw = src.width * scale;
  const dh = src.height * scale;
  ctx.drawImage(src, (pw - dw) * 0.5, (ph - dh) * 0.5, dw, dh);
}

// 合成 9:16 竖版发视频笔记封面（统一优先复用帅气穿环 3D 实机底图，其次取撞击前飞行帧）
export function captureCompositePoster(webglCanvas, uiCanvas, { gameTitle, dist, rings, reason, heroCanvas, clip }) {
  const pw = 540;
  const ph = 960;
  const off = document.createElement('canvas');
  off.width = pw;
  off.height = ph;
  const g = off.getContext('2d');
  if (!g) return '';

  if (heroCanvas) {
    g.drawImage(heroCanvas, 0, 0, pw, ph);
  } else if (clip && clip.count > 4) {
    const preFrame = Math.max(0, clip.count - Math.min(12, Math.floor(clip.count * 0.35)));
    clip.draw(g, preFrame);
  } else {
    drawCover(g, webglCanvas, pw, ph);
    drawCover(g, uiCanvas, pw, ph);
  }

  const topGrad = g.createLinearGradient(0, 0, 0, 170);
  topGrad.addColorStop(0, 'rgba(15, 32, 60, 0.72)');
  topGrad.addColorStop(1, 'rgba(15, 32, 60, 0)');
  g.fillStyle = topGrad;
  g.fillRect(0, 0, pw, 170);

  g.fillStyle = '#ffd32a';
  g.font = 'bold 21px sans-serif';
  g.textAlign = 'center';
  g.fillText(gameTitle + ' · 实机挑战', pw * 0.5, 48);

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
  g.fillText('💥 飞出 ' + dist + 'm · 连钻 ' + rings + ' 个金环', pw * 0.5, ph - 113);

  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.font = 'bold 19px sans-serif';
  g.fillText(reason || '打开小工具免费畅玩 · 看你能飞多远', pw * 0.5, ph - 48);

  try {
    return off.toDataURL('image/jpeg', 0.86);
  } catch (e) {
    return '';
  }
}

// 抓拍穿环/高空飞行时的纯 3D 帅气瞬间（供破纪录荣耀贺卡做真实场景底图）
export function snapshotHeroScene(webglCanvas) {
  const pw = 540;
  const ph = 960;
  const off = document.createElement('canvas');
  off.width = pw;
  off.height = ph;
  const g = off.getContext('2d');
  if (!g) return null;
  try {
    drawCover(g, webglCanvas, pw, ph);
    return off;
  } catch (e) {
    return null;
  }
}

// 合成 9:16 破纪录 / 高排名专属金色荣耀海报（真实 3D 帅气展翅实机底图 + 超大号荣耀文字）
export function captureRecordPoster(webglCanvas, { gameTitle, dist, rings, badgeTitle, heroCanvas, clip, footer, clearedStage, progressStage }) {
  const pw = 540;
  const ph = 960;
  const off = document.createElement('canvas');
  off.width = pw;
  off.height = ph;
  const g = off.getContext('2d');
  if (!g) return '';

  // 1. 优先用穿环瞬间抓拍的 3D 帅气飞行图；其次取 clip 撞击前约 1.5 秒飞行帧；最后兜底当前画布
  if (heroCanvas) {
    g.drawImage(heroCanvas, 0, 0, pw, ph);
  } else if (clip && clip.count > 6) {
    const midFrame = Math.max(0, clip.count - Math.min(18, Math.floor(clip.count * 0.45)));
    clip.draw(g, midFrame);
  } else {
    drawCover(g, webglCanvas, pw, ph);
  }

  // 2. 上下通透压暗渐变，中间 55% 完整保留清晰 3D 展翅游戏场景！
  const topGrad = g.createLinearGradient(0, 0, 0, 290);
  topGrad.addColorStop(0, 'rgba(13, 30, 58, 0.86)');
  topGrad.addColorStop(0.75, 'rgba(13, 30, 58, 0.45)');
  topGrad.addColorStop(1, 'rgba(13, 30, 58, 0)');
  g.fillStyle = topGrad;
  g.fillRect(0, 0, pw, 290);

  const botGrad = g.createLinearGradient(0, ph - 380, 0, ph);
  botGrad.addColorStop(0, 'rgba(13, 30, 58, 0)');
  botGrad.addColorStop(0.32, 'rgba(13, 30, 58, 0.62)');
  botGrad.addColorStop(1, 'rgba(13, 30, 58, 0.94)');
  g.fillStyle = botGrad;
  g.fillRect(0, ph - 380, pw, 380);

  // 3. 金色荣耀双边框
  const accent = (clearedStage || progressStage) === 2 ? '#71f5f4' : '#ffd32a';
  g.strokeStyle = accent;
  g.lineWidth = 8;
  g.strokeRect(18, 18, pw - 36, ph - 36);

  // 4. 顶部大字游戏名与超大金色荣耀徽章
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.font = '900 36px sans-serif';
  g.fillText(gameTitle, pw * 0.5, 86);

  g.fillStyle = accent;
  g.fillRect(42, 112, pw - 84, 80);
  g.fillStyle = '#172338';
  g.font = '900 36px sans-serif';
  g.fillText(badgeTitle || '🔥 刷新个人纪录！', pw * 0.5, 165);

  // 5. 底部超大号里程与连钻环战绩（带微描边在任何背景下都清晰）
  g.fillStyle = '#ffffff';
  g.font = '900 126px sans-serif';
  const result = progressStage ? progressStage + '-' + rings : clearedStage ? rings + ' / ' + rings : dist + 'm';
  g.fillText(result, pw * 0.5, ph - 210, pw - 76);

  g.fillStyle = accent;
  g.font = '900 36px sans-serif';
  const caption = progressStage ? '已穿过 ' + rings + ' 个金环 · 你飞到哪了？' :
    clearedStage ? '金环全过 · ' + clearedStage + '-' + rings : '连钻 ' + rings + ' 个金环 · 谁来破我纪录？';
  g.fillText(caption,
    pw * 0.5, ph - 134, pw - 68);

  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.font = 'bold 24px sans-serif';
  g.fillText(footer || '打开小工具免费畅玩', pw * 0.5, ph - 72);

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
const MAX_GOPS = 5;            // 保留最近 5 个 GOP（8~10 秒）

const PREVIEW_FPS = 12;
const PREVIEW_CAP = PREVIEW_FPS * 4; // 360×640，四秒预览约 42 MiB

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

// 每次录制独占编码器、回调与帧缓存。flush 完成后再取元数据和尾帧。
function createAvcSession(width, height, fps, bitrate) {
  const gops = [];
  let meta, encoder, failed = false, frames = 0;
  function close() {
    try { if (encoder && encoder.state !== 'closed') encoder.close(); } catch {}
  }
  try {
    encoder = new VideoEncoder({
      output(chunk, config) {
        if (config?.decoderConfig) meta = config;
        if (chunk.type === 'key') {
          gops.push([]);
          if (gops.length > MAX_GOPS) gops.shift();
        }
        if (!gops.length) return;
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        gops[gops.length-1].push({ data, type: chunk.type, duration: chunk.duration });
      },
      error() { failed = true; },
    });
    encoder.configure({ codec: 'avc1.42001f', width, height, bitrate, framerate: fps, avc: { format: 'avc' } });
  } catch {
    close();
    return null;
  }
  return {
    close,
    get failed() { return failed || encoder.state !== 'configured'; },
    get busy() { return encoder.encodeQueueSize >= 8; },
    encode(canvas) {
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(frames * 1e6 / fps), duration: Math.round(1e6 / fps),
      });
      try {
        encoder.encode(frame, { keyFrame: frames % (fps * 2) === 0 });
        frames++;
      } finally { frame.close(); }
    },
    async finish() {
      let timer;
      try {
        if (!frames || failed || encoder.state !== 'configured') return null;
        const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(false), 2500); });
        const done = await Promise.race([encoder.flush().then(() => true), timeout]);
        if (!done || failed || !gops.length || !meta) return null;
        return { gops, meta, width, height, fps };
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
        close();
      }
    },
  };
}

export function createHighlightRecorder(webglCanvas, uiCanvas, encodeVideo = true) {
  const hasWebCodecs = encodeVideo && typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';

  // 预览和重新编码共用环形帧缓存。
  const previewSheets = [];
  const previewIndexRing = new Uint16Array(PREVIEW_CAP);
  let pNext = 0;
  let pLastSlot = -1;
  let pElapsed = 0;

  // 实时 720P H.264 GOP 环形缓存
  let hdCtx = null;
  let session = null;
  let hdElapsed = 0;
  let hdLastSlot = -1;
  let recording = false;
  let previousTime = 0;

  function discard() {
    recording = false;
    session?.close();
    session = null;
  }

  function start() {
    discard();
    recording = true;
    pNext = 0;
    pLastSlot = -1;
    pElapsed = 0;
    previousTime = 0;
    hdElapsed = 0;
    hdLastSlot = -1;
    if (hasWebCodecs) session = createAvcSession(HD_WIDTH, HD_HEIGHT, HD_FPS, 4200000);
  }

  function tick(now) {
    if (!recording) return;
    const dt = previousTime > 0 ? Math.min(50, Math.max(0, now - previousTime)) : 0;
    previousTime = now;

    if (session && !session.failed) {
      hdElapsed += dt;
      const slot = Math.floor(hdElapsed * HD_FPS / 1000);
      if (slot > hdLastSlot && !session.busy) {
        hdLastSlot = slot;
        try {
          if (!hdCtx) hdCtx = surface(HD_WIDTH, HD_HEIGHT);
          drawComposite(hdCtx, webglCanvas, uiCanvas, HD_WIDTH, HD_HEIGHT);
          session.encode(hdCtx.canvas);
        } catch {
          session.close();
          session = null;
        }
      }
    }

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
    // 即使玩家跳过分享，也立即排空并释放本局资源。
    const pending = session?.finish();
    session = null;
    if (pLastSlot < 1 && !pending) return null;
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
      flushHdGops: () => pending,
    };
  }

  return { start, tick, stop, discard };
}

function createMuxer(width, height, fps) {
  return new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: fps || HD_FPS },
    fastStart: 'in-memory',
  });
}

function muxAvc({ gops, meta, width, height, fps }) {
  const muxer = createMuxer(width, height, fps);
  const frameDur = Math.round(1e6 / fps);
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

async function retryPreview(clip) {
  const session = createAvcSession(PREVIEW_W, PREVIEW_H, clip.fps, 1600000);
  if (!session) return null;
  try {
    const ctx = surface(PREVIEW_W, PREVIEW_H);
    const deadline = performance.now() + 3500;
    for (let i = 0; i < clip.count; i++) {
      while (session.busy && !session.failed && !clip.cancelled) {
        if (performance.now() > deadline) return null;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      if (clip.cancelled || session.failed) return null;
      clip.draw(ctx, i);
      session.encode(ctx.canvas);
    }
    return await session.finish();
  } finally { session.close(); }
}

export async function exportHighlight(clip) {
  if (!clip || clip.cancelled) return null;
  for (const mode of ['live', 'retry', 'portable']) {
    if (clip.cancelled) return null;
    try {
      let blob;
      if (mode === 'portable') {
        if (clip.count < 2) return null;
        blob = await encodePortableAvc(clip, (w,h) => createMuxer(w,h,clip.fps));
      } else {
        const video = mode === 'live' ? await clip.flushHdGops?.() :
          clip.count > 1 ? await retryPreview(clip) : null;
        if (!video || clip.cancelled) continue;
        blob = muxAvc(video);
      }
      const data = await readMp4(blob);
      if (clip.cancelled) return null;
      console.info('[flight-video]', mode, mode === 'live' ? HD_WIDTH : PREVIEW_W, blob.size);
      return data;
    } catch (error) {
      console.warn('[flight-video]', mode, error?.name);
    }
  }
  return null;
}
