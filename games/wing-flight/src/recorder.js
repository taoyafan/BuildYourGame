// 3D WebGL + 2D UI 合画高光海报与尾部短视频录制器（自动检测 MP4 编码，不支持时零开销回退海报）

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

// 轻量合画录屏器：
// 1) 环形帧缓存（32 帧 @ 8fps = 最近 4 秒）供复活弹窗 <canvas> 100% 必播动态回放（不受 WebView <video> 自动播放/CSP 限制）
// 2) 双路交错 MediaRecorder（优先 H.264 MP4）供 postNote(video_publish) 导出最后 4~8 秒真实视频
export function createHighlightRecorder(webglCanvas, uiCanvas) {
  const mimeCandidates = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4;codecs=h264', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=h264', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  let chosen = null;
  if (typeof window.MediaRecorder === 'function' &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function') {
    for (let i = 0; i < mimeCandidates.length; i++) {
      try {
        if (typeof window.MediaRecorder.isTypeSupported === 'function' &&
            window.MediaRecorder.isTypeSupported(mimeCandidates[i].mime)) {
          chosen = mimeCandidates[i];
          break;
        }
      } catch (e) {}
    }
  }

  const mimeType = chosen ? chosen.mime : '';
  const fileExt = chosen ? chosen.ext : null;

  const rw = 360;
  const rh = 640;
  const recCanvas = document.createElement('canvas');
  recCanvas.width = rw;
  recCanvas.height = rh;
  const recCtx = recCanvas.getContext('2d');

  // 环形预览帧缓存（180x320，最多 32 帧 ≈ 4 秒）
  const pw = 180;
  const ph = 320;
  const MAX_FRAMES = 32;
  let frameRing = [];
  let lastFrameMs = 0;

  const HALF_PERIOD = 4000;
  const FULL_PERIOD = 8000;
  let stream = null;
  let slots = [null, null];
  let running = false;
  let runStartMs = 0;
  let lastDraw = 0;

  function capturePreviewFrame() {
    const fc = document.createElement('canvas');
    fc.width = pw;
    fc.height = ph;
    const fctx = fc.getContext('2d');
    fctx.drawImage(recCanvas, 0, 0, pw, ph);
    frameRing.push(fc);
    if (frameRing.length > MAX_FRAMES) frameRing.shift();
  }

  function startSlot(idx) {
    if (!stream || !running || !mimeType) return;
    stopSlotSilent(idx);
    const chunks = [];
    const startedAt = performance.now();
    try {
      const rec = new window.MediaRecorder(stream, { mimeType, videoBitsPerSecond: 680000 });
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      rec.start();
      slots[idx] = { rec, chunks, startedAt };
    } catch (e) {
      slots[idx] = null;
    }
  }

  function stopSlotSilent(idx) {
    const s = slots[idx];
    slots[idx] = null;
    if (s && s.rec && s.rec.state !== 'inactive') {
      try { s.rec.onstop = null; s.rec.stop(); } catch (e) {}
    }
  }

  function start() {
    stopSilent();
    frameRing = [];
    lastFrameMs = 0;
    running = true;
    runStartMs = performance.now();
    try {
      drawCover(recCtx, webglCanvas, rw, rh);
      drawCover(recCtx, uiCanvas, rw, rh);
      capturePreviewFrame();
      if (mimeType) {
        stream = recCanvas.captureStream(16);
        startSlot(0);
      }
    } catch (e) {
      stream = null;
    }
  }

  function tick(nowMs) {
    if (!running) return;
    if (nowMs - lastDraw < 62) return;
    lastDraw = nowMs;
    try {
      drawCover(recCtx, webglCanvas, rw, rh);
      drawCover(recCtx, uiCanvas, rw, rh);
      if (nowMs - lastFrameMs >= 125) { // 8fps 环形预览帧
        lastFrameMs = nowMs;
        capturePreviewFrame();
      }
    } catch (e) {}

    if (stream) {
      if (!slots[1] && nowMs - runStartMs >= HALF_PERIOD) {
        startSlot(1);
      }
      for (let i = 0; i < 2; i++) {
        if (slots[i] && nowMs - slots[i].startedAt >= FULL_PERIOD) {
          startSlot(i);
        }
      }
    }
  }

  function stopSilent() {
    running = false;
    stopSlotSilent(0);
    stopSlotSilent(1);
    if (stream) {
      try {
        const tracks = stream.getTracks();
        for (let i = 0; i < tracks.length; i++) tracks[i].stop();
      } catch (e) {}
      stream = null;
    }
  }

  function exportBlob(blob, frames, resolve) {
    if (!blob || blob.size < 1024 || blob.size > 4 * 1024 * 1024) {
      resolve({ base64: null, ext: fileExt, frames });
      return;
    }
    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = typeof reader.result === 'string' ? reader.result : null;
        resolve({ base64, ext: fileExt, frames });
      };
      reader.onerror = () => resolve({ base64: null, ext: fileExt, frames });
      reader.readAsDataURL(blob);
    } catch (e) {
      resolve({ base64: null, ext: fileExt, frames });
    }
  }

  function stopAndExport() {
    return new Promise((resolve) => {
      running = false;
      const frames = frameRing.slice();
      frameRing = [];
      const now = performance.now();
      let pickIdx = -1;
      let bestDur = -1;
      for (let i = 0; i < 2; i++) {
        if (slots[i]) {
          const dur = now - slots[i].startedAt;
          if (dur > bestDur) {
            bestDur = dur;
            pickIdx = i;
          }
        }
      }
      const otherIdx = pickIdx === 0 ? 1 : 0;
      stopSlotSilent(otherIdx);

      const chosenSlot = pickIdx >= 0 ? slots[pickIdx] : null;
      slots[0] = null;
      slots[1] = null;

      const cleanupStream = () => {
        if (stream) {
          try {
            const tracks = stream.getTracks();
            for (let i = 0; i < tracks.length; i++) tracks[i].stop();
          } catch (e) {}
          stream = null;
        }
      };

      if (!chosenSlot || !chosenSlot.rec) {
        cleanupStream();
        resolve({ base64: null, ext: fileExt, frames });
        return;
      }

      const finish = () => {
        cleanupStream();
        const blob = chosenSlot.chunks.length > 0 ? new Blob(chosenSlot.chunks, { type: mimeType }) : null;
        exportBlob(blob, frames, resolve);
      };

      if (chosenSlot.rec.state === 'inactive') {
        finish();
        return;
      }
      chosenSlot.rec.onstop = finish;
      try {
        chosenSlot.rec.stop();
      } catch (e) {
        finish();
      }
    });
  }

  return {
    supported: !!mimeType,
    ext: fileExt,
    start,
    tick,
    stopAndExport,
  };
}
