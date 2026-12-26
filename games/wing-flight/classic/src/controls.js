import { unlockAudio } from '../../shared/src/audio.js';

export function createControls({ state, els, canvasUI, openRankModal, resumeIfReady }) {
  // --- 纯 Canvas 原生多点 TouchEvent + 桌面鼠标（左右半屏绝对位置映射 + 顶部奖杯命中） ---
  const activeTouchId = { left: null, right: null };
  const mouseDownSide = { left: false, right: false };
  const keys = {};

  function clearFlightInput() {
    activeTouchId.left = null;
    activeTouchId.right = null;
    mouseDownSide.left = false;
    mouseDownSide.right = false;
    for (const key of Object.keys(keys)) keys[key] = false;
  }

  function setTarget(side, val) {
    if (side === 'left') state.leftTarget = val;
    else state.rightTarget = val;
  }

  els.uiCanvas.addEventListener('touchstart', (e) => {
    if (state.phase !== 'flying' && state.phase !== 'ready') return;
    e.preventDefault();
    unlockAudio();
    const halfW = window.innerWidth * 0.5;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (canvasUI.hitRankButton(t.clientX, t.clientY)) {
        openRankModal();
        continue;
      }
      const side = t.clientX < halfW ? 'left' : 'right';
      if (activeTouchId[side] === null) {
        resumeIfReady();
        activeTouchId[side] = t.identifier;
        setTarget(side, canvasUI.yToTarget(side, t.clientY));
      }
    }
  }, { passive: false });

  els.uiCanvas.addEventListener('touchmove', (e) => {
    if (state.phase !== 'flying') return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === activeTouchId.left) {
        setTarget('left', canvasUI.yToTarget('left', t.clientY));
      } else if (t.identifier === activeTouchId.right) {
        setTarget('right', canvasUI.yToTarget('right', t.clientY));
      }
    }
  }, { passive: false });

  function handleTouchEnd(e) {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const id = e.changedTouches[i].identifier;
      if (id === activeTouchId.left) {
        activeTouchId.left = null;
        state.leftTarget = 0;
      } else if (id === activeTouchId.right) {
        activeTouchId.right = null;
        state.rightTarget = 0;
      }
    }
  }
  els.uiCanvas.addEventListener('touchend', handleTouchEnd);
  els.uiCanvas.addEventListener('touchcancel', handleTouchEnd);

  els.uiCanvas.addEventListener('mousedown', (e) => {
    if (state.phase !== 'flying' && state.phase !== 'ready') return;
    e.preventDefault();
    unlockAudio();
    if (canvasUI.hitRankButton(e.clientX, e.clientY)) {
      openRankModal();
      return;
    }
    const side = e.clientX < window.innerWidth * 0.5 ? 'left' : 'right';
    resumeIfReady();
    mouseDownSide[side] = true;
    setTarget(side, canvasUI.yToTarget(side, e.clientY));
  });

  window.addEventListener('mousemove', (e) => {
    if (mouseDownSide.left) setTarget('left', canvasUI.yToTarget('left', e.clientY));
    if (mouseDownSide.right) setTarget('right', canvasUI.yToTarget('right', e.clientY));
  });

  window.addEventListener('mouseup', () => {
    if (mouseDownSide.left) {
      mouseDownSide.left = false;
      state.leftTarget = 0;
    }
    if (mouseDownSide.right) {
      mouseDownSide.right = false;
      state.rightTarget = 0;
    }
  });

  // 桌面端键盘调试支持（W/S 控左翅，↑/↓ 控右翅）
  window.addEventListener('keydown', (e) => {
    if (state.phase === 'ready') {
      if (e.repeat || !els.modalRank.classList.contains('hidden')) return;
      if (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(e.code)) resumeIfReady();
    }
    keys[e.code] = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  function applyKeyboardInput(dt) {
    if (state.phase !== 'flying') return;
    const speed = 5.2 * dt;
    if (activeTouchId.left === null && !mouseDownSide.left) {
      if (keys.KeyW) state.leftTarget = Math.min(1, state.leftTarget + speed);
      else if (keys.KeyS) state.leftTarget = Math.max(-1, state.leftTarget - speed);
    }
    if (activeTouchId.right === null && !mouseDownSide.right) {
      if (keys.ArrowUp) state.rightTarget = Math.min(1, state.rightTarget + speed);
      else if (keys.ArrowDown) state.rightTarget = Math.max(-1, state.rightTarget - speed);
    }
  }

  return {
    clear: clearFlightInput,
    update: applyKeyboardInput,
    view: () => ({
      left: activeTouchId.left !== null || mouseDownSide.left,
      right: activeTouchId.right !== null || mouseDownSide.right,
    }),
  };
}
