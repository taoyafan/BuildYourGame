import { FLIP_ANGLE, stepBank, stepLateral } from './banking.js';
import { BLOCK_LENGTH, inBuilding, planBlock } from './blocks.js';
export const MIN_ALTITUDE = 1.6;
export const MAX_ALTITUDE = 21.5;
export const REVIVE_MIN_DIST = 25;
const REVIVE_GUARD = 1.5;
const REVIVE_APPROACH = 16;
const START_HEIGHT = 14.2;

function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function resumeFromReady(state) {
  if (state.phase !== 'ready') return false;
  const wasTut = !!state.readyTutorial;
  state.readyTutorial = '';
  state.tutDemoMs = 0;
  state.phase = 'flying';
  return !wasTut;
}

// 版本入口提供升降方式、可选的教学路线和街区参数。正式赛道和物理规则只有一份。
export function createFlightEngine({ stepVertical, resetControls, intro, routes, planDistrict, crossingExtra, flipReason }) {
  const block = (index, course) => planDistrict
    ? planDistrict(index, course) : planBlock(index, crossingExtra);
  function createCourse(skipTutorial, runSeed = Math.random() * 1000 + 1, stage) {
    const skip = !intro || !!skipTutorial;
    const fixed = !skip ? intro : routes?.[stage];
    const course = {
      stage: stage ?? (skip ? 3 : 1),
      finishCount: fixed ? (fixed.lessons?.length ?? 0) + fixed.route.length : 0,
      rings: [],
      obstacles: [],
      winds: [],
      skipTutorial: skip,
      runSeed,
      nextRingIndex: 0,
      nextRingZ: fixed?.firstZ ?? 44,
      lastRingX: 0,
      lastRingY: skip ? START_HEIGHT : intro.y,
      nextObsIndex: 0,
      nextWindIndex: 0,
      generatedUntilZ: 0,
    };
    course.block = block(0, course);
    ensureCourseAhead(course, 0);
    return course;
  }

  function lastPassedRing(rings) {
    for (let i = rings.length - 1; i >= 0; i--) {
      if (rings[i].passed) return rings[i];
    }
    return null;
  }

  function ensureCourseAhead(course, playerZ) {
    const horizon = playerZ + 320;
    let added = false;

    while (course.nextRingZ < horizon && (!course.finishCount || course.nextRingIndex < course.finishCount)) {
      const idx = course.nextRingIndex++;
      const z = course.nextRingZ;
      let rx = 0;
      let ry = 14.0;
      let radius = 3.2;
      let stepZ = 64;
      let tutorial = '';
      let kind = 'normal';
      let waveNum = 0;

      const lesson = !course.skipTutorial && intro.lessons[idx];
      if (lesson) {
        ({ x: rx, y: ry, r: radius, gap: stepZ, name: tutorial } = lesson);
      } else if (course.finishCount) {
        const gate = course.skipTutorial ? routes[course.stage].route[idx] : intro.route[idx - intro.lessons.length];
        ({ x: rx, y: ry, r: radius, gap: stepZ = 0 } = gate);
        if (idx + 1 === course.finishCount) kind = 'finish';
      } else {
        const challengeIdx = idx;
        const wave = Math.floor(challengeIdx / 4);
        const posInWave = challengeIdx % 4;
        const tier = Math.min(1, wave / 3.5);
        const isHard = posInWave === 2;
        const isRelief = posInWave === 3;
        waveNum = wave + 1;

        const r1 = seededRand(course.runSeed + idx * 13.7);
        const r2 = seededRand(course.runSeed + idx * 29.3);
        const r3 = seededRand(course.runSeed + idx * 47.1);

        if (isHard) {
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
      const checkpoint = intro && lastPassedRing(course.rings);
      course.rings = course.rings.filter(r => r === checkpoint || r.z >= playerZ - 50);
      course.winds = course.winds.filter(w => w.zEnd >= playerZ - 50);
    }
    return added;
  }

  function createFlightState() {
    const state = {
      phase: 'title', // title | launch | flying | crashed | ready | cleared
      launchProgress: 0,
      x: 0,
      y: intro?.y ?? START_HEIGHT,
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
      leftBoostFlash: 0,
      rightBoostFlash: 0,
      leftDragFlash: 0,
      rightDragFlash: 0,
      course: createCourse(),
    };
    resetControls?.(state);
    return state;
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
    resetControls?.(state);
  }

  function resetRun(state, skipTutorial, runSeed, stage) {
    resetMotion(state);
    state.phase = 'flying';
    skipTutorial = !intro || !!skipTutorial;
    state.x = skipTutorial ? 0 : intro.x;
    state.y = skipTutorial ? START_HEIGHT : intro.y;
    state.z = 0;
    state.elapsed = 0;
    state.maxDist = 0;
    state.ringsPassed = 0;
    state.invulnTimer = 0.6;
    state.revivedThisRun = false;
    state.readyTutorial = '';
    state.course = createCourse(skipTutorial, runSeed, stage);
  }

  function pauseTutorial(state, ring) {
    ring.pauseDone = true;
    resetMotion(state);
    state.vy = 0;
    state.phase = 'ready';
    state.readyTutorial = ring.tutorial;
    state.tutDemoMs = 0;
  }

  function pendingLesson(state) {
    if (state.course.skipTutorial) return null;
    return state.course.rings.find(r => r.tutorial && !r.passed && !r.replay);
  }

  function restartLesson(state, ring) {
    const start = intro.lessons[ring.id].start;
    for (const previous of state.course.rings) {
      if (previous.id < ring.id) previous.passed = true;
    }
    state.ringsPassed = ring.id;
    state.x = start.x ?? intro.x;
    state.y = start.y;
    state.z = start.z;
    state.maxDist = start.z;
    state.elapsed = 0;
    state.invulnTimer = 0;
    state.course.block = block(Math.floor(start.z / BLOCK_LENGTH), state.course);
    pauseTutorial(state, ring);
  }

  function reviveRun(state) {
    const rings = state.course.rings;
    // 分关版从最后穿过的环前续飞；无尽首环前失误则从首环前准备。
    const ring = intro ? (lastPassedRing(rings) ?? rings[0])
      : rings.reduce((best, r) => Math.abs(r.z - state.maxDist) < Math.abs(best.z - state.maxDist) ? r : best);
    resetMotion(state);
    state.phase = 'ready';
    state.readyTutorial = '';
    state.revivedThisRun = true;
    state.z = Math.min(state.maxDist, ring.z - REVIVE_APPROACH);
    state.x = ring.x;
    // 贴近环心高度悬停并取消向上初速度，避免复活起飞直接越过环顶。
    state.y = ring.y + 0.3;
    state.vy = 0;
    state.course.block = block(Math.floor(state.z / BLOCK_LENGTH), state.course);
    state.invulnTimer = REVIVE_GUARD;
    ring.replay = ring.passed;
    ring.passed = false;
  }

  function getObstaclePos(obs, t) {
    const ox = obs.swayAmp ? obs.x + Math.sin(t * obs.swaySpeed + obs.phase) * obs.swayAmp : obs.x;
    return { x: ox, y: obs.y, z: obs.z };
  }

  function stepFlight(state, dt, events) {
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

    if (state.phase !== 'flying' || dt <= 0) return;

    state.elapsed += dt;
    state.tutDemoMs = (state.tutDemoMs || 0) + dt * 1000;
    if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
    const stabilizing = state.revivedThisRun && state.invulnTimer > 0;
    if (state.boostTimer > 0) state.boostTimer = Math.max(0, state.boostTimer - dt);
    if (state.leftBoostFlash > 0) state.leftBoostFlash = Math.max(0, state.leftBoostFlash - dt);
    if (state.rightBoostFlash > 0) state.rightBoostFlash = Math.max(0, state.rightBoostFlash - dt);
    if (state.leftDragFlash > 0) state.leftDragFlash = Math.max(0, state.leftDragFlash - dt);
    if (state.rightDragFlash > 0) state.rightDragFlash = Math.max(0, state.rightDragFlash - dt);

    const control = stabilizing ? 1 - state.invulnTimer / REVIVE_GUARD : 1;
    const totalLift = stepBank(state, dt, state.leftTarget, state.rightTarget, control);
    const flapThrust = stepVertical(state, dt, events, totalLift, stabilizing);

    // 巡航、俯冲和穿环加速都由同一速度曲线驱动。
    const boosting = state.boostTimer > 0;
    const targetCruise = boosting ? 22.0 : (state.isDiving ? 14.5 : 11.4);
    const vzRate = boosting ? 6.0 : 1.8;
    state.vz += (flapThrust + (targetCruise - state.vz) * vzRate) * dt;
    state.vz = Math.max(8.0, Math.min(24.0, state.vz));

    // 滚转拐弯 + 可视化楼宇横风（穿环正前方突进期间收稳横向漂移，给玩家调整余地）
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

    stepLateral(state, dt, state.windForce);

    // 高度、前进距离与俯仰表现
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
    if (lesson && !lesson.pauseDone && state.z >= intro.lessons[lesson.id].start.z && state.z < lesson.z - 8) {
      pauseTutorial(state, lesson);
      if (events.onTutorialPause) events.onTutorialPause(lesson.tutorial);
      return;
    }

    // 判定加速环 + 全程漏环即失速坠机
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
          if (!ring.tutorial || intro.lessons[ring.id].boost !== false) {
            state.boostTimer = 0.7;
            state.vz = Math.max(state.vz + 5.5, 21.0);
          }
          if (ring.kind === 'finish') state.phase = 'cleared';
          if (events.onRing) events.onRing(ring);
          if (state.phase === 'cleared') return;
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
      state.course.block = block(blockIndex, state.course);
    }

    // 翻车/碰撞判定（无尽模式）
    if (state.invulnTimer <= 0) {
      if (Math.abs(state.roll) > FLIP_ANGLE) {
        triggerCrash(state, flipReason, events);
        return;
      }
      if (state.y <= MIN_ALTITUDE) {
        const msg = state.stamina <= 0
          ? '没力气了！漏掉加速环体力耗尽坠机！'
          : state.course.block.water ? '扑通，掉进海里了！' : '一头栽到街上了！';
        triggerCrash(state, msg, events);
        return;
      }
      if (inBuilding(state.course.block, state.x, state.y, state.z)) {
        triggerCrash(state, state.course.block.kind === 'bridge' ? '哎呀，撞到桥塔了！' : '啪叽！整张脸贴在了写字楼玻璃上！', events);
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

  return {
    createFlightState, resetRun, resumeFromReady, reviveRun, stepFlight,
    createCourse, ensureCourseAhead, pendingLesson, restartLesson,
  };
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
