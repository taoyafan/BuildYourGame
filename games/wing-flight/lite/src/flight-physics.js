import { createFlightEngine } from '../../shared/src/flight-engine.js';
import { theme } from './theme.js';

export const MAX_BANK_ANGLE = 35 * Math.PI / 180;

// 共享引擎在滚转积分之后、侧移和碰撞判定之前调用版本钩子。
function limitBank(s) {
  if (Math.abs(s.roll) < MAX_BANK_ANGLE) return;
  s.roll = Math.sign(s.roll) * MAX_BANK_ANGLE;
  // 只清除向外的角速度，反向压翼可以立即开始回正。
  if (s.roll * s.rollVel > 0) s.rollVel = 0;
}

function resetControls(s) {
  s.aim = null;
  s.vy = 0;
  s.wingPhase = 0;
  s.stroke = 0;
  s.bankWings = { leftAngle: 0, rightAngle: 0 };
}

function stepVertical(s, dt, events) {
  limitBank(s);
  const wings = s.bankWings;
  const clamp = v => Math.max(-1, Math.min(1, v));
  const dy = s.aim ? s.aim.y - s.y : 0;
  const response = 1 - Math.exp(-17 * dt);
  s.vy += ((s.aim ? Math.max(-9, Math.min(9, dy * 6)) : -0.86) - s.vy) * response;
  s.isDiving = s.vy < -3.3;
  const lift = Math.min(1, Math.max(0, s.vy / 5));
  s.wingPhase += dt * (5 + 9 * lift);
  const stroke = s.isDiving ? 0.46 : Math.sin(s.wingPhase) * (0.14 + 0.75 * lift);
  const prev = s.stroke;
  s.stroke += (stroke - prev) * response;
  // 两翼叠加同一拍翅动作，保留转向姿态和各自的羽片速度。
  const left = clamp(s.stroke + wings.leftAngle);
  const right = clamp(s.stroke + wings.rightAngle);
  s.leftVel = (left - s.leftAngle) / dt;
  s.rightVel = (right - s.rightAngle) / dt;
  s.leftAngle = left;
  s.rightAngle = right;
  if (lift > 0.35 && prev > 0 && s.stroke <= 0) events.onFlap?.('left', lift);
  return 0;
}

export { REVIVE_MIN_DIST } from '../../shared/src/flight-engine.js';
export const {
  createFlightState, resetRun, resumeFromReady, reviveRun, stepFlight,
} = createFlightEngine({
  resetControls, stepVertical, crossingExtra: theme.crossingExtra,
});
