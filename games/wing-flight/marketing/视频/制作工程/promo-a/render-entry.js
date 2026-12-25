import { Muxer, ArrayBufferTarget } from '../../../../node_modules/mp4-muxer/build/mp4-muxer.mjs';
import { createFlightState, resetRun, stepFlight } from '../../../../src/flight-physics.js';
import { createScene3D } from '../../../../src/scene3d.js';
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
  const y = 315;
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

    const scene3d = createScene3D(stageCanvas);
    const canvasUI = createCanvasUI(uiCanvas);
    canvasUI.setSafeInsets(44, 24);
    scene3d.resize();
    canvasUI.resize();

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: 'avc', width: W, height: H },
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

    async function emitFrame(caption, subCaption, accent, flashAlpha) {
      compCtx.clearRect(0, 0, W, H);
      compCtx.drawImage(stageCanvas, 0, 0, W, H);
      compCtx.drawImage(uiCanvas, 0, 0, W, H);
      drawCaption(compCtx, caption, subCaption, 1, accent);
      if (flashAlpha > 0) {
        compCtx.fillStyle = 'rgba(255,255,255,' + flashAlpha.toFixed(3) + ')';
        compCtx.fillRect(0, 0, W, H);
      }

      if (frameIdx === 35) keyframes.act1_jump = compCanvas.toDataURL('image/png');
      if (frameIdx === 240) keyframes.act2_panic = compCanvas.toDataURL('image/png');
      if (frameIdx === 460) keyframes.act3_surge = compCanvas.toDataURL('image/png');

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

    function makeEvents(state, toastRef) {
      return {
        onFlap(side) {
          const sx = state.x + (side === 'left' ? -1.4 : 1.4);
          scene3d.spawnFeathers(sx, state.y, state.z, 2, 2.8);
        },
        onRing(ring) {
          scene3d.spawnFeathers(state.x, state.y, state.z, 12, 5.4);
          if (ring) scene3d.triggerRingBurst(ring.x, ring.y, ring.z, ring.r, ring.kind === 'hard');
          toastRef.text = ring && ring.kind === 'hard' ? '🔥 险环突破！' : '✨ 完美穿环！';
          toastRef.timer = 0.85;
        },
        onCourseExtended() {
          scene3d.rebuildCourseMeshes(state.course);
        },
      };
    }

    // === ACT 1 + ACT 2: 老板追到窗边跃窗起飞 (1.15s) + 手足无措差半个翅膀擦边翻车 (4.1s) ===
    const s1 = createFlightState();
    const origRand = Math.random;
    Math.random = () => 0.25;
    resetRun(s1, true);
    Math.random = origRand;
    s1.phase = 'launch';
    s1.launchProgress = 0;
    scene3d.rebuildCourseMeshes(s1.course);
    const toast1 = { text: '', timer: 0 };
    const ev1 = makeEvents(s1, toast1);

    // Act 1: 69 frames (1.15s) 跳窗动画
    for (let f = 0; f < 69; f++) {
      s1.launchProgress = Math.min(1, f / 68);
      scene3d.updateVisuals(s1, DT);
      canvasUI.render(s1, { left: false, right: false }, '', frameIdx * 16.67, '');
      await emitFrame('六点下班，谁也别想留我加班！', '', '#ffe24a', 0);
    }

    // Act 2: 实机飞行 -> 环前手足无措左右乱搓 -> 差半个翅膀漏环翻车
    s1.phase = 'flying';
    const r0 = s1.course.rings[0];
    let crashedAt = -1;
    for (let f = 0; f < 260; f++) {
      const t = f * DT;
      const distZ = r0.z - s1.z;
      let active = { left: true, right: true };
      if (s1.phase === 'flying') {
        if (distZ > 12) {
          const targetX = r0.x + r0.r + 0.18;
          const targetY = r0.y + 0.5;
          const dx = targetX - s1.x;
          const dy = targetY - s1.y;
          const flap = dy > -0.3 ? Math.cos(t * 7.2) * 0.52 : 0;
          const desiredRoll = Math.max(-0.45, Math.min(0.45, dx * 0.14 - s1.vx * 0.05));
          const tilt = Math.max(-0.35, Math.min(0.35, (desiredRoll - s1.roll) * 1.1 - s1.rollVel * 0.25));
          s1.leftTarget = Math.max(-1, Math.min(1, flap + tilt));
          s1.rightTarget = Math.max(-1, Math.min(1, flap - tilt));
        } else {
          // 手足无措！高频左右互搏
          s1.leftTarget = Math.sin(t * 28) * 0.95;
          s1.rightTarget = Math.sin(t * 33 + 2.4) * 0.95;
        }
      } else {
        active = { left: false, right: false };
      }
      stepFlight(s1, DT, ev1);
      if (s1.phase === 'crashed' && crashedAt < 0) crashedAt = f;
      scene3d.updateVisuals(s1, DT);
      canvasUI.render(s1, active, '', frameIdx * 16.67, '');
      const cap = distZ <= 12 || crashedAt >= 0 ? '坏了，长了翅膀但没给说明书😭' : '左手左翅 · 右手右翅！';
      const sub = (distZ <= 12 && crashedAt < 0) ? '左右手开始打架了！！' : (crashedAt >= 0 ? '就差半个翅膀！！' : '');
      const flash = (crashedAt >= 0 && f - crashedAt >= 36) ? Math.min(1, (f - crashedAt - 36) / 6) : 0;
      await emitFrame(cap, sub, '#ff5268', flash);
      if (crashedAt >= 0 && f - crashedAt >= 42) break;
    }

    // === ACT 3 + ACT 4: 秒重开丝滑连穿 2 金环 + 强侧风红环前手足无措悬念定格 ===
    const s2 = createFlightState();
    Math.random = () => 0.44;
    resetRun(s2, true);
    Math.random = origRand;
    scene3d.rebuildCourseMeshes(s2.course);
    const toast2 = { text: '', timer: 0 };
    const ev2 = makeEvents(s2, toast2);

    // 预演前 1.8s，让镜头切进来立刻就是逼近第 1 个金环的高能节奏
    for (let pre = 0; pre < 108; pre++) {
      const t = pre * DT;
      const nextR = s2.course.rings.find(r => !r.passed && r.z > s2.z - 2);
      const dx = nextR.x - s2.x;
      const dy = nextR.y - s2.y;
      const flap = dy > -0.4 ? Math.cos(t * 7.8) * 0.62 : 0;
      const desiredRoll = Math.max(-0.55, Math.min(0.55, dx * 0.16 - s2.vx * 0.06));
      const tilt = Math.max(-0.45, Math.min(0.45, (desiredRoll - s2.roll) * 1.2 - s2.rollVel * 0.25));
      s2.leftTarget = Math.max(-1, Math.min(1, flap + tilt));
      s2.rightTarget = Math.max(-1, Math.min(1, flap - tilt));
      stepFlight(s2, DT, ev2);
      scene3d.updateVisuals(s2, DT);
    }

    let panicMode = false;
    let crashedAt2 = -1;
    for (let f = 108; f < 900; f++) {
      const t = f * DT;
      const nextR = s2.course.rings.find(r => !r.passed && r.z > s2.z - 2);
      const distZ = nextR ? nextR.z - s2.z : 99;
      let active2 = { left: true, right: true };
      if (s2.phase === 'flying' && nextR) {
        if (s2.ringsPassed < 2) {
          const dx = nextR.x - s2.x;
          const dy = nextR.y - s2.y;
          const flap = dy > -0.4 ? Math.cos(t * 7.8) * 0.62 : (dy < -1.8 ? 0.95 : 0);
          const desiredRoll = Math.max(-0.55, Math.min(0.55, dx * 0.16 - s2.vx * 0.06));
          const tilt = Math.max(-0.45, Math.min(0.45, (desiredRoll - s2.roll) * 1.2 - s2.rollVel * 0.25));
          s2.leftTarget = flap > 0.9 ? 1 : Math.max(-1, Math.min(1, flap + tilt));
          s2.rightTarget = flap > 0.9 ? 1 : Math.max(-1, Math.min(1, flap - tilt));
        } else {
          // 冲向红环（💨 强左侧风）：被左侧风带偏到红环左侧后，真实玩家反应过来拼命左高右低向右猛拉救场，最终就差一点没拉回来！
          if (distZ > 15) {
            const dx = (nextR.x - nextR.r - 2.3) - s2.x;
            const dy = (nextR.y + 0.3) - s2.y;
            const flap = dy > -0.3 ? Math.cos(t * 7.5) * 0.56 : 0;
            const desiredRoll = Math.max(-0.5, Math.min(0.5, dx * 0.16 - s2.vx * 0.05));
            const tilt = Math.max(-0.4, Math.min(0.4, (desiredRoll - s2.roll) * 1.15 - s2.rollVel * 0.25));
            s2.leftTarget = Math.max(-1, Math.min(1, flap + tilt));
            s2.rightTarget = Math.max(-1, Math.min(1, flap - tilt));
          } else {
            panicMode = true;
            // 拼命向右拉满救场（左高右低 + 急促单扇左翅试图加速右翻），但为时已晚差半个翅膀从红环左侧擦边漏掉
            s2.leftTarget = 0.72 + Math.sin(t * 18) * 0.26;
            s2.rightTarget = -0.92;
          }
        }
      } else {
        active2 = { left: false, right: false };
      }

      stepFlight(s2, DT, ev2);
      if (s2.phase === 'crashed' && crashedAt2 < 0) {
        crashedAt2 = f;
        logServer('act4 crashed naturally: ringsPassed=' + s2.ringsPassed + ', x=' + s2.x.toFixed(2) + ', reason=' + s2.crashReason);
      }
      if (toast2.timer > 0) {
        toast2.timer -= DT;
        if (toast2.timer <= 0) toast2.text = '';
      }
      scene3d.updateVisuals(s2, DT);
      canvasUI.render(s2, active2, toast2.text, frameIdx * 16.67, '');

      const flashIn = f < 114 ? (1 - (f - 108) / 6) : 0;
      let cap = '练了两把：好像有点上头了？！';
      let sub = s2.boostTimer > 0 ? '穿环加速太爽了！！' : '';
      let col = '#52ff9b';
      if (crashedAt2 >= 0) {
        cap = '左手左翅右手右翅，你能飞多远？';
        sub = '👇 点击视频下方小工具免费试玩';
        col = '#ffe24a';
      } else if (panicMode) {
        cap = '强左侧风！拼命往右拉！';
        sub = '啊差一点拉不回来了！！';
        col = '#ff5268';
      }
      await emitFrame(cap, sub, col, flashIn);

      if (crashedAt2 >= 0 && f - crashedAt2 >= 54) {
        break;
      }
    }

    await encoder.flush();
    encoder.close();
    if (encError) throw encError;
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
