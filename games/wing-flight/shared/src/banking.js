// 两种操作方式共用翼角响应、滚转力矩和横向惯性。右倾为正。
export const FLIP_ANGLE = 1.72;

// 单手版把升降拍翅单独叠加在画面上，计算滚转时只用左右压翼的角度和速度。
export function stepBank(state, dt, leftTarget, rightTarget, control = 1) {
  const wings = state.bankWings ?? state;
  const followRate = Math.min(1, dt * 28);
  const prevL = wings.leftAngle;
  const prevR = wings.rightAngle;
  wings.leftAngle += (leftTarget - wings.leftAngle) * followRate;
  wings.rightAngle += (rightTarget - wings.rightAngle) * followRate;

  const invDt = dt > 0.0001 ? 1 / dt : 60;
  wings.leftVel = (wings.leftAngle - prevL) * invDt;
  wings.rightVel = (wings.rightAngle - prevR) * invDt;

  const leftLift = Math.min(20, Math.max(0, -wings.leftVel) * 4.8);
  const rightLift = Math.min(20, Math.max(0, -wings.rightVel) * 4.8);
  // 回中只撤去力矩，玩家还需要反打来抵消已有的滚转和侧滑。
  const liftDiff = leftLift - rightLift;
  const poseDiff = wings.leftAngle - wings.rightAngle;
  const rollTorque = liftDiff * 0.15 + poseDiff * 1.55;
  state.rollVel += rollTorque * control * control * dt;
  state.rollVel *= Math.pow(0.18, dt);
  state.roll += state.rollVel * dt;
  return leftLift + rightLift;
}

export function stepLateral(state, dt, windForce = 0) {
  const boosting = state.boostTimer > 0;
  const bankScale = boosting ? 0.55 : 1.0;
  const vxDrag = boosting ? 4.2 : 2.4;
  const bankTurn = Math.sin(state.roll) * 13.5 * bankScale;
  state.vx += (bankTurn + windForce - state.vx * vxDrag) * dt;
  state.vx = Math.max(-12, Math.min(12, state.vx));

  state.x += state.vx * dt;
}
