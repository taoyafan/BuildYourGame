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

// 轻量合画录屏器：优先 MP4，安卓 WebView 自动尝试 WebM，录制最近 ~5 秒（含 3D + 左右圆形把手）
export function createHighlightRecorder(webglCanvas, uiCanvas) {
  const mimeCandidates = [
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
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

  if (!chosen) {
    return {
      supported: false,
      ext: null,
      start() {},
      tick() {},
      async stopAndExport() { return null; },
    };
  }

  const mimeType = chosen.mime;
  const fileExt = chosen.ext;

  const rw = 360;
  const rh = 640;
  const recCanvas = document.createElement('canvas');
  recCanvas.width = rw;
  recCanvas.height = rh;
  const recCtx = recCanvas.getContext('2d');

  let recorder = null;
  let chunks = [];
  let running = false;
  let lastDraw = 0;

  function start() {
    stopSilent();
    chunks = [];
    try {
      const stream = recCanvas.captureStream(18);
      recorder = new window.MediaRecorder(stream, { mimeType, videoBitsPerSecond: 900000 });
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
          // 只保留最近 3 个 2 秒切片（约 4~6 秒），控制内存与体积
          if (chunks.length > 3) chunks.shift();
        }
      };
      recorder.start(2000);
      running = true;
    } catch (e) {
      running = false;
      recorder = null;
    }
  }

  function tick(nowMs) {
    if (!running) return;
    if (nowMs - lastDraw < 55) return; // ~18fps 省电省 GPU
    lastDraw = nowMs;
    try {
      drawCover(recCtx, webglCanvas, rw, rh);
      drawCover(recCtx, uiCanvas, rw, rh);
    } catch (e) {}
  }

  function stopSilent() {
    running = false;
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch (e) {}
    }
    recorder = null;
  }

  function stopAndExport() {
    return new Promise((resolve) => {
      if (!running || !recorder) {
        resolve(null);
        return;
      }
      running = false;
      const cur = recorder;
      recorder = null;
      const finalize = () => {
        if (!chunks.length) {
          resolve(null);
          return;
        }
        try {
          const blob = new Blob(chunks, { type: mimeType });
          chunks = [];
          if (blob.size > 4 * 1024 * 1024) {
            resolve(null);
            return;
          }
          const blobUrl = URL.createObjectURL(blob);
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64 = typeof reader.result === 'string' ? reader.result : null;
            if (!base64) {
              try { URL.revokeObjectURL(blobUrl); } catch (e) {}
              resolve(null);
              return;
            }
            resolve({ base64, blobUrl, ext: fileExt });
          };
          reader.onerror = () => {
            try { URL.revokeObjectURL(blobUrl); } catch (e) {}
            resolve(null);
          };
          reader.readAsDataURL(blob);
        } catch (e) {
          resolve(null);
        }
      };
      cur.onstop = finalize;
      try {
        if (cur.state !== 'inactive') cur.stop();
        else finalize();
      } catch (e) {
        resolve(null);
      }
    });
  }

  return {
    supported: true,
    ext: fileExt,
    start,
    tick,
    stopAndExport,
  };
}
