import { MAX_BANK_ANGLE } from './flight-physics.js';

// 单指版的仪表和手势只占上下边缘，给近处圆环留出空间。
export function createCanvasUI(canvas) {
  const g = canvas.getContext('2d');
  let w, h, dpr;
  let top = 56, bottom = 16;

  function resize(width = innerWidth, height = innerHeight, ratio = devicePixelRatio || 1) {
    w = width;
    h = height;
    dpr = Math.min(2, ratio);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function setSafeInsets(t, b) {
    if (t >= 0) top = t;
    if (b >= 0) bottom = b;
  }
  function hitRankButton(x, y) {
    return x >= w - 56 && x <= w - 14 && y >= top + 8 && y <= top + 50;
  }
  function pill(x, y, width, height, color) {
    const r = height / 2;
    g.fillStyle = color;
    g.beginPath();
    g.arc(x + width - r, y + r, r, -Math.PI / 2, Math.PI / 2);
    g.arc(x + r, y + r, r, Math.PI / 2, -Math.PI / 2);
    g.fill();
  }
  function label(str, x, y, size, color, max = w) {
    g.font = 'bold ' + size + 'px sans-serif';
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(str, x, y, max);
  }
  function ring(x, y, r, color, line) {
    g.lineWidth = line;
    g.strokeStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
  }

  function arrow(x, y, vertical) {
    g.save();
    g.translate(x, y);
    if (vertical) g.rotate(Math.PI / 2);
    g.strokeStyle = '#ffdf72';
    g.lineWidth = 2.6;
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-12, 0);
    g.lineTo(12, 0);
    for (const side of [-1, 1]) {
      g.moveTo(side * 6, -6);
      g.lineTo(side * 12, 0);
      g.lineTo(side * 6, 6);
    }
    g.stroke();
    g.restore();
  }
  function render(s, drag, toast) {
    g.clearRect(0, 0, w, h);
    if (s.phase === 'title' || s.phase === 'launch') return;
    const y = top + 8;
    const width = Math.min(175, w - 130);
    const ink = '#093856';
    const white = 'rgba(255,255,255,.94)';
    pill(14, y, width, 42, white);
    label(Math.floor(s.maxDist) + ' m', 14 + width * .31, y + 22, 18, ink, width * .51);
    ring(14 + width * .64, y + 21, 7, '#f9ab12', 3.4);
    label(s.ringsPassed, 14 + width * .82, y + 22, 17, ink, width * .21);
    pill(w - 56, y, 42, 42, white);
    label('🏆', w - 35, y + 22, 20, ink);
    if (s.phase === 'flying' && s.windLabel) toast = s.windLabel;
    if (toast) {
      const tw = Math.min(w - 36, 38 + Array.from(toast).length * 15);
      pill((w - tw) / 2, y + 54, tw, 32, '#063356dc');
      label(toast, w / 2, y + 71, 14, white, tw - 12);
    }
    if (s.phase === 'ready') {
      const cy = h - bottom - Math.min(h * .15, 112);
      const cx = w / 2;
      if (s.revivedThisRun) {
        pill(cx - 78, cy - 22, 156, 44, '#083451e8');
        label('按住继续飞', cx, cy, 16, '#ffdf72');
      } else {
        // 矢量箭头保持方向和粗细一致，不依赖手机的符号字体。
        pill(cx - 122, cy - 26, 244, 52, '#083451ed');
        arrow(cx - 97, cy, true);
        label('升降', cx - 59, cy + 1, 16, white);
        g.fillStyle = '#ffffff55';
        g.fillRect(cx - 22, cy - 11, 1, 22);
        arrow(cx + 7, cy, false);
        label('左右倾斜', cx + 67, cy + 1, 16, white);
      }
    } else if (s.phase === 'flying') {
      if (drag) {
        // 中位标记随手指上下移动，始终显示本次按下时的横向零点。
        const cy = drag.y > y + 108 ? drag.y - 50 : drag.y + 50;
        const cx = Math.max(52, Math.min(w - 52, drag.originX));
        pill(cx - 45, cy - 7, 90, 14, '#093856aa');
        pill(cx - 1, cy - 5, 2, 10, white);
        pill(cx + 37 * s.leftTarget - 5, cy - 5, 10, 10, '#ffdf72');
      }
      if (Math.abs(s.roll) >= MAX_BANK_ANGLE && s.roll * s.leftTarget >= 0) {
        pill(w / 2 - 65, y + 94, 130, 30, '#832632e6');
        label(s.roll > 0 ? '← 向左滑，摆平' : '向右滑，摆平 →', w / 2, y + 110, 14, white);
      }
    }
  }
  resize();
  return { resize, setSafeInsets, hitRankButton, render };
}
