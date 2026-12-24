import * as THREE from '../node_modules/three/build/three.module.min.js';
import { createBattle, SPEAR_LOFT, SPEAR_SPEED } from '../src/battle.js';
import { createCamp } from '../src/camp.js';
import { CHALLENGE_MODIFIERS, createChallengeStages, OUTPOSTS } from '../src/campaign.js';
import { createBareBody } from '../src/enemies.js';
import { TRAINING_IDS } from '../src/item-training.js';
import { createLootSystem } from '../src/loot.js';
import { DEFENSE_IDS } from '../src/roguelike.js';
import { SPEAR_GRAVITY } from '../src/spear.js';

/*
 * 自动试玩：由程序代替玩家操作真实的战斗核心和营地规则。数值体检、自动试玩和战斗预览共用。
 * 程序玩家和真人一样按住、蓄力、瞄准、松手，矛是否命中由核心判定。命中率是结果，不是输入。
 */

// aim 出手前最短瞄准秒数；pause 两次出手之间的反应秒数；error 瞄准误差（度，标准差）；head 瞄头的比例
export const SKILLS = {
  挂机: null,
  新手: { aim: .9, pause: .8, error: 4, head: .1 },
  普通: { aim: .5, pause: .35, error: 2, head: .3 },
  熟练: { aim: .3, pause: .15, error: 1, head: .65 },
};

// 竖屏站定时矛尖的位置
const SPEAR_TIP = new THREE.Vector3(.22, 2.54, 4.92);

export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const allLevels = level => Object.fromEntries(TRAINING_IDS.map(id => [id, level]));

/** 建一局。stage 是据点编号 1～10，tier 是挑战阶 1～3，二选一。 */
export function createGame({ stage = 1, tier = 0, profile = {}, random = Math.random, emit, createBody = createBareBody, scene = new THREE.Scene() }) {
  const loot = createLootSystem(scene);
  const run = createBattle({ createBody, loot, emit, random });
  run.profile = {
    weapon: 'spear', tool: 'hook', party: [], frontPlan: '', blueprints: [], itemTraining: {},
    cleared: tier ? OUTPOSTS.length : stage - 1, magnetTried: true, seen: [], ...profile,
  };
  run.daily = Boolean(tier);
  run.post = OUTPOSTS[tier ? 2 : stage - 1];
  run.waves = tier ? createChallengeStages(CHALLENGE_MODIFIERS[tier - 1]) : run.post.nights;
  const camp = createCamp(run, random);
  camp.reset();
  return { run, loot, camp };
}

/** 反解抛物线：返回能把矛送到目标的视线方向。 */
export function sightLine(from, target, velocity) {
  const p = new THREE.Vector3();
  let t = .3;
  for (let i = 0; i < 6; i++) {
    p.copy(target).addScaledVector(velocity, t);
    t = Math.min(1.8, Math.hypot(p.x - from.x, p.y - from.y - .5 * SPEAR_GRAVITY * t * t, p.z - from.z) / SPEAR_SPEED);
  }
  const d = new THREE.Vector3(p.x - from.x, p.y - from.y - .5 * SPEAR_GRAVITY * t * t, p.z - from.z).normalize();
  const reach = SPEAR_LOFT * d.y + Math.sqrt((SPEAR_LOFT * d.y) ** 2 + 1 - SPEAR_LOFT ** 2);
  d.multiplyScalar(reach);
  d.y -= SPEAR_LOFT;
  return d.normalize();
}

/** 程序玩家。每帧在 advanceHand 之前调用 step。tip() 可换成画面里真实的矛尖位置。 */
export function createPlayer({ run, loot }, skill, random, tip = () => SPEAR_TIP) {
  let rest = .6, held = 0, target = null, wantHead = false, full = false;
  const before = new WeakMap(), head = new THREE.Vector3(), body = new THREE.Vector3(), speed = new THREE.Vector3();
  const player = { ray: null, target: () => target };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(Math.PI * 2 * random());
  const arrival = w => w.state === 'pounce' ? 0 : w.state === 'run' ? (-1 - w.z) / Math.max(1, w.speed) : 3;

  function choose() {
    const seen = run.wolves.filter(w => w.hp > 0 && w.z > -30);
    if (!seen.length) return null;
    const near = seen.reduce((a, b) => arrival(a) < arrival(b) ? a : b);
    if (arrival(near) < 1.2) return near;
    return seen.find(w => w.state === 'howl') || seen.find(w => w.state === 'exposed') || near;
  }
  function gather() {
    const gems = loot.loose();
    const lesson = loot.tutorialCrystal();
    if (lesson) return lesson;
    if (!gems.length || loot.hookBusy() || run.wolves.some(w => arrival(w) < 2.2)) return null;
    return gems.reduce((a, b) => a.life < b.life ? a : b);
  }
  function sight() {
    target.body.root.updateWorldMatrix(true, true);
    target.body.getHitCenters(head, body);
    const past = before.get(target);
    speed.set(0, 0, 0);
    if (past && target.state !== 'blocked') speed.set(past.vx, 0, past.vz);
    return sightLine(tip(), wantHead ? head : body, speed);
  }

  player.step = dt => {
    for (const w of run.wolves) {
      const past = before.get(w);
      before.set(w, { x: w.x, z: w.z, vx: past ? (w.x - past.x) / dt : 0, vz: past ? (w.z - past.z) / dt : 0 });
    }
    if (!skill || run.phase !== 'playing' || run.reloadTimer > 0) return;
    if (!run.charging) {
      if ((rest -= dt) > 0) return;
      const gem = gather();
      if (gem) { run.pick(gem, () => null); rest = skill.pause; return; }
      target = run.quiver > 0 ? choose() : null;
      if (!target) return;
      wantHead = target.type !== 'armor' && random() < skill.head;
      full = arrival(target) > run.mods.chargeDuration + .3;
      run.charging = true;
      run.charge = held = 0;
      run.chargeReady = false;
      return;
    }
    held += dt;
    if (!run.wolves.includes(target)) {
      target = choose();
      held = Math.min(held, skill.aim - .15);
      if (!target) { run.aimIdle(); return; }
    }
    player.ray = sight();
    const rushed = arrival(target) < .35;
    if (!rushed && (held < skill.aim || (full && !run.chargeReady))) return;
    const ray = player.ray, slip = skill.error * Math.PI / 180;
    ray.applyAxisAngle(new THREE.Vector3(0, 1, 0), gauss() * slip);
    ray.y += gauss() * slip;
    run.charging = false;
    run.throwSpear(tip(), ray.normalize());
    run.aimIdle();
    rest = skill.pause;
  };
  return player;
}

const PREFERRED = { torch_thrower: 'tar', frost_hunter: 'brittle', drummer: 'fury', arbalest: 'shatter' };
/** 营地决策：先保命，再按 联动 > 进阶 > 部署 > 基础强化 购买，一张没买到时刷新一次。 */
export function shop({ run, camp }, prefer = PREFERRED) {
  const start = { bought: [], refreshed: 0, healed: 0 };
  while (run.fenceHp === 1 || (run.fenceHp === 2 && run.waveIndex >= 5)) {
    if (!camp.heal()) break;
    start.healed++;
  }
  const rank = card => ({ synergy: 120, evolution: 105, deploy: 75, basic: 60 }[card.kind] ?? (DEFENSE_IDS.includes(card.id) ? 70 : 20));
  for (let round = 0; round < 2; round++) {
    for (const offer of [...camp.offers].sort((a, b) => rank(b.card) - rank(a.card))) {
      const { choices, unit, id } = offer.card;
      const branch = choices ? (choices.find(c => c.id === prefer[unit]) || choices[0]).id : '';
      if (camp.buy(offer, branch)) start.bought.push(branch ? id + ':' + branch : id);
    }
    if (round || start.bought.length || run.embers < camp.refreshCost + 20 || !camp.refresh()) break;
    start.refreshed++;
  }
  return start;
}

/** 打一夜。until 秒后仍没结束视为卡关。每帧顺序与正式游戏一致。 */
export function playNight({ run }, player, { dt = 1 / 30, until = 300 } = {}) {
  for (let t = 0; run.phase === 'playing'; t += dt) {
    if (t > until) throw new Error(`卡关：第 ${run.waveIndex + 1} 夜 ${until} 秒没有结束，场上还有 ${run.wolves.length} 只狼`);
    player.step(dt);
    run.advanceHand(dt);
    run.advance(dt);
  }
}

/** 从第一夜打到结束。返回战绩和每夜的掉心、购买。onNight 在离开营地或终局时调用。 */
export function playRun({ skill = '普通', seed = 1, shopper = shop, dt, onNight, ...setup }) {
  const random = seededRandom(seed);
  Math.random = random;
  const game = createGame({ ...setup, random }), { run, camp } = game;
  const player = createPlayer(game, SKILLS[skill], random), nights = [];
  run.start();
  for (;;) {
    const hearts = run.fenceHp, had = run.embers, from = run.battleSec;
    playNight(game, player, { dt });
    const night = { lost: hearts - run.fenceHp, seconds: run.battleSec - from };
    nights.push(night);
    if (run.phase === 'shop') {
      camp.collect();
      camp.restock();
      night.income = run.embers - had;
      Object.assign(night, shopper(game));
    }
    onNight?.(game, night);
    if (run.phase !== 'shop') break;
    run.nextNight(SPEAR_TIP);
  }
  return {
    won: run.phase === 'victory', cleared: run.phase === 'victory' ? run.waves.length : run.waveIndex, hearts: Math.max(0, run.fenceHp), nights,
    hitRate: run.spearsThrown ? run.spearsHit / run.spearsThrown : 0, thrown: run.spearsThrown, kills: run.kills,
    damage: { ...run.damage }, embers: run.embersEarned, seconds: run.battleSec, evolutions: Object.keys(run.evolutions).length,
  };
}