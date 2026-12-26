import { unlockAudio } from '../../shared/src/audio.js';

// 每次按下都从当前位置接手。目标跟随手指位移，松手可换一个舒服的落点。
export function createControls({ state, els, canvasUI, openRankModal, resumeIfReady }) {
  const canvas = els.uiCanvas;
  let drag = null;

  function clear() {
    drag = null;
    state.aim = null;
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
      originX: e.clientX, originY: e.clientY,
      scale: 18 / Math.min(440, innerWidth),
    };
    state.aim = { x: state.x, y: state.y };
  });

  canvas.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId || state.phase !== 'flying') return;
    const aim = state.aim;
    aim.x = Math.max(-12, Math.min(12, aim.x + (e.clientX - drag.x) * drag.scale));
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
