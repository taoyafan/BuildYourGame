// 双指绝对位置控翅物理引擎 + 无尽写字楼峡谷赛道（体力续命环 + 双顶/双底收翅俯冲）

import { BLOCK_LENGTH, inBuilding, planBlock } from './blocks.js';
export const MIN_ALTITUDE = 1.6;
export const MAX_ALTITUDE = 21.5;
export const REVIVE_MIN_DIST = 25;

function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createCourse() {
  const course = {
    block: planBlock(0),
    rings: [],
    obstacles: [],
    winds: [],
    nextRingIndex: 0,
    nextRingZ: 30,
    lastRingX: 0,
    lastRingY: 13.8,
    nextObsIndex: 0,
    nextWindIndex: 0,
    generatedUntilZ: 0,
  };
  ensureCourseAhead(course, 0);
  return course;
}

export function ensureCourseAhead(course, playerZ) {
  const horizon = playerZ + 260;
  let added = false;

  while (course.nextRingZ < horizon) {
    const idx = course.nextRingIndex++;
    const z = course.nextRingZ;
    let rx = 0;
    let ry = 13.8;
    let radius = 3.4;

    if (idx > 0) {
      // 阶梯/波浪式难度：每 4 个环为一波（0,1 铺垫 -> 2 招牌险环+强侧风 -> 3 喘气奖励环），每波整体难度再抬一阶
      const wave = Math.floor((idx - 1) / 4);
      const posInWave = (idx - 1) % 4;
      const tier = Math.min(1, wave / 4);
      const isHard = posInWave === 2;
      const isRelief = posInWave === 3;

      if (isHard) {
        radius = Math.max(2.05, 2.5 - tier * 0.4);
        const dirX = idx % 2 === 1 ? 1 : -1;
        const minOff = radius + 0.7;
        rx = dirX * Math.min(5.2, minOff + seededRand(idx * 3.1) * (0.9 + tier * 0.6));
        ry = wave % 2 === 0
          ? Math.max(9.6, course.lastRingY - (2.4 + tier * 0.7))
          : Math.min(17.2, course.lastRingY + (2.4 + tier * 0.7));
      } else if (isRelief) {
        // 喘气奖励环：更大但仍需小幅微调
        radius = Math.max(2.65, 3.0 - tier * 0.3);
        const dirX = idx % 2 === 1 ? 1 : -1;
        rx = dirX * (2.2 + seededRand(idx * 4.7) * 1.0);
        ry = 13.4 + (seededRand(idx * 6.3) - 0.5) * 1.4;
      } else {
        // 常规铺垫环：|x| >= radius + 0.35，直飞不拐弯必漏第 2 环，且左右切换顺手
        radius = Math.max(2.25, 2.8 - tier * 0.4);
        const dirX = idx % 2 === 1 ? 1 : -1;
        const minOff = radius + 0.35;
        rx = dirX * Math.min(4.6, minOff + seededRand(idx * 3.1) * (0.65 + tier * 0.5));
        const targetY = 12.8 + seededRand(idx * 7.3) * 2.8;
        ry = Math.max(course.lastRingY - 2.0, Math.min(course.lastRingY + 2.0, targetY));
      }

      // 招牌险环必配强侧风；后续波次铺垫环偶现轻侧风
      if (isHard) {
        const wIdx = course.nextWindIndex++;
        const dir = wIdx % 2 === 0 ? 1 : -1;
        const strength = (3.0 + Math.min(1.8, wave * 0.45)) * dir;
        course.winds.push({
          id: wIdx,
          zStart: z - 18,
          zEnd: z + 12,
          force: strength,
          label: dir > 0 ? '💨 强右侧风' : '💨 强左侧风',
        });
      }
    }

    course.lastRingX = rx;
    course.lastRingY = ry;
    course.rings.push({ id: idx, z, x: rx, y: ry, r: radius, passed: false });

    course.nextRingZ += 44;
    course.generatedUntilZ = z;
    added = true;
  }

  if (added) {
    // 保留复活回退距离及相机后方的物件，限制长局内存和每帧遍历量。
    course.rings = course.rings.filter(r => r.z >= playerZ - 50);
    course.winds = course.winds.filter(w => w.zEnd >= playerZ - 50);
  }
  return added;
}

export function createFlightState() {
  return {
    phase: 'title', // title | launch | flying | crashed
    launchProgress: 0,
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
    emptyStaminaTimer: 0,
    diveHoldTimer: 0,
    isDiving: false,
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
  state.emptyStaminaTimer = 0;
  state.diveHoldTimer = 0;
  state.isDiving = false;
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
  state.emptyStaminaTimer = 0;
  state.diveHoldTimer = 0;
  state.isDiving = false;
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

  // 2. 收翅俯冲检测（双指同拉最顶 >0.72 或同压最底 <-0.72）+ 体力消耗
  const leftDown = Math.max(0, -state.leftVel);
  const rightDown = Math.max(0, -state.rightVel);
  const leftUpExcess = Math.max(0, state.leftVel - 3.8);
  const rightUpExcess = Math.max(0, state.rightVel - 3.8);

  const bothTop = state.leftAngle > 0.78 && state.rightAngle > 0.78 && Math.abs(state.leftVel) < 0.8 && Math.abs(state.rightVel) < 0.8;
  const bothBot = state.leftAngle < -0.78 && state.rightAngle < -0.78 && Math.abs(state.leftVel) < 0.8 && Math.abs(state.rightVel) < 0.8;
  // 必须持续在顶点或底点停住 >= 0.22s 才进入收翅俯冲，正常上下扇翅经过顶点绝不误触抖动
  if (bothTop || bothBot) {
    state.diveHoldTimer += dt;
  } else {
    state.diveHoldTimer = 0;
  }
  state.isDiving = state.diveHoldTimer >= 0.22;

  // 俯冲几乎不耗体力；普通扇翅消耗体力（满体力可飞约 65m，漏环必坠机但追环够用）
  const baseDrain = state.isDiving ? 3.5 : 10.2;
  const staminaDrain = (baseDrain + (leftDown + rightDown) * 1.75) * dt;
  state.stamina = Math.max(0, state.stamina - staminaDrain);

  // 体力归零：0.45 秒急坠立刻死亡，不磨叽拖到底部
  if (state.stamina <= 0) {
    state.emptyStaminaTimer += dt;
    if (state.emptyStaminaTimer >= 0.45) {
      triggerCrash(state, '没力气了！漏掉加速环体力耗尽坠机！', events);
      return;
    }
  } else {
    state.emptyStaminaTimer = 0;
  }

  const powerScale = state.stamina > 0 ? (state.stamina < 15 ? 0.45 + (state.stamina / 15) * 0.55 : 1) : 0.0;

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

  // 4. 滑翔缓降 vs 普通下落 vs 收翅快速俯冲
  const isGliding = !state.isDiving && Math.abs(state.leftAngle) < 0.35 && Math.abs(state.rightAngle) < 0.35 &&
    leftDown < 0.5 && rightDown < 0.5;
  const gravity = state.isDiving ? 15.5 : (isGliding ? 4.2 : 6.8);

  const cosRoll = Math.max(-0.2, Math.cos(state.roll));
  const netLift = (leftLift + rightLift) * 0.85 * Math.max(0.22, cosRoll) - (leftPenalty + rightPenalty) * 0.65;
  const boostLift = state.boostTimer > 0 ? 5.0 : 0;

  state.vy += (netLift + boostLift - gravity) * dt;
  // 俯冲时减少垂直阻力，快速扎下去
  state.vy *= Math.pow(state.isDiving ? 0.72 : 0.42, dt);
  state.vy = Math.max(-18, Math.min(14, state.vy));

  // 5. 前进速度：同步拍翅或收翅俯冲小幅提速
  const syncFactor = 1 - Math.min(1, Math.abs(leftDown - rightDown) / 4.5);
  const flapThrust = (leftDown + rightDown) * 0.42 * (0.45 + 0.55 * syncFactor) * powerScale;
  const targetCruise = state.boostTimer > 0 ? 22.5 : (state.isDiving ? 15.2 : (state.stamina > 0 ? 10.8 : 6.5));
  state.vz += (flapThrust + (targetCruise - state.vz) * 1.6) * dt;
  state.vz = Math.max(5.5, Math.min(26, state.vz));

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
    state.maxDist = state.z;
  }

  // 无尽模式向前增量生成赛道
  if (ensureCourseAhead(state.course, state.z) && events.onCourseExtended) {
    events.onCourseExtended();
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

  const blockIndex = Math.floor(state.z / BLOCK_LENGTH);
  if (state.course.block.start !== blockIndex * BLOCK_LENGTH) {
    state.course.block = planBlock(blockIndex);
  }

  // 9. 翻车/碰撞判定（无尽模式）
  if (state.invulnTimer <= 0) {
    if (Math.abs(state.roll) > 1.72) {
      triggerCrash(state, '两只手打架翻了个底朝天！', events);
      return;
    }
    if (state.y <= MIN_ALTITUDE) {
      const msg = state.stamina <= 0
        ? '没力气了！漏掉加速环体力耗尽坠机！'
        : '一头栽到街上了！';
      triggerCrash(state, msg, events);
      return;
    }
    if (inBuilding(state.course.block, state.x, state.y, state.z)) {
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
