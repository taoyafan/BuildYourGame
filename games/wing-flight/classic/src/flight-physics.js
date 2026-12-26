import { createFlightEngine } from '../../shared/src/flight-engine.js';
import { theme } from './theme.js';

const intro = {
  x: -4, y: 14.6, firstZ: 26,
  lessons: [
    { name: 'climb', start: { z: 1, y: 14.6 }, x: -4, y: 15.7, r: 3, gap: 36 },
    { name: 'right', start: { z: 29, y: 15 }, x: 0.3, y: 11.5, r: 3.8, gap: 30, boost: false },
  ],
  exit: { x: 2.6, y: 8.2, r: 3.6, gap: 56 },
};

// 教学示范手势唯一数据源：实机 canvas-ui 绘制高亮圆圈与自动化测试 100% 共用此函数
export function getTutorialDemoInput(mode, elapsedMs) {
  if (mode === 'climb') {
    // 1.6s 均匀上下扇动（70% 幅度，上抬不扣升力，降低节奏便于跟随）
    const phase = (elapsedMs % 1600) / 1600;
    const v = Math.cos(phase * Math.PI * 2) * 0.7;
    return { left: v, right: v };
  }
  if (mode === 'right') {
    if (elapsedMs < 850) return { left: 0.45, right: -0.45 };
    if (elapsedMs < 1700) return { left: 0, right: 0 };
    if (elapsedMs < 2450) return { left: -0.45, right: 0.45 };
  }
  return { left: 0, right: 0 };
}

function stepVertical(state, dt, events, totalLift, stabilizing) {
  const leftDown = Math.max(0, -state.leftVel);
  const rightDown = Math.max(0, -state.rightVel);

  // 双指停在最顶端才收翅俯冲。
  const bothTop = state.leftAngle > 0.78 && state.rightAngle > 0.78 && Math.abs(state.leftVel) < 0.9 && Math.abs(state.rightVel) < 0.9;
  if (!stabilizing && bothTop) {
    state.diveHoldTimer += dt;
  } else {
    state.diveHoldTimer = 0;
  }
  state.isDiving = state.diveHoldTimer >= 0.18;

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

  // 街机匀速垂直模型：
  // 滑翔与静态左右拐弯统一缓降 (-1.65 m/s)，收翅俯冲匀速快降 (-4.4 m/s)，往下扇翅直接稳升一段
  const targetSink = state.isDiving ? -4.4 : -1.65;
  const cosRoll = Math.max(0.35, Math.cos(state.roll));
  const netLift = totalLift * 0.68 * cosRoll;

  const settleRate = state.isDiving ? 7.0 : 3.2;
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
