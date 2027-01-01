// 纯 2D Canvas 局内 HUD 与左右圆形把手层（兼容未来微信小游戏无 DOM 迁移 + 天然合画进录屏与海报）
import { getTutorialDemoInput } from './flight-physics.js';

function drawRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function createCanvasUI(canvas) {
  const ctx = canvas.getContext('2d');
  let cssW = window.innerWidth;
  let cssH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let safeTop = 56;
  let safeBottom = 16;

  // 供触控命中和轨道映射共享的布局矩形
  const layout = {
    pauseBtn: { x: 0, y: 0, w: 42, h: 42 },
    leftTrack: { x: 18, y: 0, w: 74, h: 196, pad: 28 },
    rightTrack: { x: 0, y: 0, w: 74, h: 196, pad: 28 },
  };

  function recomputeLayout() {
    const topY = safeTop + 8;
    layout.pauseBtn.x = cssW - 14 - 42;
    layout.pauseBtn.y = topY;

    const trackH = Math.min(200, Math.max(156, Math.round(cssH * 0.25)));
    const trackW = 74;
    const trackY = cssH - safeBottom - 26 - trackH;
    layout.leftTrack = { x: 18, y: trackY, w: trackW, h: trackH, pad: 28 };
    layout.rightTrack = { x: cssW - 18 - trackW, y: trackY, w: trackW, h: trackH, pad: 28 };
  }

  function resize(width = window.innerWidth, height = window.innerHeight, ratio = window.devicePixelRatio || 1) {
    cssW = width;
    cssH = height;
    dpr = Math.min(ratio, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    recomputeLayout();
  }

  function setSafeInsets(top, bottom) {
    if (typeof top === 'number' && top > 0) safeTop = top;
    if (typeof bottom === 'number' && bottom >= 0) safeBottom = bottom;
    recomputeLayout();
  }

  function yToTarget(side, clientY) {
    const tr = side === 'left' ? layout.leftTrack : layout.rightTrack;
    const topY = tr.y + tr.pad;
    const botY = tr.y + tr.h - tr.pad;
    const ratio = (clientY - topY) / Math.max(1, botY - topY);
    const clamped = Math.max(0, Math.min(1, ratio));
    return 1 - clamped * 2;
  }

  function hitPauseButton(clientX, clientY) {
    const b = layout.pauseBtn;
    return clientX >= b.x - 6 && clientX <= b.x + b.w + 6 &&
      clientY >= b.y - 6 && clientY <= b.y + b.h + 6;
  }

  function drawTrackAndKnob(tr, targetVal, active, boostFlash, dragFlash, label) {
    // 轨道外框
    drawRoundRect(ctx, tr.x, tr.y, tr.w, tr.h, tr.w * 0.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.stroke();

    const cx = tr.x + tr.w * 0.5;
    const topY = tr.y + tr.pad;
    const botY = tr.y + tr.h - tr.pad;
    const midY = (topY + botY) * 0.5;

    // 中心竖线 + 水平中线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, botY);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tr.x + 16, midY);
    ctx.lineTo(tr.x + tr.w - 16, midY);
    ctx.stroke();

    // 顶/底小标识
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('抬', cx, tr.y + 13);
    ctx.fillText('扇', cx, tr.y + tr.h - 13);

    // 圆形把手位置
    const ratio = (1 - targetVal) * 0.5;
    const ky = topY + ratio * (botY - topY);
    const radius = active ? 34 : 31;

    // 操作状态光晕（录屏极度醒目）
    if (boostFlash > 0 || dragFlash > 0 || active) {
      ctx.beginPath();
      ctx.arc(cx, ky, radius + 7, 0, Math.PI * 2);
      if (dragFlash > 0) ctx.fillStyle = 'rgba(255, 107, 129, 0.35)';
      else if (boostFlash > 0) ctx.fillStyle = 'rgba(46, 213, 115, 0.38)';
      else ctx.fillStyle = 'rgba(255, 211, 42, 0.32)';
      ctx.fill();
    }

    // 圆形把手本体
    const grad = ctx.createRadialGradient(cx - 8, ky - 8, 4, cx, ky, radius);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#e8f5ff');
    grad.addColorStop(1, '#cbe7ff');
    ctx.beginPath();
    ctx.arc(cx, ky, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 3;
    if (dragFlash > 0) ctx.strokeStyle = '#ff6b81';
    else if (boostFlash > 0) ctx.strokeStyle = '#2ed573';
    else if (active) ctx.strokeStyle = '#ffd32a';
    else ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // 把手内图标与字
    ctx.fillStyle = '#254066';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(label, cx, ky + 1);
  }

  function drawPulseMarker(cx, cy, color, nowMs) {
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.01);
    ctx.beginPath();
    ctx.arc(cx, cy, 24 + pulse * 10, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawInnerPointer(tipX, cy, dir, color, nowMs) {
    // dir = -1 指向左滑轨（◀），dir = +1 指向右滑轨（▶）；位于两滑轨内侧，不被大拇指遮挡
    const bob = Math.sin(nowMs * 0.012) * 3.5;
    const tx = tipX + dir * bob;
    const bx = tx - dir * 16;
    const tailX = bx - dir * 10;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tx, cy);
    ctx.lineTo(bx, cy - 11);
    ctx.lineTo(bx, cy - 4.5);
    ctx.lineTo(tailX, cy - 4.5);
    ctx.lineTo(tailX, cy + 4.5);
    ctx.lineTo(bx, cy + 4.5);
    ctx.lineTo(bx, cy + 11);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(18, 34, 58, 0.92)';
    ctx.stroke();
    ctx.restore();
  }

  function drawTutorialOverlay(mode, nowMs, isPaused, tutDemoMs) {
    const lt = layout.leftTrack;
    const rt = layout.rightTrack;
    const lcx = lt.x + lt.w * 0.5;
    const rcx = rt.x + rt.w * 0.5;
    const topY = lt.y + lt.pad;
    const botY = lt.y + lt.h - lt.pad;

    const demoMs = isPaused ? nowMs % (mode === 'climb' ? 1600 : 1400) : tutDemoMs;
    const demo = getTutorialDemoInput(mode, demoMs);
    const ly = topY + (1 - demo.left) * 0.5 * (botY - topY);
    const ry = topY + (1 - demo.right) * 0.5 * (botY - topY);

    let title = '';
    let sub = '';
    let color = '';
    if (mode === 'climb') {
      color = 'rgba(46, 213, 115, 0.95)';
      title = '👆 扇翅爬升';
      sub = isPaused ? '双指一起下扇，再抬回去' : '跟绿圈一起下扇、抬回';
    } else if (mode === 'right' || mode === 'left') {
      const right = mode === 'right';
      color = 'rgba(255, 211, 42, 0.98)';
      if ((demo.left - demo.right) * (right ? 1 : -1) < 0) {
        title = '反向轻拉';
        sub = '让身体回正，再放平双手';
      } else if (demo.left === demo.right) {
        title = '保持高度';
        sub = '双手一起轻扇';
      } else {
        title = right ? '向右转 →' : '← 向左转';
        sub = right ? '左手高、右手低，跟着黄圈扇' : '右手高、左手低，跟着黄圈扇';
      }
    } else {
      return;
    }

    drawPulseMarker(lcx, ly, color, nowMs);
    drawPulseMarker(rcx, ry, color, nowMs);
    // 滑轨内侧同步箭头：手指按在滑轨上时仍能清楚看到目标高度与动作节奏
    drawInnerPointer(lt.x + lt.w + 8, ly, -1, color, nowMs);
    drawInnerPointer(rt.x - 8, ry, 1, color, nowMs);

    // 提示卡片置于滑轨上方，避免与滑轨内侧箭头重叠
    const cardW = Math.min(204, Math.max(152, cssW - 140));
    const cardX = (cssW - cardW) * 0.5;
    const cardY = Math.max(safeTop + 92, lt.y - 68);
    drawRoundRect(ctx, cardX, cardY, cardW, 56, 15);
    ctx.fillStyle = 'rgba(18, 34, 58, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffd32a';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd32a';
    ctx.font = '900 15px sans-serif';
    ctx.fillText(title, cssW * 0.5, cardY + 20, cardW - 14);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(sub, cssW * 0.5, cardY + 40, cardW - 14);
  }

  function render(state, activeSides, toastText, nowMs, tutorialMode) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const ready = state.phase === 'ready';
    if (!ready && state.phase !== 'flying' && state.phase !== 'crashed') return;

    const topY = safeTop + 8;
    const dist = Math.floor(state.maxDist);
    const midW = 86;
    const midX = Math.round((cssW - midW) * 0.5) - 10;

    // 1. 顶部左胶囊：已飞行距离
    drawRoundRect(ctx, 14, topY, Math.min(108, midX - 22), 42, 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fill();
    ctx.fillStyle = '#5b6b82';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(state.revivedThisRun ? '本局最远' : '已飞行', 26, topY + 6);
    ctx.fillStyle = '#ff2e4c';
    ctx.font = '900 18px sans-serif';
    ctx.fillText(dist + 'm', 26, topY + 19);

    // 2. 顶部中胶囊：穿金环数
    drawRoundRect(ctx, midX, topY, midW, 42, 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fill();
    ctx.fillStyle = '#5b6b82';
    ctx.font = 'bold 10px sans-serif';
    const goal = state.course.finishCount;
    ctx.fillText(goal ? (state.course.stage === 2 ? '第二关' : '第一关') : '无尽 · 穿环', midX + 12, topY + 6);
    ctx.fillStyle = '#172338';
    ctx.font = '900 18px sans-serif';
    ctx.fillText(goal ? state.ringsPassed + ' / ' + goal : String(state.ringsPassed), midX + 12, topY + 19);

    // 3. 顶部右侧暂停按钮
    if (!state.demonstrating) {
      const rb = layout.pauseBtn;
      drawRoundRect(ctx, rb.x, rb.y, rb.w, rb.h, 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.fillStyle = '#20385a';
      for (const dx of [13, 24]) {
        drawRoundRect(ctx, rb.x + dx, rb.y + 12, 5, 18, 2);
        ctx.fill();
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 4. 侧风醒目提示（已砍掉体力条，界面极简）
    let nextY = topY + 52;
    if (state.windLabel) {
      const ww = 104;
      const wx = (cssW - ww) * 0.5;
      drawRoundRect(ctx, wx, nextY, ww, 24, 12);
      ctx.fillStyle = '#1e90ff';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.windLabel, cssW * 0.5, nextY + 12);
      nextY += 32;
    }

    // 5. 轻提示 Toast
    if (toastText) {
      ctx.font = 'bold 13px sans-serif';
      const tw = Math.min(cssW - 36, ctx.measureText(toastText).width + 28);
      const tx = (cssW - tw) * 0.5;
      drawRoundRect(ctx, tx, nextY, tw, 30, 15);
      ctx.fillStyle = 'rgba(23, 35, 56, 0.84)';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(toastText, cssW * 0.5, nextY + 15);
    }

    // 复活悬停时显示续飞卡片；教学悬停时直接由高亮手势卡片接管
    if (ready && !state.readyTutorial) {
      const y = layout.leftTrack.y + layout.leftTrack.h * 0.5;
      const width = Math.max(92, Math.min(148, cssW - 196));
      drawRoundRect(ctx, (cssW - width) / 2, y - 29, width, 58, 18);
      ctx.fillStyle = 'rgba(23, 35, 56, 0.90)';
      ctx.fill();
      ctx.fillStyle = '#ffdc67';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(state.resumePending ? '准备好再出发' : '已悬停', cssW / 2, y - 11);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('轻触屏幕续飞', cssW / 2, y + 10, width - 12);
    }

    if (ready || state.phase === 'flying') {
      drawTrackAndKnob(
        layout.leftTrack, state.leftTarget, activeSides.left,
        state.leftBoostFlash, state.leftDragFlash, '左翅'
      );
      drawTrackAndKnob(
        layout.rightTrack, state.rightTarget, activeSides.right,
        state.rightBoostFlash, state.rightDragFlash, '右翅'
      );
      const showTut = ready ? state.readyTutorial : tutorialMode;
      if (showTut) {
        drawTutorialOverlay(showTut, nowMs, ready, state.tutDemoMs);
      }
    }
  }

  resize();

  return {
    resize,
    setSafeInsets,
    yToTarget,
    hitPauseButton,
    render,
  };
}
