import { createFlightEngine } from '../../shared/src/flight-engine.js';
import { theme } from './theme.js';

const intro = {
  x: 0, y: 14.6, firstZ: 26,
  lessons: [
    { name: 'climb', start: { z: 1, y: 14.6 }, x: 0, y: 15.7, r: 3.9, gap: 39 },
    { name: 'glide', start: { z: 29, y: 15.5 }, x: 0.4, y: 14, r: 4.2, gap: 54 },
  ],
  route: [
    { x: 1.8, y: 15, r: 3.8, gap: 56 },
    { x: 0.3, y: 13.6, r: 3.7, gap: 56 },
    { x: 0, y: 14.5, r: 4.1 },
  ],
};

// 教学示范手势唯一数据源：实机 canvas-ui 绘制高亮圆圈与自动化测试 100% 共用此函数
export function getTutorialDemoInput(mode, elapsedMs) {
  if (mode === 'climb') {
    // 1.6s 均匀上下扇动（70% 幅度，上抬不扣升力，降低节奏便于跟随）
    const phase = (elapsedMs % 1600) / 1600;
    const v = Math.cos(phase * Math.PI * 2) * 0.7;
    return { left: v, right: v };
  }
  if (mode === 'glide') {
    // 先平飞，再轻扇一次，示范怎样控制缓降。
    const phase = Math.min(1, Math.max(0, (elapsedMs - 750) / 1550));
    const v = 0.56 * Math.sin(2 * Math.PI * phase);
    return { left: v, right: v };
  }
  return { left: 0, right: 0 };
}

function stepVertical(state, dt, events, totalLift) {
  const leftDown = Math.max(0, -state.leftVel);
  const rightDown = Math.max(0, -state.rightVel);

  if (!state.course.skipTutorial) {
    const limit = Math.PI / 9;
    if (Math.abs(state.roll) > limit) {
      state.roll = Math.sign(state.roll) * limit;
      if (state.rollVel * state.roll > 0) state.rollVel = 0;
    }
  }

  // 只要往下扇翅膀就实打实给上升速度，上抬零惩罚！
  state.stamina = 100;

  if (leftDown > 1.2) {
    state.leftBoostFlash = 0.18;
    if (events.onFlap) events.onFlap('left', Math.min(1, leftDown / 5));
  }
  if (rightDown > 1.2) {
    state.rightBoostFlash = 0.18;
    if (events.onFlap) events.onFlap('right', Math.min(1, rightDown / 5));
  }

  const targetSink = -1.65;
  const cosRoll = Math.max(0.35, Math.cos(state.roll));
  const netLift = totalLift * 0.68 * cosRoll;

  const settleRate = 3.2;
  state.vy += ((targetSink - state.vy) * settleRate + netLift) * dt;
  state.vy = Math.max(-4.8, Math.min(11.0, state.vy));

  // 双手同步拍翅贡献额外推力。
  const syncFactor = 1 - Math.min(1, Math.abs(leftDown - rightDown) / 4.5);
  return (leftDown + rightDown) * 0.32 * (0.45 + 0.55 * syncFactor);
}

export { REVIVE_MIN_DIST } from '../../shared/src/flight-engine.js';
export const {
  createFlightState, resetRun, resumeFromReady, reviveRun, stepFlight,
  pendingLesson, restartLesson, createCourse, ensureCourseAhead,
} = createFlightEngine({
  intro, stepVertical, crossingExtra: theme.crossingExtra,
  flipReason: '两只手打架翻了个底朝天！',
});
