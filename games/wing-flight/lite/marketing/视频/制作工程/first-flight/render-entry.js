import { createControls } from '../../../../src/controls.js';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { createFlightState, resetRun, stepFlight } from '../../../../src/flight-physics.js';
import { createScene3D } from '../../../../../shared/src/scene3d.js';
import { theme } from '../../../../src/theme.js';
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
  const y = text === '老板，我先飞了！' ? 228 : 358;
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

// 单次按住的轨迹节点为 [秒, 相对按下点的水平像素, 对应的目标高度]。
// 使用游戏的指针处理器积分，画出的触点和物理输入来自同一个坐标。
const takes = [
  { seed: 47, preRoll: 139, tail: 24, points: [
    [0, 0, 14.2],
    [0.16, 0, 14.2],
    [0.65, 47, 15.1],
    [1.17, 57, 15.35],
    [1.68, 28, 14.45],
    [2.04, -12, 13.9],
    [2.48, -39, 13.6],
    [3.07, -60, 14.45],
    [3.62, -36, 15.3],
    [4.08, -11, 15.15],
  ] },
  { seed: 55, preRoll: 29, tail: 31, points: [
    [0, 0, 14.2],
    [0.3, 0, 14.2],
    [0.87, -19, 12.4],
    [1.32, -16, 11.5],
    [1.98, 5, 12.9],
    [2.61, 19, 14.2],
    [3.18, 9, 13.8],
    [3.72, 1, 12.9],
    [4.35, 3, 11.1],
    [4.98, 18, 9.5],
    [5.64, 19, 11.4],
    [6.42, -22, 14.1],
    [7.1, -35, 15],
    [7.65, -4, 14.3],
    [8.25, 21.7, 12.3],
    [8.76, 33.7, 11.6],
    [9.46, 17.7, 13.1],
    [10.14, -3, 16.1],
    [10.72, 8, 16.9],
    [11.24, 1, 16.75],
    [11.71, -20, 16.45],
    [12.05, -22, 16.33],
  ] },
];

const touchOriginX = 377;
function touch(points, t) {
  const i = points.findIndex(p => p[0] >= t);
  const b = points[i < 0 ? points.length - 1 : i];
  const a = i > 0 ? points[i - 1] : b;
  const v = a === b ? 0 : (t - a[0]) / (b[0] - a[0]);
  const u = v * v * (3 - 2 * v);
  return {
    x: touchOriginX + a[1] + (b[1] - a[1]) * u,
    y: 758 - (a[2] + (b[2] - a[2]) * u - 14.2) * 440 / 18,
  };
}

function replay(state) {
  const surface = new EventTarget();
  surface.setPointerCapture = () => {};
  createControls({ state, els: { uiCanvas: surface },
    canvasUI: { hitRankButton: () => false }, resumeIfReady() {} });
  return (type, { x, y }) => surface.dispatchEvent(new PointerEvent(type,
    { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0 }));
}

const trail = [];
function drawTouch(ctx, input, origin) {
  // 触点提示放在画面底部，俯冲仍有下移空间，不改回放给物理引擎的指针。
  const center = { x: origin.x, y: 846 };
  const point = { x: input.x, y: center.y + (input.y - origin.y) * 0.58 };
  trail.push(point);
  if (trail.length > 12) trail.shift();
  ctx.save();
  ctx.scale(2, 2);
  ctx.lineCap = 'round';
  for (let i = 1; i < trail.length; i++) {
    ctx.beginPath();
    ctx.moveTo(trail[i-1].x, trail[i-1].y);
    ctx.lineTo(trail[i].x, trail[i].y);
    ctx.strokeStyle = 'rgba(255,255,255,' + i * .05 + ')';
    ctx.lineWidth = i * 1.3;
    ctx.stroke();
  }
  // 两个轴都以本局按下点为原点，连线指向实时触点。
  function guide(x1, y1, x2, y2, color, width) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = width + 3;
    ctx.strokeStyle = '#08274499';
    ctx.stroke();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.translate(point.x, point.y);
  ctx.beginPath();
  ctx.arc(0, 0, 23, 0, 2*Math.PI);
  ctx.fillStyle = '#08274460';
  ctx.fill();
  ctx.strokeStyle = '#08274480';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, 2*Math.PI);
  ctx.fillStyle = '#ffffffed';
  ctx.fill();

  const cx = center.x - point.x;
  const cy = center.y - point.y;
  const distance = Math.hypot(cx, cy);
  if (distance > 9) {
    guide(cx, cy, cx * 9 / distance, cy * 9 / distance, '#ffe575', 4);
  }
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy);
  ctx.lineTo(cx + 13, cy);
  ctx.moveTo(cx, cy - 13);
  ctx.lineTo(cx, cy + 13);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#06264ce6';
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.restore();
}

function captionFor(run, t, state) {
  if (state.phase === 'crashed') return run ? '就差一点！' : '啊？！';
  if (!run) return t > 3.05 ? '来得及吗？' : '';
  if (t < 1.96) return '再来一次！';
  if (t > 3.62 && t < 4.7) return '过了！';
  if (t > 7.56 && t < 8.65) return '连过两个！';
  if (t > 10.37) return '稳住，稳住…';
  return '';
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

    if (innerWidth < 440) throw new Error('渲染视口过窄');
    let frameIdx = 0;
    let origin, point;
    const cues = [];
    const keyframes = {};

    async function emitFrame(caption, subCaption, accent) {
      compCtx.clearRect(0, 0, W, H);
      compCtx.drawImage(stageCanvas, 0, 0, W, H);
      compCtx.drawImage(uiCanvas, 0, 0, W, H);
      drawCaption(compCtx, caption, subCaption, 1, accent);
      drawTouch(compCtx, point, origin);
      if (frameIdx === 23) keyframes.act1_jump = compCanvas.toDataURL('image/png');
      if (frameIdx === 163) keyframes.act2_miss = compCanvas.toDataURL('image/png');
      if (frameIdx === 376) keyframes.act3_surge = compCanvas.toDataURL('image/png');
      if (frameIdx === 843) keyframes.act4_wind = compCanvas.toDataURL('image/png');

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
      const input = replay(state);
      trail.length = 0;
      origin = touch(take.points, 0);
      point = origin;
      let miss = Infinity;
      const events = {
        onFlap() { if (flyingShot) cues.push([frameIdx, 'flap']); },
        onRing(ring) {
          cues.push([frameIdx, 'ring']);
          miss = Infinity;
          scene3d.spawnFeathers(state.x, state.y, state.z, 12, 5.4);
          scene3d.triggerRingBurst(ring.x, ring.y, ring.z, ring.r, ring.kind === 'hard');
          logServer('ring ' + state.ringsPassed + ' at frame ' + frameIdx);
        },
        onCrash() {
          logServer('margin ' + miss);
          cues.push([frameIdx, 'miss']);
          scene3d.triggerShake(0.14);
          scene3d.spawnFeathers(state.x, state.y, state.z, 36, 9);
          logServer('miss at frame ' + frameIdx + ': ' + state.crashReason);
        },
        onCourseExtended() {
          scene3d.rebuildCourseMeshes(state.course);
        },
      };

      if (run === 0) {
        state.phase = 'launch';
        for (let f = 0; f < 57; f++) {
          state.launchProgress = 0.14 + 0.86 * f / 56;
          scene3d.updateVisuals(state, DT);
          canvasUI.render(state, null, '');
          await emitFrame('老板，我先飞了！');
        }
        state.phase = 'flying';
      }

      let flyingShot = false;
      input('pointerdown', origin);
      let crashFrame = -1;
      for (let f = 0; f < 15 * FPS; f++) {
        const t = f * DT;
        flyingShot = f >= take.preRoll;
        if (state.phase === 'flying') {
          point = touch(take.points, t);
          input('pointermove', point);
        }
        stepFlight(state, DT, events);
        const flying = state.phase === 'flying';
        if (!flying && crashFrame < 0) crashFrame = f;
        const r = state.course.rings.find(r => !r.passed);
        if (flying && Math.abs(state.z - r.z) < 1.8) {
          miss = Math.min(miss, Math.hypot(state.x-r.x, state.y-r.y) - r.r - 0.55);
        }
        if (f < take.preRoll) continue;
        scene3d.updateVisuals(state, DT);
        canvasUI.render(state, null, '');
        await emitFrame(captionFor(run, t, state));
        if (!flying && f - crashFrame >= take.tail) break;
      }
      if (miss < 0 || miss > 0.2 || crashFrame < 0 || state.ringsPassed !== (run ? 2 : 0) || !state.crashReason.includes('漏掉')) {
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
    await fetch('/done', { method: 'POST', body: JSON.stringify({ frames: frameIdx, bytes: buf.byteLength, cues }) });
  } catch (err) {
    logServer('FATAL: ' + (err && err.stack || err));
    await fetch('/error', { method: 'POST', body: String(err && err.stack || err) });
  }
}

main();
