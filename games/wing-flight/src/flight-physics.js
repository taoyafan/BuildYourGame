// 双指绝对位置控翅物理引擎 + 300m 固定终点写字楼峡谷赛道

export const COURSE_LENGTH = 300;
export const CANYON_HALF_WIDTH = 9.4;
export const MIN_ALTITUDE = 1.6;
export const MAX_ALTITUDE = 21.5;
export const REVIVE_MIN_DIST = 30;

export function createCourse() {
  // 8 个亮金色加速环：第 1 个在 30m 顺手高度（轻扇两下就能钻进），后续逐步收窄并左右错开
  const rings = [
    { id: 0, z: 30,  x: 0.0,  y: 13.8, r: 3.2, passed: false },
    { id: 1, z: 68,  x: 3.0,  y: 14.0, r: 2.9, passed: false },
    { id: 2, z: 106, x: -3.2, y: 15.2, r: 2.65, passed: false },
    { id: 3, z: 144, x: 3.6,  y: 14.6, r: 2.5, passed: false },
    { id: 4, z: 182, x: -3.8, y: 16.2, r: 2.4, passed: false },
    { id: 5, z: 220, x: 3.2,  y: 15.6, r: 2.3, passed: false },
    { id: 6, z: 256, x: -2.8, y: 16.8, r: 2.2, passed: false },
    { id: 7, z: 286, x: 0.6,  y: 16.0, r: 2.1, passed: false },
  ];

  // 障碍：空调外机(ac)、亮橙色擦窗吊篮(gondola)、呆萌大鸽子(pigeon)
  const obstacles = [
    { id: 0, type: 'ac',      z: 50,  x: -6.8, y: 13.8, w: 3.4, h: 2.2, d: 2.4 },
    { id: 1, type: 'gondola', z: 86,  x: 1.5,  y: 15.8, w: 4.4, h: 1.8, d: 2.0, swayAmp: 1.6, swaySpeed: 1.2, phase: 0.2 },
    { id: 2, type: 'ac',      z: 124, x: 6.8,  y: 15.0, w: 3.5, h: 2.2, d: 2.4 },
    { id: 3, type: 'pigeon',  z: 162, x: 0.0,  y: 16.5, w: 2.2, h: 1.6, d: 2.0, swayAmp: 4.8, swaySpeed: 1.5, phase: 1.1 },
    { id: 4, type: 'gondola', z: 200, x: -1.8, y: 17.2, w: 4.5, h: 1.8, d: 2.0, swayAmp: 1.9, swaySpeed: 1.35, phase: 2.3 },
    { id: 5, type: 'ac',      z: 238, x: -6.7, y: 17.5, w: 3.6, h: 2.4, d: 2.4 },
    { id: 6, type: 'pigeon',  z: 270, x: 0.5,  y: 17.8, w: 2.2, h: 1.6, d: 2.0, swayAmp: 5.0, swaySpeed: 1.7, phase: 0.6 },
  ];

  // 可视化楼宇横风区（force > 0 向右吹，force < 0 向左吹）
  const winds = [
    { zStart: 88,  zEnd: 118, force: 3.2,  label: '💨 右侧横风' },
    { zStart: 166, zEnd: 196, force: -3.8, label: '💨 左侧横风' },
    { zStart: 242, zEnd: 280, force: 4.4,  label: '💨 强右侧风' },
  ];

  return { rings, obstacles, winds };
}

export function createFlightState() {
  return {
    phase: 'title', // title | flying | crashed | cleared
    x: 0,
    y: 14.2,
    z: 0,
    vx: 0,
    vy: 1.6,
    vz: 11.4,
    roll: 0,        // 弧度：>0 向右倾，<0 向左倾
    rollVel: 0,
    pitch: 0.06,
    // 翅膀绝对位置 [-1, +1]：+1 抬到最顶，-1 扇到最底，0 水平滑翔
    leftTarget: 0,
    rightTarget: 0,
    leftAngle: 0,
    rightAngle: 0,
    leftVel: 0,
    rightVel: 0,
    elapsed: 0,
    maxDist: 0,
    ringsPassed: 0,
    stamina: 100, // 翅膀体力 0~100：扇翅消耗体力，钻进金色加速环瞬间回满
    boostTimer: 0,
    invulnTimer: 0,
    windForce: 0,
    windLabel: '',
    crashReason: '',
    crashTimer: 0,
    crashSpinX: 0,
    crashSpinZ: 0,
    revivedThisRun: false,
    leftBoostFlash: 0,
    rightBoostFlash: 0,
    leftDragFlash: 0,
    rightDragFlash: 0,
    lastSafeZ: 0,
    lastSafeX: 0,
    lastSafeY: 14.2,
    course: createCourse(),
  };
}

export function resetRun(state) {
  state.phase = 'flying';
  state.x = 0;
  state.y = 14.2;
  state.z = 0;
  state.vx = 0;
  state.vy = 1.8;
  state.vz = 11.6;
  state.roll = 0;
  state.rollVel = 0;
  state.pitch = 0.05;
  state.leftTarget = 0;
  state.rightTarget = 0;
  state.leftAngle = 0;
  state.rightAngle = 0;
  state.leftVel = 0;
  state.rightVel = 0;
  state.elapsed = 0;
  state.maxDist = 0;
  state.ringsPassed = 0;
  state.stamina = 100;
  state.boostTimer = 0;
  state.invulnTimer = 0.6;
  state.windForce = 0;
  state.windLabel = '';
  state.crashReason = '';
  state.crashTimer = 0;
  state.crashSpinX = 0;
  state.crashSpinZ = 0;
  state.revivedThisRun = false;
  state.leftBoostFlash = 0;
  state.rightBoostFlash = 0;
  state.leftDragFlash = 0;
  state.rightDragFlash = 0;
  state.lastSafeZ = 0;
  state.lastSafeX = 0;
  state.lastSafeY = 14.2;
  state.course = createCourse();
}

export function reviveRun(state) {
  // 拉回到摔落点前方约 15m 的安全高空平飞起手 + 1.2s 防撞保护
  const targetZ = Math.max(4, Math.min(state.maxDist - 15, state.z - 15));
  state.phase = 'flying';
  state.z = targetZ;
  state.x = Math.max(-3.5, Math.min(3.5, state.lastSafeX * 0.4));
  state.y = Math.max(14.5, Math.min(18.5, state.lastSafeY + 1.2));
  state.vx = 0;
  state.vy = 1.4;
  state.vz = 12.2;
  state.roll = 0;
  state.rollVel = 0;
  state.pitch = 0.04;
  state.leftTarget = 0;
  state.rightTarget = 0;
  state.leftAngle = 0;
  state.rightAngle = 0;
  state.leftVel = 0;
  state.rightVel = 0;
  state.invulnTimer = 1.2;
  state.stamina = 100;
  state.boostTimer = 0.45;
  state.crashReason = '';
  state.crashTimer = 0;
  state.revivedThisRun = true;
}

export function getObstaclePos(obs, t) {
  const ox = obs.swayAmp ? obs.x + Math.sin(t * obs.swaySpeed + obs.phase) * obs.swayAmp : obs.x;
  return { x: ox, y: obs.y, z: obs.z };
}

export function stepFlight(state, dt, events) {
  if (state.phase === 'crashed') {
    state.crashTimer += dt;
    state.vy -= 18 * dt;
    state.x += state.vx * dt;
    state.y = Math.max(MIN_ALTITUDE, state.y + state.vy * dt);
    state.z += state.vz * dt;
    state.vx *= Math.pow(0.25, dt);
    state.vz *= Math.pow(0.25, dt);
    state.roll += state.crashSpinZ * dt;
    state.pitch += state.crashSpinX * dt;
    return;
  }

  if (state.phase !== 'flying') return;

  state.elapsed += dt;
  if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  if (state.boostTimer > 0) state.boostTimer = Math.max(0, state.boostTimer - dt);
  if (state.leftBoostFlash > 0) state.leftBoostFlash = Math.max(0, state.leftBoostFlash - dt);
  if (state.rightBoostFlash > 0) state.rightBoostFlash = Math.max(0, state.rightBoostFlash - dt);
  if (state.leftDragFlash > 0) state.leftDragFlash = Math.max(0, state.leftDragFlash - dt);
  if (state.rightDragFlash > 0) state.rightDragFlash = Math.max(0, state.rightDragFlash - dt);

  // 1. 翅膀零延迟高响应跟随绝对目标位置
  const followRate = Math.min(1, dt * 28);
  const prevL = state.leftAngle;
  const prevR = state.rightAngle;
  state.leftAngle += (state.leftTarget - state.leftAngle) * followRate;
  state.rightAngle += (state.rightTarget - state.rightAngle) * followRate;

  const invDt = dt > 0.0001 ? 1 / dt : 60;
  state.leftVel = (state.leftAngle - prevL) * invDt;
  state.rightVel = (state.rightAngle - prevR) * invDt;

  // 2. 体力消耗与慢抬快压气动不对称：扇翅消耗体力，不钻环约 50m 力竭坠机
  const leftDown = Math.max(0, -state.leftVel);
  const rightDown = Math.max(0, -state.rightVel);
  const leftUpExcess = Math.max(0, state.leftVel - 3.8);
  const rightUpExcess = Math.max(0, state.rightVel - 3.8);

  const staminaDrain = (11.5 + (leftDown + rightDown) * 2.15) * dt;
  state.stamina = Math.max(0, state.stamina - staminaDrain);
  const powerScale = state.stamina > 0 ? (state.stamina < 15 ? 0.45 + (state.stamina / 15) * 0.55 : 1) : 0.08;

  const leftLift = Math.min(14.5, leftDown * 3.45) * powerScale;
  const rightLift = Math.min(14.5, rightDown * 3.45) * powerScale;
  const leftPenalty = Math.min(3.5, leftUpExcess * 0.48);
  const rightPenalty = Math.min(3.5, rightUpExcess * 0.48);

  if (leftDown > 1.2) {
    state.leftBoostFlash = 0.18;
    if (events.onFlap) events.onFlap('left', Math.min(1, leftDown / 5));
  }
  if (rightDown > 1.2) {
    state.rightBoostFlash = 0.18;
    if (events.onFlap) events.onFlap('right', Math.min(1, rightDown / 5));
  }
  if (leftUpExcess > 1.2) {
    state.leftDragFlash = 0.18;
    if (events.onDragWarn) events.onDragWarn('left');
  }
  if (rightUpExcess > 1.2) {
    state.rightDragFlash = 0.18;
    if (events.onDragWarn) events.onDragWarn('right');
  }

  // 3. 滚转角动量惯性：左右升力差 + 展翅静态倾斜差
  const liftDiff = leftLift - rightLift;
  const poseDiff = state.leftAngle - state.rightAngle;
  const rollTorque = liftDiff * 0.19 + poseDiff * 1.45;
  state.rollVel += rollTorque * dt;
  state.rollVel *= Math.pow(0.18, dt);
  state.roll += state.rollVel * dt;

  // 4. 滑翔缓降 vs 扇翅明显上窜
  const isGliding = Math.abs(state.leftAngle) < 0.35 && Math.abs(state.rightAngle) < 0.35 &&
    leftDown < 0.5 && rightDown < 0.5;
  const gravity = isGliding ? 4.2 : 6.8;

  const cosRoll = Math.max(-0.2, Math.cos(state.roll));
  const netLift = (leftLift + rightLift) * 0.85 * Math.max(0.22, cosRoll) - (leftPenalty + rightPenalty) * 0.65;
  const boostLift = state.boostTimer > 0 ? 5.0 : 0;

  state.vy += (netLift + boostLift - gravity) * dt;
  // 适度垂直阻尼，保留“拍一下就明显往上窜”的直观反馈
  state.vy *= Math.pow(0.42, dt);
  state.vy = Math.max(-12, Math.min(14, state.vy));

  // 5. 前进速度：有体力时同步拍翅加速，力竭后速度衰减
  const syncFactor = 1 - Math.min(1, Math.abs(leftDown - rightDown) / 4.5);
  const flapThrust = (leftDown + rightDown) * 0.42 * (0.45 + 0.55 * syncFactor) * powerScale;
  const targetCruise = state.boostTimer > 0 ? 22.5 : (state.stamina > 0 ? 10.6 : 6.5);
  state.vz += (flapThrust + (targetCruise - state.vz) * 1.45) * dt;
  state.vz = Math.max(5.5, Math.min(25, state.vz));

  // 6. 滚转拐弯 + 可视化楼宇横风
  state.windForce = 0;
  state.windLabel = '';
  for (let i = 0; i < state.course.winds.length; i++) {
    const w = state.course.winds[i];
    if (state.z >= w.zStart && state.z <= w.zEnd) {
      state.windForce = w.force;
      state.windLabel = w.label;
      break;
    }
  }

  const bankTurn = Math.sin(state.roll) * 13.5;
  state.vx += (bankTurn + state.windForce - state.vx * 2.4) * dt;
  state.vx = Math.max(-12, Math.min(12, state.vx));

  // 7. 积分位置与俯仰表现
  state.x += state.vx * dt;
  state.y += state.vy * dt;
  state.z += state.vz * dt;
  state.pitch = Math.max(-0.45, Math.min(0.45, state.vy * 0.045));

  if (state.y > MAX_ALTITUDE) {
    state.y = MAX_ALTITUDE;
    state.vy = Math.min(0, state.vy);
  }

  if (state.z > state.maxDist) {
    state.maxDist = Math.min(COURSE_LENGTH, state.z);
  }

  // 记录安全点（每过 12m 且姿态较稳时更新）
  if (Math.abs(state.roll) < 0.7 && state.y > 7 && state.z > state.lastSafeZ + 10) {
    state.lastSafeZ = state.z;
    state.lastSafeX = state.x;
    state.lastSafeY = state.y;
  }

  // 8. 判定加速环
  for (let i = 0; i < state.course.rings.length; i++) {
    const ring = state.course.rings[i];
    if (ring.passed) continue;
    if (Math.abs(state.z - ring.z) < 1.8) {
      const dx = state.x - ring.x;
      const dy = state.y - ring.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= (ring.r + 0.55) * (ring.r + 0.55)) {
        ring.passed = true;
        state.ringsPassed += 1;
        state.stamina = 100; // 钻环瞬间满血续命！
        state.boostTimer = 0.78;
        state.vy = Math.max(state.vy, 3.6);
        state.vz = Math.min(24, state.vz + 4.8);
        state.lastSafeZ = ring.z;
        state.lastSafeX = ring.x;
        state.lastSafeY = ring.y;
        if (events.onRing) events.onRing(ring);
      }
    }
  }

  // 9. 判定到达 300m 终点
  if (state.z >= COURSE_LENGTH) {
    state.z = COURSE_LENGTH;
    state.maxDist = COURSE_LENGTH;
    state.phase = 'cleared';
    if (events.onClear) events.onClear();
    return;
  }

  // 10. 翻车/碰撞判定
  if (state.invulnTimer <= 0) {
    if (Math.abs(state.roll) > 1.72) {
      triggerCrash(state, '两只手打架翻了个底朝天！', events);
      return;
    }
    if (state.y <= MIN_ALTITUDE) {
      const msg = state.stamina <= 0
        ? '没力气了！漏掉加速环体力耗尽坠机！'
        : '一头栽进写字楼楼下花坛！';
      triggerCrash(state, msg, events);
      return;
    }
    if (Math.abs(state.x) >= CANYON_HALF_WIDTH) {
      triggerCrash(state, '啪叽！整张脸贴在了写字楼玻璃上！', events);
      return;
    }
    for (let i = 0; i < state.course.obstacles.length; i++) {
      const obs = state.course.obstacles[i];
      if (Math.abs(state.z - obs.z) > obs.d * 0.5 + 0.7) continue;
      const pos = getObstaclePos(obs, state.elapsed);
      if (Math.abs(state.x - pos.x) < obs.w * 0.5 + 0.65 &&
          Math.abs(state.y - pos.y) < obs.h * 0.5 + 0.75) {
        const msg = obs.type === 'ac'
          ? '咣当！一头撞在空调外机上！'
          : obs.type === 'gondola'
            ? '哐当！挂在了擦窗吊篮上！'
            : '扑棱！和一只呆萌大鸽子正面相撞！';
        triggerCrash(state, msg, events);
        return;
      }
    }
  }
}

function triggerCrash(state, reason, events) {
  state.phase = 'crashed';
  state.crashReason = reason;
  state.crashTimer = 0;
  state.crashSpinZ = (state.roll >= 0 ? 1 : -1) * (4.5 + Math.random() * 3);
  state.crashSpinX = -3.2;
  state.vy = Math.max(2.5, state.vy * 0.4);
  state.vx = -state.vx * 0.45 + (state.x > 0 ? -2.2 : 2.2);
  state.vz = state.vz * 0.25;
  if (events.onCrash) events.onCrash(reason);
}
