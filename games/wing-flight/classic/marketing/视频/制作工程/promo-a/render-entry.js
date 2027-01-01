import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { createFlightState, resetRun, stepFlight } from '../../../../src/flight-physics.js';
import { createScene3D } from '../../../../../shared/src/scene3d.js';
import { theme } from '../../../../src/sakura.js';
import { createCanvasUI } from '../../../../src/canvas-ui.js';

const W = 1080;
const H = 1920;
const FPS = 60;
const DT = 1 / FPS;

function logServer(msg) {
  fetch('/log', { method: 'POST', body: String(msg) }).catch(() => {});
}

function drawCaption(ctx, text, subText, alpha, accent) {
  if (!text || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 顶部醒目小红书风格描边大字（1080×1920 比例，避开顶部 HUD 胶囊）
  const y = 331;
  ctx.font = '900 66px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(18, 28, 52, 0.92)';
  ctx.strokeText(text, W * 0.5, y, W - 84);
  ctx.fillStyle = accent || '#ffe24a';
  ctx.fillText(text, W * 0.5, y, W - 84);

  if (subText) {
    ctx.font = '900 48px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(18, 28, 52, 0.9)';
    ctx.strokeText(subText, W * 0.5, y + 82, W - 96);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(subText, W * 0.5, y + 82, W - 96);
  }
  ctx.restore();
}

// 时间以每局起飞为零点，单位为秒。升降控制双手共同动作，转向控制两手高度差。
const takes = [
  // 向右转过头，反向拉回时仍有横向惯性。
  {
    seed: 251, preRoll: 0, tail: 29,
    lift: [
      [0, 0], [0.17, 0], [0.58, 0.53], [0.92, -0.45],
      [1.36, 0.02], [1.64, 0.04], [2.03, 0.25], [2.4, -0.26],
      [2.74, 0.04], [3.28, -0.05], [3.59, 0.27], [3.99, 0.12],
    ],
    bank: [
      [0, 0], [0.2, 0.02], [0.62, 0.45], [1.05, 0.432],
      [1.645, 0.08], [2.045, -0.608], [2.425, -0.8], [2.81, -0.8],
      [3.23, -0.59], [3.58, -0.16], [3.93, 0.08],
    ],
  },
  // 连续拍翅、收翅下降、补两拍回升，迎着左侧风往右救。
  {
    seed: 441, preRoll: 47, tail: 60,
    lift: [
      [0, 0], [0.38, 0.95], [0.88, 0.95], [1.38, -0.62],
      [1.86, 0.62], [2.28, -0.68], [2.76, 0.61], [3.14, -0.65],
      [3.61, 0.09], [4.37, 0.97], [5.46, 0.97], [5.99, -0.42],
      [6.53, 0.58], [7.03, -0.59], [7.56, 0.02], [8.1, 0.11],
      [8.58, 0.48], [9.24, 0.46], [9.84, 0.04], [10.23, -0.05],
      [10.7, 0.12], [11.12, -0.1], [11.51, 0.12],
    ],
    bank: [
      [0, 0], [1, 0], [1.44, 0.26], [1.95, 0.18],
      [2.6, -0.18], [3.2, -0.17], [3.95, 0.06], [4.46, 0],
      [5.35, 0], [5.91, 0.26], [6.12, 0.14], [6.74, -0.21],
      [7.22, -0.49], [7.83, -0.3528], [8.28, -0.09], [8.89, 0.11],
      [9.43, 0.5002], [10.04, 0.82], [10.97, 0.78], [11.41, 0.93],
      [12, 0.83],
    ],
  },
];

function sample(points, time) {
  for (let i = 1; i < points.length; i++) {
    const [start, from] = points[i - 1];
    const [end, to] = points[i];
    if (time < end) {
      const t = Math.max(0, (time - start) / (end - start));
      return from + (to - from) * t * t * (3 - 2 * t);
    }
  }
  return points[points.length - 1][1];
}

function steer(state, take, time) {
  const tilt = sample(take.bank, time);
  const clamp = value => Math.min(1, Math.max(-1, value));
  state.leftTarget = clamp(sample(take.lift, time) + tilt);
  state.rightTarget = clamp(sample(take.lift, time - 0.048) - tilt);
}

function captionFor(run, t, state) {
  if (!run) {
    if (state.phase === 'crashed') return ['就差一点！', '', '#ff697b'];
    if (t < 2.12) return ['左手左翅，右手右翅'];
    if (t > 2.76 && t < 3.83) return ['哎，转过头了！'];
  } else {
    if (state.phase === 'crashed') return ['换你，能过几个？', '点下方小工具试试'];
    if (state.windForce) return ['往右，往右！', '', '#ff697b'];
    if (t < 2.2) return ['再来，我懂了'];
    if (t > 3.54 && t < 4.36) return ['过了！', '', '#69ffbf'];
    if (t > 4.66 && t < 5.65) return ['等等，太低了'];
    if (t > 7.22 && t < 8.53) return ['连过两个！', '', '#69ffbf'];
  }
  return [];
}

async function main() {
  try {
    logServer('init: start');
    const stageCanvas = document.getElementById('stage');
    const uiCanvas = document.getElementById('ui-layer');
    stageCanvas.width = W;
    stageCanvas.height = H;
    uiCanvas.width = W;
    uiCanvas.height = H;

    const compCanvas = document.createElement('canvas');
    compCanvas.width = W;
    compCanvas.height = H;
    const compCtx = compCanvas.getContext('2d');

    const scene3d = createScene3D(stageCanvas, theme);
    const canvasUI = createCanvasUI(uiCanvas);
    canvasUI.setSafeInsets(44, 24);
    scene3d.resize(W / 2, H / 2, 2);
    canvasUI.resize(W / 2, H / 2, 2);

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: 'avc', width: W, height: H, frameRate: FPS },
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    let encodedFrames = 0;
    let encError = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
        encodedFrames++;
      },
      error: (e) => {
        encError = e;
        logServer('encoder error: ' + (e && e.message || e));
      },
    });

    encoder.configure({
      codec: 'avc1.640032',
      width: W,
      height: H,
      bitrate: 14_000_000,
      framerate: FPS,
      avc: { format: 'avc' },
    });

    let frameIdx = 0;
    const keyframes = {};

    async function emitFrame(caption, subCaption, accent) {
      compCtx.clearRect(0, 0, W, H);
      compCtx.drawImage(stageCanvas, 0, 0, W, H);
      compCtx.drawImage(uiCanvas, 0, 0, W, H);
      drawCaption(compCtx, caption, subCaption, 1, accent);
      if (frameIdx === 35) keyframes.act1_jump = compCanvas.toDataURL('image/png');
      if (frameIdx === 292) keyframes.act2_miss = compCanvas.toDataURL('image/png');
      if (frameIdx === 505) keyframes.act3_surge = compCanvas.toDataURL('image/png');
      if (frameIdx === 959) keyframes.act4_wind = compCanvas.toDataURL('image/png');

      const ts = Math.round(frameIdx * (1_000_000 / FPS));
      const vf = new VideoFrame(compCanvas, { timestamp: ts, duration: Math.round(1_000_000 / FPS) });
      const isKey = frameIdx % 60 === 0;
      encoder.encode(vf, { keyFrame: isKey });
      vf.close();
      frameIdx++;
      if (encoder.encodeQueueSize > 8) {
        await encoder.flush();
      }
      if (frameIdx % 120 === 0) {
        logServer('rendered frame ' + frameIdx);
      }
    }

    for (const [run, take] of takes.entries()) {
      const state = createFlightState();
      resetRun(state, true, take.seed);
      scene3d.rebuildCourseMeshes(state.course);
      const events = {
        onRing(ring) {
          scene3d.spawnFeathers(state.x, state.y, state.z, 12, 5.4);
          scene3d.triggerRingBurst(ring.x, ring.y, ring.z, ring.r, ring.kind === 'hard');
          logServer('ring ' + state.ringsPassed + ' at frame ' + frameIdx);
        },
        onCrash() {
          scene3d.spawnFeathers(state.x, state.y, state.z, 20, 7.5);
          logServer('miss at frame ' + frameIdx + ': ' + state.crashReason);
        },
        onCourseExtended() {
          scene3d.rebuildCourseMeshes(state.course);
        },
      };

      if (run === 0) {
        state.phase = 'launch';
        for (let f = 0; f < 69; f++) {
          state.launchProgress = f / 68;
          scene3d.updateVisuals(state, DT);
          canvasUI.render(state, { left: false, right: false }, '', frameIdx * DT * 1000, '');
          await emitFrame('六点了，先飞一步！');
        }
        state.phase = 'flying';
      }

      let crashFrame = -1;
      for (let f = 0; f < 15 * FPS; f++) {
        const t = f * DT;
        if (state.phase === 'flying') steer(state, take, t);
        stepFlight(state, DT, events);
        const flying = state.phase === 'flying';
        if (!flying && crashFrame < 0) crashFrame = f;
        if (f < take.preRoll) continue;
        scene3d.updateVisuals(state, DT);
        canvasUI.render(state, { left: flying, right: flying }, '', frameIdx * DT * 1000, '');
        await emitFrame(...captionFor(run, t, state));
        if (!flying && f - crashFrame >= take.tail) break;
      }
      if (crashFrame < 0 || state.ringsPassed !== (run ? 2 : 0) || !state.crashReason.includes('漏掉')) {
        throw new Error('赛道或物理手感变化，请检查第 ' + (run + 1) + ' 局的手势与金环位置');
      }
    }

    await encoder.flush();
    encoder.close();
    if (encError) throw encError;
    if (encodedFrames !== frameIdx) throw new Error('视频缺帧');
    muxer.finalize();

    const buf = target.buffer;
    logServer('encoding done: frames=' + frameIdx + ', encoded=' + encodedFrames + ', bytes=' + buf.byteLength);

    await fetch('/upload-mp4', { method: 'POST', body: buf });
    await fetch('/upload-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(keyframes),
    });
    await fetch('/done', { method: 'POST', body: JSON.stringify({ frames: frameIdx, bytes: buf.byteLength }) });
  } catch (err) {
    logServer('FATAL: ' + (err && err.stack || err));
    await fetch('/error', { method: 'POST', body: String(err && err.stack || err) });
  }
}

main();
