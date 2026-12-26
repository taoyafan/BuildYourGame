// 双指绝对位置控翅物理引擎 + 无尽写字楼峡谷赛道（体力续命环 + 双顶/双底收翅俯冲）

import { BLOCK_LENGTH, inBuilding, planBlock } from './blocks.js';
export const MIN_ALTITUDE = 1.6;
export const MAX_ALTITUDE = 21.5;
export const REVIVE_MIN_DIST = 25;
const REVIVE_GUARD = 1.5;
const REVIVE_APPROACH = 16;
const START_HEIGHT = 14.2;
const TUTORIAL_START_HEIGHT = START_HEIGHT + 2;
// 每项练习的悬停位置。重练从固定高度开始，避免继承上一次失误的偏移。
const TUTORIAL_STARTS = {
  dive: { z: 1, y: TUTORIAL_START_HEIGHT },
  climb: { z: 29, y: 9.2 },
  right: { z: 95, y: 14 },
};

function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// 教学示范手势唯一数据源：实机 canvas-ui 绘制高亮圆圈与自动化测试 100% 共用此函数
export function getTutorialDemoInput(mode, elapsedMs) {
  if (mode === 'dive') {
    return { left: 1, right: 1 };
  }
  if (mode === 'climb') {
    // 1.2s 均匀上下扇动（70% 幅度，已取消上抬扣升力惩罚，怎么滑都能稳爬）
    const phase = (elapsedMs % 1200) / 1200;
    const v = Math.cos(phase * Math.PI * 2) * 0.7;
    return { left: v, right: v };
  }
  if (mode === 'right') {
    // 前 0.85s 保持明显左高右低 (±0.45) 起倾，0.85~1.15s 平滑滑回中位，之后稳态滑行正穿路正中环 3
    if (elapsedMs < 850) return { left: 0.45, right: -0.45 };
    if (elapsedMs < 1150) {
      const p = (elapsedMs - 850) / 300;
      const v = 0.45 * (1 - p);
      return { left: v, right: -v };
    }
    return { left: 0, right: 0 };
  }
  return { left: 0, right: 0 };
}

export function resumeFromReady(state) {
  if (state.phase !== 'ready') return false;
  const wasTut = !!state.readyTutorial;
  state.readyTutorial = '';
  state.tutDemoMs = 0;
  state.phase = 'flying';
  return !wasTut;
}

export function createCourse(skipTutorial, runSeed = Math.random() * 1000 + 1) {
  const skip = !!skipTutorial;
  const course = {
    block: planBlock(0),
    rings: [],
    obstacles: [],
    winds: [],
    skipTutorial: skip,
    runSeed,
    nextRingIndex: 0,
    nextRingZ: skip ? 44 : 26,
    lastRingX: 0,
    lastRingY: skip ? START_HEIGHT : TUTORIAL_START_HEIGHT,
    nextObsIndex: 0,
    nextWindIndex: 0,
    generatedUntilZ: 0,
  };
  ensureCourseAhead(course, 0);
  return course;
}

export function ensureCourseAhead(course, playerZ) {
  const horizon = playerZ + 320;
  let added = false;

  while (course.nextRingZ < horizon) {
    const idx = course.nextRingIndex++;
    const z = course.nextRingZ;
    let rx = 0;
    let ry = 14.0;
    let radius = 3.2;
    let stepZ = 64;
    let tutorial = '';
    let kind = 'normal';
    let waveNum = 0;

    if (!course.skipTutorial && idx === 0) {
      rx = -4.0;
      ry = 10;
      radius = 3.4;
      stepZ = 66;
      tutorial = 'dive';
    } else if (!course.skipTutorial && idx === 1) {
      rx = -4.0;
      ry = 14;
      radius = 3.8;
      stepZ = 33;
      tutorial = 'climb';
    } else if (!course.skipTutorial && idx === 2) {
      rx = 0.3;
      ry = 11.8;
      radius = 3.4;
      stepZ = 56;
      tutorial = 'right';
    } else {
      const baseOffset = course.skipTutorial ? 0 : 3;
      const challengeIdx = idx - baseOffset;
      const wave = Math.floor(challengeIdx / 4);
      const posInWave = challengeIdx % 4;
      const tier = Math.min(1, wave / 3.5);
      const isHard = posInWave === 2;
      const isRelief = posInWave === 3;
      waveNum = wave + 1;

      const r1 = seededRand(course.runSeed + idx * 13.7);
      const r2 = seededRand(course.runSeed + idx * 29.3);
      const r3 = seededRand(course.runSeed + idx * 47.1);

      if (!course.skipTutorial && challengeIdx === 0) {
        // 紧跟教学环 3 的首个正式环：保持在中路偏左，顺势练一次左拉回正
        stepZ = 56;
        radius = 2.75;
        rx = -0.6 + (r1 - 0.5) * 2.2;
        ry = 13.4 + (r2 - 0.5) * 1.8;
      } else if (isHard) {
        kind = 'hard';
        stepZ = Math.round(50 - tier * 4);
        radius = Math.max(1.9, 2.35 - tier * 0.45);
        const dir = r1 < 0.5 ? 1 : -1;
        let dx = dir * (3.5 + r2 * (1.1 + tier * 0.5));
        if (Math.abs(course.lastRingX + dx) > 4.8) dx = -dx;
        rx = Math.max(-4.8, Math.min(4.8, course.lastRingX + dx));
        const dy = (r3 < 0.5 ? -1 : 1) * (2.3 + r2 * (1.1 + tier * 0.5));
        ry = Math.max(8.8, Math.min(17.4, course.lastRingY + dy));
      } else if (isRelief) {
        kind = 'relief';
        stepZ = 60;
        radius = Math.max(2.65, 3.0 - tier * 0.35);
        const dx = (r1 - 0.5) * 4.8;
        rx = Math.max(-4.3, Math.min(4.3, course.lastRingX + dx));
        const dy = (r2 - 0.5) * 3.2;
        ry = Math.max(10.2, Math.min(16.4, course.lastRingY + dy));
      } else {
        stepZ = Math.round(58 - tier * 6);
        radius = Math.max(2.15, 2.75 - tier * 0.55);
        const maxDx = challengeIdx === 0 ? 3.0 : (3.5 + tier * 0.9);
        let dx = (r1 - 0.5) * 2 * maxDx;
        if (Math.abs(dx) < 1.3) dx = (r2 < 0.5 ? 1 : -1) * (1.6 + r3 * 1.5);
        if (Math.abs(course.lastRingX + dx) > 4.7) dx = -dx;
        rx = Math.max(-4.7, Math.min(4.7, course.lastRingX + dx));
        const dy = (r3 - 0.5) * (3.8 + tier * 1.5);
        ry = Math.max(9.6, Math.min(16.8, course.lastRingY + dy));
      }

      if (isHard) {
        const wIdx = course.nextWindIndex++;
        const dir = r2 < 0.5 ? 1 : -1;
        const strength = (2.6 + Math.min(1.6, wave * 0.4)) * dir;
        course.winds.push({
          id: wIdx,
          zStart: z - 20,
          zEnd: z + 10,
          force: strength,
          label: dir > 0 ? '💨 强右侧风' : '💨 强左侧风',
        });
      }
    }

    course.lastRingX = rx;
    course.lastRingY = ry;
    course.rings.push({
      id: idx,
      z,
      x: rx,
      y: ry,
      r: radius,
      passed: false,
      mandatory: true,
      tutorial,
      kind,
      waveNum,
      pauseDone: false,
    });

    course.nextRingZ += stepZ;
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
    phase: 'title', // title | launch | flying | crashed | ready
    launchProgress: 0,
    x: 0,
    y: TUTORIAL_START_HEIGHT,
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
    readyTutorial: '',
    tutDemoMs: 0,
    tutPass: { dive: 0, climb: 0, right: 0 },
    leftBoostFlash: 0,
    rightBoostFlash: 0,
    leftDragFlash: 0,
    rightDragFlash: 0,
    course: createCourse(),
  };
}

function resetMotion(state) {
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
  state.stamina = 100;
  state.emptyStaminaTimer = 0;
  state.diveHoldTimer = 0;
  state.isDiving = false;
  state.boostTimer = 0;
  state.windForce = 0;
  state.windLabel = '';
  state.crashReason = '';
  state.crashTimer = 0;
  state.crashSpinX = 0;
  state.crashSpinZ = 0;
  state.leftBoostFlash = 0;
  state.rightBoostFlash = 0;
  state.leftDragFlash = 0;
  state.rightDragFlash = 0;
}

export function resetRun(state, skipTutorial, runSeed) {
  resetMotion(state);
  state.phase = 'flying';
  state.x = skipTutorial ? 0 : -4.0;
  state.y = skipTutorial ? START_HEIGHT : TUTORIAL_START_HEIGHT;
  state.z = 0;
  state.elapsed = 0;
  state.maxDist = 0;
  state.ringsPassed = 0;
  state.invulnTimer = 0.6;
  state.revivedThisRun = false;
  state.readyTutorial = '';
  state.course = createCourse(skipTutorial, runSeed);
}

function pauseTutorial(state, ring) {
  ring.pauseDone = true;
  resetMotion(state);
  state.vy = 0;
  state.phase = 'ready';
  state.readyTutorial = ring.tutorial;
  state.tutDemoMs = 0;
}

export function pendingLesson(state) {
  if (state.course.skipTutorial) return null;
  return state.course.rings.find(r => r.tutorial && !r.passed && !state.tutPass[r.tutorial]);
}

export function restartLesson(state, ring) {
  const start = TUTORIAL_STARTS[ring.tutorial];
  for (const previous of state.course.rings) {
    if (previous.id < ring.id) previous.passed = true;
  }
  state.ringsPassed = ring.id;
  state.x = -4;
  state.y = start.y;
  state.z = start.z;
  state.maxDist = start.z;
  state.elapsed = 0;
  state.invulnTimer = 0;
  state.course.block = planBlock(Math.floor(start.z / BLOCK_LENGTH));
  pauseTutorial(state, ring);
}

export function reviveRun(state) {
  // 以撞击时的里程选最近的环，忽略坠落动画中的漂移。向前看得到环，也不跳过未飞路段。
  const ring = state.course.rings.reduce((best, candidate) =>
    Math.abs(candidate.z - state.maxDist) < Math.abs(best.z - state.maxDist) ? candidate : best
  );
  resetMotion(state);
  state.phase = 'ready';
  state.readyTutorial = '';
  state.revivedThisRun = true;
  state.z = Math.min(state.maxDist, ring.z - REVIVE_APPROACH);
  state.x = ring.x;
  // 贴近环心高度悬停并取消向上初速度，避免复活起飞直接越过环顶。
  state.y = ring.y + 0.3;
  state.vy = 0;
  state.course.block = planBlock(Math.floor(state.z / BLOCK_LENGTH));
  state.invulnTimer = REVIVE_GUARD;
  ring.replay = ring.passed;
  ring.passed = false;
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
  state.tutDemoMs = (state.tutDemoMs || 0) + dt * 1000;
  if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  const stabilizing = state.revivedThisRun && state.invulnTimer > 0;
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

  // 2. 收翅俯冲检测（双指同拉最顶 >0.78 停住 >=0.18s），彻底删掉上抬扣升力惩罚
  const leftDown = Math.max(0, -state.leftVel);
  const rightDown = Math.max(0, -state.rightVel);

  const bothTop = state.leftAngle > 0.78 && state.rightAngle > 0.78 && Math.abs(state.leftVel) < 0.9 && Math.abs(state.rightVel) < 0.9;
  const bothBot = state.leftAngle < -0.78 && state.rightAngle < -0.78 && Math.abs(state.leftVel) < 0.9 && Math.abs(state.rightVel) < 0.9;
  if (!stabilizing && (bothTop || bothBot)) {
    state.diveHoldTimer += dt;
  } else {
    state.diveHoldTimer = 0;
  }
  state.isDiving = state.diveHoldTimer >= 0.18;

  // 只要往下扇翅膀就实打实给上升速度，上抬零惩罚！
  state.stamina = 100;
  const leftLift = Math.min(20.0, leftDown * 4.8);
  const rightLift = Math.min(20.0, rightDown * 4.8);

  if (leftDown > 1.2) {
    state.leftBoostFlash = 0.18;
    if (events.onFlap) events.onFlap('left', Math.min(1, leftDown / 5));
  }
  if (rightDown > 1.2) {
    state.rightBoostFlash = 0.18;
    if (events.onFlap) events.onFlap('right', Math.min(1, rightDown / 5));
  }

  // 3. 滚转角动量惯性（原版手感）：左右升力差 + 展翅静态倾斜差
  const liftDiff = leftLift - rightLift;
  const poseDiff = state.leftAngle - state.rightAngle;
  const rollTorque = liftDiff * 0.15 + poseDiff * 1.55;
  const control = stabilizing ? 1 - state.invulnTimer / REVIVE_GUARD : 1;
  state.rollVel += rollTorque * control * control * dt;
  state.rollVel *= Math.pow(0.18, dt);
  state.roll += state.rollVel * dt;

  // 4. 街机匀速垂直模型：
  // 滑翔与静态左右拐弯统一温和缓降 (-1.0 m/s)，收翅俯冲匀速快降 (-4.4 m/s)，往下扇翅直接稳升一段
  const targetSink = state.isDiving ? -4.4 : -1.0;
  const cosRoll = Math.max(0.35, Math.cos(state.roll));
  const netLift = (leftLift + rightLift) * 0.68 * cosRoll;

  const settleRate = state.isDiving ? 7.0 : 3.2;
  state.vy += ((targetSink - state.vy) * settleRate + netLift) * dt;
  state.vy = Math.max(-4.8, Math.min(11.0, state.vy));

  // 5. 前进速度：穿环触发纯 +Z（摄像机正前方）爽快突进加速，不放大横向偏差
  const syncFactor = 1 - Math.min(1, Math.abs(leftDown - rightDown) / 4.5);
  const flapThrust = (leftDown + rightDown) * 0.32 * (0.45 + 0.55 * syncFactor);
  const boosting = state.boostTimer > 0;
  const targetCruise = boosting ? 22.0 : (state.isDiving ? 14.5 : 11.4);
  const vzRate = boosting ? 6.0 : 1.8;
  state.vz += (flapThrust + (targetCruise - state.vz) * vzRate) * dt;
  state.vz = Math.max(8.0, Math.min(24.0, state.vz));

  // 6. 滚转拐弯 + 可视化楼宇横风（穿环正前方突进期间收稳横向漂移，给玩家调整余地）
  state.windForce = 0;
  state.windLabel = '';
  for (let i = 0; !stabilizing && i < state.course.winds.length; i++) {
    const w = state.course.winds[i];
    if (state.z >= w.zStart && state.z <= w.zEnd) {
      state.windForce = w.force;
      state.windLabel = w.label;
      break;
    }
  }

  const bankScale = boosting ? 0.55 : 1.0;
  const vxDrag = boosting ? 4.2 : 2.4;
  const bankTurn = Math.sin(state.roll) * 13.5 * bankScale;
  state.vx += (bankTurn + state.windForce - state.vx * vxDrag) * dt;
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

  // 连续通过时保留实际位置，只有失败重练或重新打开才回到练习起点。
  const lesson = pendingLesson(state);
  if (lesson && !lesson.pauseDone && state.z >= TUTORIAL_STARTS[lesson.tutorial].z && state.z < lesson.z - 8) {
    pauseTutorial(state, lesson);
    if (events.onTutorialPause) events.onTutorialPause(lesson.tutorial);
    return;
  }

  // 8. 判定加速环 + 全程漏环即失速坠机
  for (let i = 0; i < state.course.rings.length; i++) {
    const ring = state.course.rings[i];
    if (ring.passed) continue;
    if (Math.abs(state.z - ring.z) < 1.8) {
      const dx = state.x - ring.x;
      const dy = state.y - ring.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= (ring.r + 0.55) * (ring.r + 0.55)) {
        ring.passed = true;
        if (!ring.replay) state.ringsPassed += 1;
        ring.replay = false;
        // 纯 +Z（摄像机正前方）爽快突进，同时在突进期收稳横向漂移
        state.boostTimer = 0.7;
        state.vz = Math.max(state.vz + 5.5, 21.0);
        if (events.onRing) events.onRing(ring);
        continue;
      }
    }
    if (ring.mandatory && state.invulnTimer <= 0 && state.z > ring.z + 2.2) {
      triggerCrash(state, '❌ 漏掉金环，直接失速坠机！', events);
      return;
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
