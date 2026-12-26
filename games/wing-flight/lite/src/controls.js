import { unlockAudio } from '../../shared/src/audio.js';

// 按下处定义左右中位。留一点死区，竖直拖动时小幅手抖不产生持续力矩。
const DEAD_ZONE = 7;
// 单指同时驱动两翼，限制每一翼的行程。满幅相当于双手版右转示范的压翼幅度。
const MAX_BANK_INPUT = 0.45;

export function createControls({ state, els, canvasUI, openRankModal, resumeIfReady }) {
  const canvas = els.uiCanvas;
  let drag = null;

  function clear() {
    drag = null;
    state.aim = null;
    state.leftTarget = state.rightTarget = 0;
  }

  canvas.addEventListener('pointerdown', e => {
    if (drag || e.button !== 0 || !['ready', 'flying'].includes(state.phase)) return;
    e.preventDefault();
    unlockAudio();
    if (canvasUI.hitRankButton(e.clientX, e.clientY)) {
      openRankModal();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    resumeIfReady();
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      originX: e.clientX, range: Math.max(56, Math.min(76, innerWidth * 0.19)), steer: 0,
      scale: 18 / Math.min(440, innerWidth),
    };
    state.aim = { y: state.y };
  });

  canvas.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId || state.phase !== 'flying') return;
    const aim = state.aim;
    const offset = e.clientX - drag.originX;
    const travel = (Math.abs(offset) - DEAD_ZONE) / (drag.range - DEAD_ZONE);
    const amount = Math.min(1, Math.max(0, travel));
    // 中位附近便于微调，行程用尽后继续横拖也不会加大压翼。
    drag.steer = Math.sign(offset) * amount * (0.65 + 0.35 * amount);
    state.leftTarget = drag.steer * MAX_BANK_INPUT;
    state.rightTarget = -state.leftTarget;
    aim.y = Math.max(1, Math.min(21, aim.y - (e.clientY - drag.y) * drag.scale));
    drag.x = e.clientX;
    drag.y = e.clientY;
  });

  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, e => {
      if (e.pointerId === drag?.id) clear();
    });
  }
  window.addEventListener('blur', clear);
  window.addEventListener('resize', clear);
  document.addEventListener('visibilitychange', clear);
  return { clear, view: () => drag };
}
