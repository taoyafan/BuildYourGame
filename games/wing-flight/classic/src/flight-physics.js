import { createFlightEngine } from '../../shared/src/flight-engine.js';
import { theme } from './theme.js';

const intro = {
  x: 0, y: 14.6, firstZ: 26,
  lessons: [
    { name: 'climb', start: { z: 1, y: 14.6 }, x: 0, y: 15.7, r: 3.9, gap: 46 },
    { name: 'right', start: { z: 29, y: 15.7 }, x: 4.8, y: 14.8, r: 3.9, gap: 61 },
    { name: 'left', start: { z: 75, x: 4.8, y: 14.8 }, x: -1.8, y: 14, r: 3.9, gap: 48 },
  ],
  route: [
    { x: -1.8, y: 13.6, r: 3.9, gap: 48 },
    { x: 0, y: 14.5, r: 4.1 },
  ],
};

// 海湾航线留出足够的回正距离，最后两个环引向亮灯的城市。
const coast = {
  firstZ: 40,
  route: [
    { x: 0, y: 14, r: 4.1, gap: 56 },
    { x: 3.8, y: 15.4, r: 3.9, gap: 56 },
    { x: 1.2, y: 13.3, r: 3.8, gap: 56 },
    { x: -3.4, y: 12, r: 3.7, gap: 56 },
    { x: -1.8, y: 14.6, r: 3.6, gap: 56 },
    { x: 3.2, y: 16, r: 3.5, gap: 56 },
    { x: 1, y: 13.5, r: 3.5, gap: 56 },
    { x: 0, y: 14, r: 4.2 },
  ],
};

// 手势提示和失败演示使用同一条输入曲线。高低差控制转向，同步下扇维持高度。
export function getTutorialDemoInput(mode, elapsedMs) {
  if (mode === 'climb') {
    const v = Math.cos(elapsedMs * Math.PI * 2 / 1600) * .7;
    return { left: v, right: v };
  }
  if (mode === 'right' || mode === 'left') {
    const flap = .55 * Math.cos(elapsedMs * Math.PI * 2 / 1400);
    const brake = mode === 'right' ? 2550 : 3850;
    // 先倾斜，再反向轻拉抵消滚转，避免穿环后继续侧滑。
    const counter = Math.max(0, Math.min(1, (elapsedMs - brake) / 180, (brake + 800 - elapsedMs) / 180));
    const bank = (mode === 'right' ? 1 : -1) *
      (.39 * Math.max(0, Math.min(1, (1500 - elapsedMs) / 400)) - .33 * counter);
    return { left: flap + bank, right: flap - bank };
  }
  return { left: 0, right: 0 };
}

function stepVertical(state, dt, events, totalLift) {
  const leftDown = Math.max(0, -state.leftVel);
  const rightDown = Math.max(0, -state.rightVel);

  if (state.course.finishCount) {
    const limit = state.course.stage === 2 ? Math.PI / 7 : Math.PI / 9;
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
  intro, routes: { 2: coast }, planDistrict: theme.planDistrict, stepVertical, crossingExtra: theme.crossingExtra,
  flipReason: '两只手打架翻了个底朝天！',
});
