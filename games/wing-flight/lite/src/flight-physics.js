import { BLOCK_LENGTH, inBuilding, planBlock, variation } from '../../shared/src/blocks.js';
import { theme } from './theme.js';

export const REVIVE_MIN_DIST = 25;
const START_Y = 14;
const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));
const blockAt = z => planBlock(Math.floor(z / BLOCK_LENGTH), theme.crossingExtra);

// 一段连续升降配一段横向转弯。改变波长、方向和幅度，限制相邻环的位移。
function extend(course, z) {
  if (course.nextZ > z + 210) return false;
  course.rings = course.rings.filter(r => r.z >= z - 60);
  while (course.nextZ <= z + 210) {
    const i = course.index++;
    const tier = Math.min(1, i / 36);
    const segment = Math.floor(i / 5);
    const seed = course.seed + segment * 17;
    const side = variation(seed) < 0.5 ? 1 : -1;
    const h = variation(seed + 4) * Math.PI * 2;
    const x = i ? side * Math.sin(i * 0.96 + h) * (4 + 1.8 * tier) : 0;
    const y = i ? 13 + Math.sin(i * 1.18 - h) * (4.1 + 1.8 * tier) : START_Y;
    course.x += clamp(x - course.x, 3.4 + 1.6 * tier);
    course.y += clamp(y - course.y, 3.3 + 1.6 * tier);
    const tight = i >= 6 && i % 5 === 2;
    course.rings.push({
      id: i, x: course.x, y: course.y, z: course.nextZ,
      r: i < 2 ? 3.35 : (tight ? 2.55 : 3.05) - 0.65 * tier,
      passed: false, kind: tight ? 'hard' : 'normal',
    });
    course.nextZ += (i % 5 === 4 ? 39 : 32) - Math.round(tier * 6);
  }
  return true;
}

function resetMotion(s) {
  Object.assign(s, {
    aim: null, vx: 0, vy: 0, vz: 14, roll: 0, pitch: 0,
    wingPhase: 0, leftAngle: 0, rightAngle: 0, leftVel: 0, rightVel: 0,
    isDiving: false, boostTimer: 0, crashTimer: 0, crashReason: '',
  });
}

export function resetRun(s, skipTutorial, seed = Math.random() * 1000) {
  resetMotion(s);
  Object.assign(s, {
    x: 0, y: START_Y, z: 0, elapsed: 0, phase: 'ready', launchProgress: 0,
    ringsPassed: 0, maxDist: 0, revivedThisRun: false,
    course: {
      skipTutorial, seed, rings: [], winds: [], block: blockAt(0),
      x: 0, y: START_Y, index: 0, nextZ: 28,
    },
  });
  extend(s.course, 0);
}

export function createFlightState() {
  const s = {};
  resetRun(s, true);
  s.phase = 'title';
  return s;
}

export function resumeFromReady(s) {
  if (s.phase !== 'ready') return false;
  s.phase = 'flying';
  return true;
}

export function reviveRun(s) {
  // 重飞最近的一环，悬停时不计时，已经通过的环只给加速。
  const ring = s.course.rings.reduce((a, b) =>
    Math.abs(a.z - s.maxDist) < Math.abs(b.z - s.maxDist) ? a : b);
  resetMotion(s);
  s.revivedThisRun = true;
  s.phase = 'ready';
  s.z = Math.min(s.maxDist, ring.z - 21);
  s.x = ring.x;
  s.y = ring.y;
  s.course.block = blockAt(s.z);
  ring.replay = ring.passed;
  ring.passed = false;
}

function crash(s, reason, events) {
  s.phase = 'crashed';
  s.crashReason = reason;
  s.vy = 2;
  s.vz *= 0.25;
  s.vx *= -0.3;
  events.onCrash(reason);
}

function move(s, dt, events) {
  const dx = s.aim ? s.aim.x - s.x : 0;
  const dy = s.aim ? s.aim.y - s.y : 0;
  // 限速、缓入和刹车只依据手势，环心不参与操控。
  const response = 1 - Math.exp(-17 * dt);
  s.vx += (clamp(dx * 6, 9.6) - s.vx) * response;
  s.vy += ((s.aim ? clamp(dy * 6, 9) : -0.86) - s.vy) * response;
  s.isDiving = s.vy < -3.3;
  s.boostTimer = Math.max(0, s.boostTimer - dt);
  const cruise = 14 + Math.min(4, s.ringsPassed * 0.15);
  const target = s.boostTimer ? 24 : s.isDiving ? cruise + 4 : cruise;
  s.vz += (target - s.vz) * (1 - Math.exp(-4 * dt));
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  s.roll += (s.vx * 0.068 - s.roll) * (1 - Math.exp(-8 * dt));
  s.pitch = s.vy * 0.041;

  const lift = Math.min(1, Math.max(0, s.vy / 5));
  s.wingPhase += dt * (5 + 9 * lift);
  const stroke = s.isDiving ? 0.46 : Math.sin(s.wingPhase) * (0.14 + 0.75 * lift);
  const prev = s.leftAngle;
  s.leftAngle += (stroke - s.leftAngle) * response;
  s.rightAngle = s.leftAngle;
  s.leftVel = s.rightVel = (s.leftAngle - prev) / dt;
  if (lift > 0.35 && prev > 0 && s.leftAngle <= 0) events.onFlap('left', lift);
}

export function stepFlight(s, dt, events) {
  if (s.phase === 'crashed') {
    s.crashTimer += dt;
    s.roll += 5 * dt;
    s.pitch -= 3 * dt;
    s.vy -= 18 * dt;
    s.y = Math.max(1.6, s.y + s.vy * dt);
    s.z += s.vz * dt;
    s.vz *= Math.exp(-2 * dt);
    return;
  }
  if (s.phase !== 'flying' || dt <= 0) return;
  s.elapsed += dt;
  move(s, dt, events);
  s.maxDist = Math.max(s.maxDist, s.z);
  const course = s.course;
  if (extend(course, s.z)) events.onCourseExtended();
  if (s.z >= course.block.start + BLOCK_LENGTH) course.block = blockAt(s.z);
  if (s.y <= 1.6) return crash(s, '飞得太低，落地了！', events);
  if (inBuilding(course.block, s.x, s.y, s.z)) return crash(s, '转弯太急，贴上玻璃了！', events);

  const ring = course.rings.find(r => !r.passed);
  if (s.z < ring.z - 1.4) return;
  if (s.z > ring.z + 1.4) return crash(s, '错过了圆环！', events);
  if (Math.hypot(s.x - ring.x, s.y - ring.y) <= ring.r + 0.25) {
    ring.passed = true;
    if (!ring.replay) s.ringsPassed++;
    s.boostTimer = 0.46;
    events.onRing(ring);
  }
}
