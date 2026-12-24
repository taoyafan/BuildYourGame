import * as THREE from '../node_modules/three/build/three.module.min.js';
import { gaitSpeed, interceptAllyShot, isFastWolf, POUNCE_HIT_Z, pouncePose, pounceRate, wolfLaneX } from './ally-aim.js';
import {
  AIR_KILL_BONUS, BOSS_CRYSTAL_BONUS, BOSS_CRYSTAL_COUNT, BOSS_SUMMON_COUNT, ENEMY_STATS, HEADSHOT_BONUS, OUTPOSTS,
  rollChallengeCrystalValue, rollCrystalValue,
} from './campaign.js';
import { trainingDamageMul, trainingLevel, trainingTempoMul } from './item-training.js';
import { BARRICADE_CONFIG, BUILD, CAMP_CARDS, DEFENSE_IDS, FLAME_GATE_CONFIG, SNARE_CONFIG } from './roguelike.js';
import { OUTPOST_SLOTS } from './scene.js';
import { getEffectiveSpread, SPEAR_GRAVITY } from './spear.js';

/*
 * 战斗规则的唯一来源。正式游戏、网页预览、数值验算和自动试玩都运行这一份。
 *
 * 这里只计算结果，不碰渲染器、界面和声音：发生了什么通过 emit(事件名, …) 告诉外部，由外部决定怎么表现。
 * 命中判定用狼的真实骨架姿态，所以 createBody 必须返回 wolf.js 的狼（无需显卡，Node 里也能运行）。
 *
 * 每帧依次调用 advanceHand（蓄力、装填）和 advance（狼、同伴、弹道、出怪）。两步之间留给外部更新相机和持矛的手。
 */

export const MAX_FENCE_HP = 3;
export const SPAWN_Z = -25.8;
export const SPEAR_SPEED = 28.0;
export const SPEAR_LOFT = 0.26;
export const SPEAR_SPREAD = 0.015;
export const HEAD_RADIUS = 0.58;
export const BODY_RADIUS = 0.86;
const BASE_CHARGE_DURATION = 0.90;
const BASE_THROW_COOLDOWN = 0.6;
const SWIFT_THROW_COOLDOWN = 0.35;
const BASE_QUIVER_MAX = 3;
const QUIVER_REGEN_TIME = 1.2;
const POUNCE_TRIGGER_Z = -4.6;
const CROW_LEG = .16;

const lerp = THREE.MathUtils.lerp;
const at = (x, y, z) => new THREE.Vector3(x, y, z);
const closest = new THREE.Vector3(), alongPath = new THREE.Vector3(), fromStart = new THREE.Vector3();
// 线段到点的距离，防止高速弹道穿过目标
function segmentDistanceSq(p, a, b) {
  alongPath.subVectors(b, a);
  fromStart.subVectors(p, a);
  const lengthSq = alongPath.lengthSq();
  if (lengthSq < 1e-6) return fromStart.lengthSq();
  const t = Math.max(0, Math.min(1, fromStart.dot(alongPath) / lengthSq));
  return closest.copy(a).addScaledVector(alongPath, t).distanceToSquared(p);
}

const worldUp = at(0, 1, 0), worldSide = at(1, 0, 0);
/** 视线方向换算成出手速度。spread 大于 0 时在圆锥内均匀散布，与瞄准光锥一致。 */
export function launchVelocity(ray, spread = 0, random = Math.random) {
  const dir = ray.clone().normalize();
  dir.y += SPEAR_LOFT;
  dir.normalize();
  if (spread > 0) {
    const side = at(0, 0, 0).crossVectors(dir, Math.abs(dir.y) > 0.95 ? worldSide : worldUp).normalize();
    const up = at(0, 0, 0).crossVectors(side, dir).normalize();
    const theta = random() * Math.PI * 2, radial = Math.sqrt(random()) * Math.tan(spread);
    dir.addScaledVector(side, Math.cos(theta) * radial).addScaledVector(up, Math.sin(theta) * radial).normalize();
  }
  return dir.multiplyScalar(SPEAR_SPEED);
}

const freshMods = () => ({
  chargeDuration: BASE_CHARGE_DURATION, chargedPierce: 2, tripleVolley: false,
  throwCooldown: BASE_THROW_COOLDOWN, quiverMax: BASE_QUIVER_MAX,
  hasFlameGate: false, hasBarricade: false, hasFrostPool: false,
});
// 每夜清零的计数与冷却
const freshNightly = () => ({
  sniper: 0, sniperLock: 0, icefire: 0, assist: 0, assistIndex: 0, freeze: 0, ravenBuff: 0, ravenPickups: 0,
  mineDrops: 0, mineKills: 0, burnZones: [], spearShots: 0, torchShots: 0, frostShots: 0, arbShots: 0, barPushCd: 0, iceSlipCd: 0,
});

export function createBattle({ createBody, loot, emit = () => {}, random = Math.random }) {
  const run = {
    // 这一局的设定
    profile: null, post: OUTPOSTS[0], waves: OUTPOSTS[0].nights, daily: false,
    // 'title' | 'map' | 'playing' | 'shop' | 'reading' | 'victory' | 'gameover'
    phase: 'title', clock: 0,
    waveIndex: 0, waveTimer: 0, waveSpawnCursor: 0, waveClearDelay: 0, lootSettledDelay: 0, autoCollectTriggered: false,
    fenceHp: MAX_FENCE_HP, bossHealth: null, battleSec: 0,
    kills: 0, headshots: 0, airKills: 0, spearsThrown: 0, spearsHit: 0, killCombo: 0, killComboTimer: 0, damage: {},
    embers: 0, embersEarned: 0, nightPickedCrystals: 0, nightInterestPrincipal: 0,
    // 场上实体
    wolves: [], spears: [], bolts: [], allies: new Map(), snares: null, bites: 0,
    // 构筑
    plan: '', upgrades: {}, evolutions: {}, mods: freshMods(), nightly: freshNightly(),
    // 手里的矛
    charging: false, charge: 0, chargeReady: false, reloadTimer: 0, quiver: BASE_QUIVER_MAX, quiverRegen: 0,
    // 晶石拾取。hand 是钩爪收回的位置；pressed 是正按着的晶石，queued 是等装填好再钩的晶石
    hand: at(.28, 2.58, 5.5), pressed: null, queued: null, magnetPrompt: 0, magnetLesson: false,
    // 同伴计时
    torchCooldown: 1.6, frostCooldown: 1.4, bowTime: 0, drumTime: 0, drumBuff: 0, crowTime: 0, peckTime: 0, feathers: 0, crowFlight: null,
    // 第一据点教学：1 = 投矛教学，2 = 已毕业，0 = 非教学
    tutorialStage: 0, tutorialTipTimer: 0, tutorialTipShown: false, tutorialKillPos: null,
    hookTutorialLeft: 0, hookTutorialTimer: 0, hookTutorialDone: false, hookTutorialCleared: false, lesson: null,
  };
  const head = at(0, 0, 0), body = at(0, 0, 0);

  const playing = () => run.phase === 'playing';
  const has = id => run.upgrades[id] > 0;
  const evolved = (unit, branch) => run.evolutions[unit] === branch;
  const training = unit => run.upgrades[unit + '_training'] || 0;
  const level = unit => trainingLevel(run.profile, unit === 'spear' ? run.profile?.weapon : unit);
  const mastery = unit => level(unit) >= 5;
  const terminal = unit => level(unit) >= 20;
  const practicing = w => Boolean(run.lesson?.targets.includes(w));

  // ---------- 伤害 ----------

  // 攻击端声明类型，受击端按体质结算
  function computeDamage(w, { rawDmg, isAoe = false, pierceArmor = false, isHeadshot = false, isArbalest = false }) {
    const plain = { hitArmorFront: false, hitWeakFlank: false, usedHeadshot: false };
    if (isArbalest && (w.type === 'armor' || w.type === 'boss'))
      return { ...plain, dmg: 2 + BUILD.arbalest.armorPerLevel * training('arbalest') + (level('arbalest') >= 10 ? .28 : 0) };
    if (w.type === 'armor') {
      if (w.armorCracked > 0) return { ...plain, dmg: rawDmg + (pierceArmor && !isAoe ? 1 : 0) };
      if (w.state !== 'exposed') {
        if (pierceArmor) return { ...plain, dmg: rawDmg + (isAoe ? 0 : 1) };
        return { ...plain, dmg: rawDmg * 0.5, hitArmorFront: true };
      }
      if (isAoe) return { ...plain, dmg: rawDmg };
      return { ...plain, dmg: (rawDmg + (pierceArmor ? 1 : 0)) * 1.5, hitWeakFlank: true };
    }
    const usedHeadshot = !isAoe && Boolean(isHeadshot);
    if (w.type === 'boss')
      return { ...plain, dmg: rawDmg + (pierceArmor && !isAoe ? 1 : 0) + (usedHeadshot ? 2 : 0), usedHeadshot };
    return { ...plain, dmg: rawDmg + (usedHeadshot ? 1 : 0), usedHeadshot };
  }

  const iceContains = (x, z) => run.mods.hasFrostPool && Math.abs(x) < 3.5 && Math.abs(z + 12) < 3.1;
  const inIce = w => iceContains(w.x, w.z);
  function iceMoveMultiplier() {
    const lv = level('frost_pool');
    return Math.max(.22, .48 - .008 * lv - (lv >= 5 ? .04 : 0) - (lv >= 10 ? .035 : 0));
  }
  const isSlowed = w => w.slowTimer > 0 || w.frozen > 0 || inIce(w);
  const defenseControls = w => w.state === 'blocked' || inIce(w) || w.gateHeat > 0;

  function subtractHp(w, raw, source, hit) {
    if (raw <= 0 || w.hp <= 0) return 0;
    const lv = level(source);
    const specialization = mastery(source) && ['torch_thrower', 'frost_hunter', 'arbalest', 'flame_gate'].includes(source) ? .08 : 0;
    const gateTempo = source === 'flame_gate' && lv >= 10 ? .08 : 0;
    const extraRegular = (['flame_gate', 'spike_barricade', 'frost_pool'].includes(source) ? 0.01 : source === 'crow_scout' ? 0.005 : 0) * lv;
    const lv20 = lv >= 20 ? (
      source === 'torch_thrower' || source === 'flame_gate' ? .15
      : source === 'arbalest' && (w.type === 'armor' || w.type === 'boss') ? .20
      : source === 'spike_barricade' || source === 'frost_pool' ? .25
      : 0
    ) : 0;
    const warmth = run.nightly.ravenBuff > 0 ? BUILD.crow_scout.resonance : 0;
    const rally = run.drumBuff > 0 ? (evolved('drummer', 'fury') ? BUILD.drummer.damage : 0) + level('drummer') * 0.006 : 0;
    const wealth = has('crystal_war') && has('collector') && has('crow_scout') && has('drummer')
      ? Math.min(BUILD.crystal_war.cap, Math.floor(run.embers / BUILD.crystal_war.step) * BUILD.crystal_war.bonus) : 0;
    const brittle = evolved('frost_hunter', 'brittle') && isSlowed(w) ? BUILD.frost_hunter.brittle : 0;
    const formation = has('defense_resonance') && DEFENSE_IDS.filter(has).length >= 3 && defenseControls(w) ? BUILD.defense_resonance.damage : 0;
    const snareVuln = source !== 'snare_traps' && w.snarePrimed && w.state === 'blocked' && w.blockSource === 'snare' ? BUILD.snare_traps.firstHitBonus : 0;
    const dealt = Math.min(w.hp, raw * (trainingDamageMul(lv) + extraRegular + specialization + gateTempo + lv20)
      * (1 + warmth + rally + wealth) * (1 + brittle + formation + snareVuln));
    if (!Number.isFinite(dealt)) return 0;
    const remaining = w.hp - dealt;
    w.hp = remaining < 1e-8 ? 0 : remaining;
    if (!practicing(w)) run.damage[source] = (run.damage[source] || 0) + dealt;
    // 零血时先退出战斗并结算，表现中断也不能让敌人继续行动
    if (w.hp === 0) defeat(w, hit);
    else if (dealt > 0 && source !== 'spear') jolt(w, w.x);
    emit('damaged', w, { source, dealt, brittle, formation, wealth });
    return dealt;
  }

  // 受击姿态会带动头颈，进而影响下一次命中，因此属于规则
  function jolt(w, dir, armor = false) {
    const stance = { straight: .29, strafe: .24, elite: .35, breaker: .40, howler: .36, armor: .36, alpha: .40, boss: .47 };
    w.jolt = w.joltLength = stance[w.type] || .34;
    w.joltDir = Math.sign(dir) || Math.sign(w.x) || 1;
    w.joltArmor = armor;
    w.body.hitPose(1, w.joltDir, armor, w.type);
  }

  // 打断嚎叫、啃咬或扑击，返回被打断的动作
  function interrupt(w) {
    const action = w.state === 'howl' ? 'howl' : w.type === 'breaker' && w.state === 'blocked' && w.blockSource === 'barricade' ? 'bite'
      : w.state === 'pounce' ? 'pounce' : '';
    if (!action) return '';
    emit('interrupted', w, action);
    w.state = 'run';
    w.blockTimer = 0;
    w.body.root.rotation.x = 0;
    w.recoil = .32;
    w.pounceAnnounced = false;
    return action;
  }

  function push(w, force, duration) {
    if (w.type === 'boss' || w.hp <= 0 || !['run', 'pounce', 'howl', 'exposed', 'blocked'].includes(w.state)) return false;
    interrupt(w);
    w.stagger = Math.max(w.stagger || 0, w.isElite ? duration * .7 : duration);
    w.impulse = Math.max(w.impulse || 0, (w.isElite ? force * .72 : force) + Math.max(0, w.z - w.pounceZ));
    return true;
  }

  // 震退蓝图：一次出手对每只狼只生效一次
  function repel(center, shot) {
    if (!run.upgrades.knockback || !shot) return '';
    let interrupted = '', wave = false;
    for (const w of run.wolves) {
      if (w.type === 'boss' || shot.pushed.has(w) || Math.hypot(center.x - w.x, center.z - w.z) > 5) continue;
      if (!['howl', 'pounce', 'blocked', 'run', 'exposed'].includes(w.state)) continue;
      wave = true;
      shot.pushed.add(w);
      interrupted = interrupt(w) || interrupted;
      w.stagger = w.isElite ? .3 : .6;
      w.impulse = w.isElite ? 2.4 : 3.8;
      // 已经起跳的狼不能在恢复时瞬移回起跳点
      if (w.z > w.pounceZ) w.impulse += w.z - w.pounceZ;
    }
    if (wave) emit('wave', 'repel', center, 5);
    return interrupted;
  }

  // 范围、持续和同伴的附带伤害。cause 说明来由，供外部选择颜色
  function secondaryHit(w, dmg, source, cause, armorPierce = false) {
    if (!run.wolves.includes(w)) return false;
    const { dmg: resisted } = computeDamage(w, { rawDmg: dmg, isAoe: true, pierceArmor: armorPierce });
    subtractHp(w, resisted, source, { isGold: source === 'spear' });
    w.flash = Math.max(w.flash, .55);
    if (w.hp > 0) { hurt(w); return false; }
    countCombo(source !== 'spear');
    emit('secondaryKill', at(w.x, .65, w.z), cause);
    emit('hud');
    return true;
  }
  function burst(center, radius, damage, source, cause, armorPierce = false, maxTargets = 6) {
    emit('wave', cause, center, radius);
    const targets = run.wolves
      .filter(w => Math.hypot(w.x - center.x, w.z - center.z) <= radius)
      .sort((a, b) => b.z - a.z)
      .slice(0, maxTargets);
    for (const w of targets) secondaryHit(w, damage, source, cause, armorPierce);
  }

  function countCombo(ally = false) {
    if (ally && run.killComboTimer <= 0) return 0;
    run.killCombo = run.killComboTimer > 0 ? run.killCombo + 1 : 1;
    run.killComboTimer = 2.5;
    return run.killCombo;
  }

  // ---------- 狼 ----------

  function spawnWolf(cfg) {
    const stats = ENEMY_STATS[cfg.type] || ENEMY_STATS.straight;
    const shape = createBody(cfg.type, cfg);
    shape.root.scale.setScalar(stats.hitScale);
    const startZ = typeof cfg.startZ === 'number' ? cfg.startZ : SPAWN_Z;
    shape.root.position.set(cfg.x, 0, startZ);
    const laneX = cfg.fixedX ?? Math.max(-2.4, Math.min(2.4, (cfg.x || 0) * 0.7));
    const health = cfg.type === 'boss' ? (cfg.hp ?? stats.hp) : stats.hp;
    const crosses = cfg.type === 'armor' ? (typeof cfg.crosses === 'number' ? cfg.crosses : 1) : 0;
    const w = {
      body: shape,
      type: cfg.type,
      isElite: cfg.type !== 'straight' && cfg.type !== 'strafe',
      isReinforcement: Boolean(cfg.isReinforcement),
      hp: health, maxHp: health, hitScale: stats.hitScale,
      feintsLeft: cfg.type === 'alpha' ? 1 : 0, feintTimer: 0,
      specialUsed: false, actionTime: 0, bypass: 0,
      crossPlan: crosses >= 2 ? [-21, -11] : crosses === 1 ? [-15] : [],
      crossStartX: laneX, crossTargetX: laneX, crossDuration: 2.1, crossProgress: 0,
      summoned: false, snared: false, blockSource: '',
      baseX: laneX, x: laneX, z: startZ, speed: cfg.speed,
      strafePhase: random() * Math.PI * 2,
      strafeAmp: cfg.type === 'strafe' ? 1.4 + random() * 0.5 : 0,
      state: cfg.hoverLeap ? 'hover' : 'run', // 'run' | 'blocked' | 'feint' | 'pounce' | 'hover' | 'howl' | 'exposed' | 'recover'
      hoverProgress: 0, blockTimer: 0, passedBarricade: false,
      pounceProgress: 0, pounceStartX: laneX, pounceTargetX: laneX, pounceAnnounced: false,
      // 教学狼把起跳点后移，给新手更长的瞄准时间
      pounceZ: typeof cfg.pounceZ === 'number' ? cfg.pounceZ : POUNCE_TRIGGER_Z,
      slowTimer: 0, flash: 0,
    };
    run.wolves.push(w);
    emit('wolfSpawned', w, cfg);
    if (cfg.type === 'boss') { syncBossHealth(); emit('hud'); }
    return w;
  }

  function syncBossHealth() {
    const bosses = run.wolves.filter(w => w.type === 'boss' && w.hp > 0);
    const max = bosses.reduce((s, w) => s + w.maxHp, 0);
    run.bossHealth = max > 0 ? Math.max(0, bosses.reduce((s, w) => s + w.hp, 0) / max) : null;
  }

  function hurt(w) {
    if (w.type !== 'boss') return;
    syncBossHealth();
    emit('hud');
    if (w.summoned || w.hp > w.maxHp / 2) return;
    w.summoned = true;
    emit('bossSummons', w);
    for (let k = 0; k < BOSS_SUMMON_COUNT; k++)
      spawnWolf({ x: k % 2 === 0 ? -3.0 + k * 0.4 : 3.0 - k * 0.4, type: 'straight', speed: 8.6 + k * 0.3, isReinforcement: true });
  }

  function defeat(w, { knockDir, blastCenter, isGold = false, spear, headshot = false, air = false, armor = false } = {}) {
    const index = run.wolves.indexOf(w);
    if (index < 0) return;
    run.wolves.splice(index, 1);
    const practice = practicing(w);
    const last = playing() && !practice && run.wolves.length === 0 && run.waves[run.waveIndex] &&
      run.waveSpawnCursor >= run.waves[run.waveIndex].spawns.length;
    const finale = Boolean(last && run.waveIndex + 1 >= run.waves.length);
    if (!practice) {
      run.kills++;
      reward(w, headshot, air);
    }
    emit('wolfDown', w, {
      dx: blastCenter ? w.x - blastCenter.x : knockDir?.x ?? 0,
      dz: blastCenter ? w.z - blastCenter.z - .6 : knockDir?.z ?? -1,
      isGold, spear, armor, last: Boolean(last), finale,
    });
  }

  // 直接击杀不给晶石，晶石都掉在地上等玩家拾取
  function reward(w, headshot = false, air = false) {
    emit('feat', 'first_kill');
    if (w.isReinforcement) return;
    const { nightly } = run;
    if (run.upgrades.collector && evolved('collector', 'mine') && nightly.mineDrops < BUILD.collector.lootCap) {
      nightly.mineKills++;
      if (w.isElite || nightly.mineKills % 5 === 0) {
        const amount = Math.min(BUILD.collector.loot, BUILD.collector.lootCap - nightly.mineDrops);
        nightly.mineDrops += amount;
        loot.spawnCrystal(w.x + .23, w.z, amount, { beam: true });
      }
    }
    if (run.tutorialStage === 1) {
      // 教学期不掉随机晶石：毕业晶石就掉在首只狼倒下的地方
      run.tutorialKillPos = { x: w.x, z: w.z };
    } else if (w.type === 'boss') {
      for (let i = 0; i < BOSS_CRYSTAL_COUNT; i++) {
        const offset = i - (BOSS_CRYSTAL_COUNT - 1) / 2;
        loot.spawnCrystal(w.x + offset * 0.9, w.z - Math.abs(offset) * 0.5, rollCrystalValue(BOSS_CRYSTAL_BONUS, random), { beam: true, scale: 1.25 });
      }
    } else {
      const stats = ENEMY_STATS[w.type] || ENEMY_STATS.straight;
      const drop = run.waves[run.waveIndex]?.crystalDrop || null;
      const precision = headshot || air;
      const chance = Math.min(1, drop
        ? stats.crystalChance * drop.chanceScale * (precision ? 1.2 : 1)
        : stats.crystalChance + (precision ? 0.2 : 0));
      if (random() < chance) {
        const bonus = (headshot ? HEADSHOT_BONUS : 0) + (air ? AIR_KILL_BONUS : 0);
        loot.spawnCrystal(w.x, w.z, drop ? rollChallengeCrystalValue(drop.meanValue, random) : rollCrystalValue(bonus, random), { beam: true });
      }
    }
    if (w.type === 'boss') {
      emit('feat', 'boss_kill');
      syncBossHealth();
      emit('hud');
    }
  }

  function strikeFence(index) {
    const w = run.wolves[index];
    if (w.type === 'boss') {
      // 狼王落地后可持续被攻击，短退蓄势再扑
      w.state = 'recover';
      w.actionTime = 3;
      w.pounceZ = -3.8;
      w.pounceProgress = 0;
      w.pounceAnnounced = false;
      w.body.root.rotation.y = 0;
    } else run.wolves.splice(index, 1);
    run.fenceHp = Math.max(0, run.fenceHp - 1);
    emit('fenceHit', w);
    emit('hud');
    if (run.fenceHp > 0) return;
    emit('lost');
    if (playing()) run.phase = 'gameover';
  }

  function moveWolves(dt) {
    const { nightly, clock } = run;
    for (let i = run.wolves.length - 1; i >= 0; i--) {
      const w = run.wolves[i], { root } = w.body;
      if (w.jolt > 0) {
        w.jolt = Math.max(0, w.jolt - dt);
        const time = 1 - w.jolt / (w.joltLength || .34);
        w.body.hitPose(time < .18 ? time / .18 : Math.pow((1 - time) / .82, 1.65), w.joltDir || 1, w.joltArmor, w.type);
      }
      if (w.lean > 0) {
        w.lean = Math.max(0, w.lean - dt);
        root.rotation.z = .36 * Math.sin(w.lean * Math.PI / .34) * Math.sign(w.crossTargetX || 1);
      }
      if (w.recoil > 0) {
        w.recoil = Math.max(0, w.recoil - dt);
        root.rotation.x = -.48 * Math.sin(w.recoil * Math.PI / .32);
      }
      if (w.stagger > 0) {
        const shove = w.impulse * Math.min(1, dt / w.stagger);
        w.z -= shove; w.impulse -= shove;
        w.stagger = Math.max(0, w.stagger - dt);
        root.position.set(w.x, Math.max(0, root.position.y - dt * 5), w.z);
        w.body.update(dt, 'idle');
        continue;
      }
      const onIce = inIce(w);
      w.armorCracked = Math.max(0, (w.armorCracked || 0) - dt);
      w.gateHeat = Math.max(0, (w.gateHeat || 0) - dt);
      w.burnDelay = Math.max(0, (w.burnDelay || 0) - dt);
      if (onIce && evolved('frost_pool', 'slip') && !w.iceSlipped && w.type !== 'boss') {
        w.iceSlipped = true;
        w.frozen = Math.max(w.frozen || 0, BUILD.frost_pool.slipTime);
        emit('slipped', w, false);
      }
      if (onIce && !w.isElite && terminal('frost_pool') && nightly.iceSlipCd <= 0) {
        nightly.iceSlipCd = 6;
        w.frozen = Math.max(w.frozen || 0, .85);
        emit('slipped', w, true);
      }
      if (onIce && evolved('frost_pool', 'poison')) {
        w.poisonTick = (w.poisonTick || 0) - dt;
        if (w.poisonTick <= 0) {
          w.poisonTick = BUILD.frost_pool.poisonInterval;
          if (secondaryHit(w, BUILD.frost_pool.poison, 'frost_pool', 'poison')) continue;
        }
      }
      if (w.frozen > 0) {
        w.frozen -= dt;
        w.body.update(dt, 'idle');
        continue;
      }
      const slowMul = onIce ? iceMoveMultiplier() : w.slowTimer > 0 ? .48 : 1;
      if (w.slowTimer > 0) w.slowTimer = Math.max(0, w.slowTimer - dt);

      if (w.state === 'hover') {
        w.hoverProgress = Math.min(0.62, w.hoverProgress + dt * 0.95);
        root.position.set(w.x, 0, w.z);
        w.body.update(dt, 'pounce', { progress: w.hoverProgress + (w.hoverProgress >= 0.62 ? Math.sin(clock * 2.4) * 0.02 : 0) });
      } else if (w.state === 'recover') {
        w.actionTime = Math.max(0, w.actionTime - dt);
        const t = Math.min(1, (3 - w.actionTime) / 1.15);
        w.z = lerp(POUNCE_HIT_Z, w.pounceZ, t);
        root.position.set(w.x, Math.sin(t * Math.PI) * .6, w.z);
        w.body.update(dt, 'idle');
        if (w.actionTime === 0) w.state = 'run';
      } else if (w.state === 'howl') {
        w.actionTime -= dt;
        root.rotation.x = -0.27;
        root.rotation.y = 0;
        w.body.update(dt, 'idle');
        if (w.actionTime <= 0) {
          for (const x of [-2.8, 2.8]) spawnWolf({ type: 'straight', x, speed: 7, isReinforcement: true, summonedByHowler: true });
          emit('howlAnswered', w);
          w.state = 'run';
          root.rotation.set(0, 0, 0);
        }
      } else if (w.state === 'exposed') {
        // 披甲兽斜向横穿场地，露出侧腹；被减速时窗口更长
        const prevX = w.x, prevZ = w.z;
        w.crossProgress += (dt * slowMul) / w.crossDuration;
        const p = Math.min(1, w.crossProgress);
        w.x = lerp(w.crossStartX, w.crossTargetX, p);
        w.z += dt * w.speed * 0.24 * slowMul;
        root.position.set(w.x, 0, w.z);
        root.rotation.x = 0;
        root.rotation.y = Math.atan2(w.x - prevX, Math.max(0.001, w.z - prevZ));
        w.body.update(dt, 'run', { speed: gaitSpeed(w.speed * slowMul) });
        if (p >= 1 || w.z >= w.pounceZ) {
          w.baseX = w.x;
          w.state = 'run';
          root.rotation.set(0, 0, 0);
        }
      } else if (w.state === 'run') charge(w, dt, slowMul);
      else if (w.state === 'blocked') holdBack(w, dt, i);
      else if (w.state === 'feint') {
        w.feintTimer += dt * slowMul;
        if (w.feintTimer < 0.5) w.body.update(dt, 'pounce', { progress: Math.min(0.28, w.feintTimer * 0.6) });
        else {
          const k = Math.min(1, (w.feintTimer - 0.5) / 0.55);
          w.z = POUNCE_TRIGGER_Z - k * 4.4;
          root.position.set(w.x, Math.sin(k * Math.PI) * 0.9, w.z);
          w.body.update(dt, 'idle');
          if (k >= 1) w.state = 'run';
        }
      } else if (w.state === 'pounce') {
        w.pounceProgress += dt * pounceRate(w.pounceProgress) * slowMul;
        const t = Math.min(1, w.pounceProgress);
        w.z = lerp(w.pounceZ, POUNCE_HIT_Z, t);
        w.x = lerp(w.pounceStartX, w.pounceTargetX, t);
        root.position.set(w.x, t > 0.52 ? THREE.MathUtils.smoothstep(t, 0.52, 1) * 1.4 : 0, w.z);
        root.rotation.y = Math.atan2(w.pounceTargetX - w.pounceStartX, POUNCE_HIT_Z - w.pounceZ);
        // 先照常奔跑，临起跳才压低身体，避免趴着往前滑
        const pose = pouncePose(t);
        if (pose === null) w.body.update(dt, 'run', { speed: gaitSpeed(w.speed * slowMul) });
        else w.body.update(dt, 'pounce', { progress: pose });
        if (t >= 1 && playing()) {
          strikeFence(i);
          if (!playing()) break;
        }
      }
    }
  }

  // 冲锋：沿各自路线跑，途中可能嚎叫、横穿、被拦、被夹或起跳
  function charge(w, dt, slowMul) {
    const { root } = w.body, { nightly } = run;
    const moveSpeed = w.speed * slowMul;
    w.z += dt * moveSpeed;
    const bypassing = w.bypass > 0;
    if (bypassing) w.bypass -= dt;
    const dx = wolfLaneX(w, w.z, run.clock, bypassing) - w.x;
    w.x += dx * Math.min(1, dt * 4.2);
    root.position.set(w.x, 0, w.z);
    root.rotation.y = Math.atan2(dx, moveSpeed * 0.45) * 0.45;
    w.body.update(dt, 'run', { speed: gaitSpeed(moveSpeed) });

    if (w.type === 'howler' && !w.specialUsed && w.z >= -18.5) {
      w.specialUsed = true; w.state = 'howl'; w.actionTime = 3.5;
      emit('howling', w);
    } else if (w.type === 'armor' && w.crossPlan && w.crossPlan.length > 0 && w.z >= w.crossPlan[0]) {
      w.crossPlan.shift();
      w.state = 'exposed';
      w.crossStartX = w.x;
      w.crossTargetX = w.x <= 0 ? 2.2 : -2.2;
      w.crossDuration = 2.1;
      w.crossProgress = 0;
    } else if (run.mods.hasBarricade && !w.passedBarricade && Math.abs(w.x) < 1.95 && w.z >= BARRICADE_CONFIG.z - 0.85 && w.z < BARRICADE_CONFIG.z + 0.5) {
      const lv = level('spike_barricade');
      w.state = 'blocked';
      w.blockSource = 'barricade';
      w.blockTimer = w.type === 'breaker' ? 0.95 : BARRICADE_CONFIG.holdDuration + lv * 0.08 + (lv >= 5 ? .35 : 0) + (lv >= 10 ? .18 : 0);
      w.z = BARRICADE_CONFIG.z - 0.85;
      emit('barricadeRattled');
      if (!w.isElite && w.type !== 'breaker' && terminal('spike_barricade') && nightly.barPushCd <= 0) {
        nightly.barPushCd = 6;
        w.state = 'run'; w.blockSource = null; w.blockTimer = 0;
        w.z -= .12;
        push(w, 1.65, .42);
      }
    } else if (run.snares && !w.snared && Math.abs(w.z - SNARE_CONFIG.z) < 0.6 && springSnare(w.x)) {
      const lv = level('snare_traps'), double = lv >= 20 ? 2 : 1;
      w.snared = true;
      w.state = 'blocked';
      w.blockSource = 'snare';
      w.blockTimer = (SNARE_CONFIG.holdDuration + lv * 0.08 + (lv >= 10 ? .42 : 0)) * double;
      w.snarePrimed = evolved('snare_traps', 'volatile');
      const breakArmor = evolved('snare_traps', 'break');
      if (breakArmor || (w.type === 'armor' && lv >= 20)) w.armorCracked = BUILD.snare_traps.armorRelease * double;
      const damage = (SNARE_CONFIG.baseDamage || 0) + (breakArmor ? BUILD.snare_traps.breakDamage : 0) + (lv >= 5 ? .45 : 0);
      if (damage && secondaryHit(w, damage, 'snare_traps', 'snare', breakArmor)) return;
      emit('snared', w);
    } else if (w.z >= w.pounceZ && w.feintsLeft > 0) {
      // 头狼佯扑：伏低蓄势后跳回远处
      w.feintsLeft--;
      w.state = 'feint';
      w.feintTimer = 0;
    } else if (w.z >= w.pounceZ) {
      w.state = 'pounce';
      w.pounceProgress = 0;
      w.pounceStartX = w.x;
      w.pounceTargetX = 0;
      if (!w.pounceAnnounced) { w.pounceAnnounced = true; emit('leaping', w); }
    }
  }

  function springSnare(x) {
    const index = run.snares.findIndex(trap => trap.ready && Math.abs(trap.x - x) <= SNARE_CONFIG.radius);
    if (index < 0) return false;
    run.snares[index].ready = false;
    run.snares[index].cooldown = SNARE_CONFIG.rearm;
    emit('snareSprung', index);
    return true;
  }

  // 被拒马或捕兽夹困住。啃障狼会咬坏拒马，第三口断裂
  function holdBack(w, dt, order) {
    const { root } = w.body;
    w.blockTimer -= dt;
    root.position.set(w.x + Math.sin(run.clock * 18 + order) * 0.05, 0, w.z);
    w.body.update(dt, 'idle');
    if (w.blockSource === 'barricade' && w.type === 'breaker') {
      root.rotation.x = 0.3 * (1 - Math.max(0, w.blockTimer) / 0.95);
      if (w.blockTimer > 0 || !run.mods.hasBarricade) return;
      const bites = ++run.bites, fractures = evolved('spike_barricade', 'fracture');
      emit('barricadeBitten', w, bites);
      w.blockTimer = 0.95;
      if (evolved('spike_barricade', 'thorns')) secondaryHit(w, BUILD.spike_barricade.biteThorn, 'spike_barricade', 'thorn');
      if (bites < 3 && fractures) {
        w.state = 'run'; w.blockSource = null; w.blockTimer = 0; root.rotation.x = 0;
        push(w, BUILD.spike_barricade.bitePush, BUILD.spike_barricade.biteStun);
      }
      if (bites < 3) return;
      // 折断后需在营地重买；已选进阶保留，重买后自动生效
      run.mods.hasBarricade = false;
      run.upgrades.spike_barricade = 0;
      if (fractures) {
        for (const other of run.wolves) push(other, BUILD.spike_barricade.fracturePush, BUILD.spike_barricade.fractureStun);
        emit('barricadeFractured');
      }
      for (const other of run.wolves) if (other.state === 'blocked' && other.blockSource === 'barricade') {
        other.state = 'run'; other.passedBarricade = true; other.body.root.rotation.x = 0;
      }
    } else if (w.blockTimer <= 0) {
      if (w.blockSource === 'barricade') {
        if (evolved('spike_barricade', 'thorns') && secondaryHit(w, BUILD.spike_barricade.thorn, 'spike_barricade', 'thorn')) return;
        w.bypass = 0.8;
      }
      w.snarePrimed = false;
      if (w.blockSource !== 'snare') w.passedBarricade = true;
      w.state = 'run';
      if (w.blockSource !== 'snare') emit('barricadeRattled');
    }
  }

  // ---------- 同伴 ----------

  function allyTempo(unit) {
    const lv = level(unit), drumLv = level('drummer');
    return (1 + (run.upgrades.war_rally || 0) * .1 + (trainingTempoMul(lv) - 1) + (lv >= 10 ? 0.08 : 0)) *
      (run.drumBuff > 0 ? 1.48 + training('drummer') * BUILD.drummer.auraPerLevel + drumLv * 0.012 + (drumLv >= 20 ? 0.12 : 0) : 1);
  }
  const frontWolf = () => run.wolves.reduce((front, w) => !front || w.z > front.z ? w : front, null);
  const heavyWolf = () => run.wolves.find(w => w.type === 'armor' || w.type === 'boss');

  function frostTarget(preferred = null) {
    let best = null, bestRank = -Infinity;
    for (const w of run.wolves) {
      if (w.hp <= 0 || w.z <= -42 || w.z >= 2.6 || w.state === 'recover') continue;
      const clear = !isSlowed(w), swift = clear && isFastWolf(w);
      // 优先拦进入射程的快狼，但不放过已经逼近防线的狼
      const rank = w.z + (clear ? 3 : 0) + (swift ? 5 : 0) + (w === preferred ? 1.6 : 0);
      if (rank > bestRank) { best = w; bestRank = rank; }
    }
    return best;
  }

  function shoot(ally, kind, target, speed, gravity, lob, extra) {
    // 站右侧哨台时，火把掷手和霜晶猎手改用左手
    const origin = ally.at.clone().add(at(kind !== 'arbalest' && ally.at.x > 0 ? -.26 : .26, .96, -.27));
    const { duration: t, x, y, z } = interceptAllyShot(target, origin, run.clock, speed, iceMoveMultiplier(), iceContains, lob);
    const bolt = {
      kind, gravity, age: 0, pos: origin.clone(), prevPos: origin.clone(),
      vel: at((x - origin.x) / t, (y - origin.y - .5 * gravity * t * t) / t, (z - origin.z) / t), ...extra,
    };
    run.bolts.push(bolt);
    emit('boltFired', bolt, ally);
  }
  function fireTorch(target) {
    const ally = run.allies.get('torch_thrower');
    if (ally && target && target.hp > 0) shoot(ally, 'torch', target, 20, SPEAR_GRAVITY, true);
  }
  function fireFrost(target) {
    const ally = run.allies.get('frost_hunter');
    if (ally && target && target.hp > 0) shoot(ally, 'frost', target, 22, SPEAR_GRAVITY, false, { hitWolves: new Set(), pierceLeft: 1 });
  }
  function fireArbalest(target) {
    const ally = run.allies.get('arbalest');
    if (!ally || !target || target.hp <= 0) return;
    const freePierce = terminal('arbalest') && ++run.nightly.arbShots % 2 === 0;
    shoot(ally, 'arbalest', target, 42, SPEAR_GRAVITY * 0.18, false,
      { hitWolves: new Set(), pierceLeft: freePierce || evolved('arbalest', 'line') ? BUILD.arbalest.pierceHits : 1 });
  }

  function flyCrow(points, onVisit = null) {
    run.crowFlight = { stops: points.length, clock: 0, reached: 0, onVisit };
    emit('crowFlew', points);
  }
  function moveCrow(dt) {
    const flight = run.crowFlight;
    if (!flight) return;
    flight.clock += dt / CROW_LEG;
    const leg = Math.floor(flight.clock);
    while (flight.reached < Math.min(leg, flight.stops)) {
      flight.onVisit?.(flight.reached);
      flight.reached++;
    }
    if (leg >= flight.stops + 1) run.crowFlight = null;
  }
  function crowAttack(w, bonus = false) {
    if (!run.allies.has('crow_scout') || !w || run.crowFlight) return false;
    const dive = evolved('crow_scout', 'dive');
    const victim = dive ? run.wolves.find(other => other.hp <= 1.8 && other.z > -14) || w : w;
    const boosted = run.feathers >= 3 && !bonus;
    if (boosted) run.feathers -= 3;
    const hit = at(victim.x, 1, victim.z);
    if (dive) push(victim, BUILD.crow_scout.divePush, .24);
    secondaryHit(victim, (boosted ? 2 : 1) + training('crow_scout') * BUILD.crow_scout.perLevel + (dive ? BUILD.crow_scout.diveDamage : 0), 'crow_scout', 'crow');
    emit('crowStruck', hit, boosted);
    flyCrow([hit]);
    return true;
  }
  function crowGather() {
    const lv = level('crow_scout');
    const limit = 3 + training('crow_scout') + Number(lv >= 5) + Number(lv >= 10);
    const gems = loot.gatherForCrow(run.queued || run.pressed, limit);
    if (!gems.length) { run.crowTime = .12; return; }
    flyCrow(gems.map(gem => gem.pos), index => {
      const { pos, value } = gems[index];
      if (!loot.collectForCrow(gems[index])) return;
      const gained = value + BUILD.crow_scout.bonusCrystal + (lv >= 20 ? 1 : 0);
      gain(gained);
      run.feathers += 1;
      if (lv >= 20 && run.feathers >= 3) {
        run.feathers -= 3;
        const target = frontWolf();
        if (target) burst(target.body.root.position.clone(), 2.6, 2.2, 'crow_scout', 'feather');
      }
      if (evolved('crow_scout', 'chorus') && ++run.nightly.ravenPickups >= BUILD.crow_scout.cadence) {
        run.nightly.ravenPickups = 0;
        run.nightly.ravenBuff = BUILD.crow_scout.resonanceTime;
        emit('crowChorus');
      }
      emit('crowPicked', pos, gained);
      emit('hud');
    });
    run.crowTime = (lv >= 10 ? 0.6 : 0.85) / (1 + lv * 0.022);
  }

  // 鼓手齐鸣时全员出手；标枪协击时轮流出手
  function volley(all, preferred, maxCount = 1) {
    const target = preferred && run.wolves.includes(preferred) ? preferred : frontWolf();
    if (!target) return false;
    const roles = [];
    if (run.allies.has('torch_thrower')) roles.push(() => fireTorch(target));
    if (run.allies.has('frost_hunter')) roles.push(() => fireFrost(frostTarget(target) || target));
    if (run.allies.has('arbalest')) roles.push(() => fireArbalest(heavyWolf() || target));
    if (run.allies.has('crow_scout')) roles.push(() => crowAttack(frontWolf(), true));
    if (!roles.length) return false;
    if (all) roles.forEach(act => act());
    else for (let k = Math.min(roles.length, Math.max(1, maxCount)); k > 0; k--) roles[run.nightly.assistIndex++ % roles.length]();
    return true;
  }
  function assist(s, w) {
    const { nightly } = run;
    if (!s.isCharged || s.shot.assisted || !has('spear_assist') || !has('knockback') || !has('triple_volley') || nightly.assist > 0) return;
    if (['torch_thrower', 'frost_hunter', 'arbalest', 'crow_scout'].filter(has).length < 2) return;
    if (!volley(false, w, BUILD.spear_assist.allies || 2)) return;
    s.shot.assisted = true;
    nightly.assist = BUILD.spear_assist.cooldown;
    emit('surge', 'assist', at(w.x, .74, w.z), 1.65);
  }

  function commandAllies(dt) {
    const { allies, wolves, nightly } = run;
    if (allies.has('frost_hunter') && playing() && wolves.length && (run.frostCooldown -= dt) <= 0) {
      const target = frostTarget();
      if (target) { fireFrost(target); run.frostCooldown = 2 / allyTempo('frost_hunter'); }
    }
    if (run.snares) {
      const lv = level('snare_traps'), rate = 1 + lv * 0.02 + (lv >= 20 ? 0.25 : 0);
      for (const trap of run.snares) if (!trap.ready && (trap.cooldown -= dt * rate) <= 0) trap.ready = true;
    }
    if (playing()) {
      run.battleSec += dt;
      run.drumBuff = Math.max(0, run.drumBuff - dt);
      nightly.barPushCd = Math.max(0, nightly.barPushCd - dt);
      nightly.iceSlipCd = Math.max(0, nightly.iceSlipCd - dt);
      moveCrow(dt);
      if (allies.has('drummer') && wolves.length && (run.drumTime -= dt) <= 0) {
        const lv = level('drummer');
        emit('drummed');
        run.drumBuff = BUILD.drummer.rallyDuration + lv * 0.06 + (lv >= 5 ? .45 : 0) + (lv >= 10 ? .35 : 0);
        if (lv >= 20) for (const w of wolves) if (!w.isElite && w.z > -23) push(w, 1.15, .36);
        run.drumTime = BUILD.drummer.rallyInterval - training('drummer') * BUILD.drummer.tempoPerLevel;
        if (evolved('drummer', 'volley')) { volley(true); emit('volleyCalled'); }
      }
      const crowTempo = allyTempo('crow_scout');
      if (allies.has('arbalest') && wolves.length && (run.bowTime -= dt) <= 0) {
        fireArbalest(heavyWolf() || wolves.reduce((a, b) => a.z > b.z ? a : b));
        run.bowTime = 2 / (allyTempo('arbalest') * (1 + training('arbalest') * BUILD.arbalest.tempoPerLevel));
      }
      if (allies.has('crow_scout')) {
        run.crowTime -= dt;
        run.peckTime -= dt;
        if (!run.crowFlight && run.crowTime <= 0 && !run.magnetLesson) crowGather();
        if (run.peckTime <= 0 && wolves.length && crowAttack(frontWolf())) run.peckTime = 2.1 / crowTempo;
      }
    }
    if (allies.has('torch_thrower') && playing() && wolves.length && (run.torchCooldown -= dt) <= 0) {
      let target = null;
      for (const w of wolves) if (w.z > -36 && w.z < -3 && (!target || w.z > target.z)) target = w;
      if (target) {
        fireTorch(target);
        run.torchCooldown = 3 / ((1 + BUILD.torch_thrower.tempoPerLevel * training('torch_thrower')) * allyTempo('torch_thrower'));
      }
    }
  }

  function moveBolts(dt) {
    for (let i = run.bolts.length - 1; i >= 0; i--) {
      const b = run.bolts[i];
      b.prevPos.copy(b.pos);
      b.vel.y += b.gravity * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.age += dt;
      const spent = boltStrikes(b);
      if (!spent && b.pos.y > 0.12 && b.age <= 3.5) continue;
      if (b.kind === 'torch' && b.age <= 3.5) {
        const lv = training('torch_thrower'), blast = evolved('torch_thrower', 'blast');
        explode(at(b.pos.x, .3, b.pos.z), {
          source: 'torch_thrower', dmg: 1,
          radius: 2.60 + BUILD.torch_thrower.rangePerLevel * lv + (blast ? BUILD.torch_thrower.blastRadius : 0),
          maxTargets: 3 + Number(lv === 2) + (blast ? BUILD.torch_thrower.blastTargets : 0),
        });
      }
      run.bolts.splice(i, 1);
    }
  }

  // 返回这枚弹体是否用尽
  function boltStrikes(b) {
    let spent = false;
    for (let j = run.wolves.length - 1; j >= 0; j--) {
      const w = run.wolves[j];
      if (!w || b.hitWolves?.has(w)) continue;
      w.body.getHitCenters(head, body);
      const r = 1.05 * w.body.scaleFactor * w.hitScale;
      if (segmentDistanceSq(body, b.prevPos, b.pos) > r * r) continue;
      if (b.kind === 'torch') return true;
      b.hitWolves.add(w);
      const point = body.clone(), arbalest = b.kind === 'arbalest';
      const stunnedBosses = b.kind === 'frost' ? chill(w, b, point) : [];
      w.flash = 0.85;
      const res = computeDamage(w, { rawDmg: 1, pierceArmor: arbalest, isArbalest: arbalest });
      subtractHp(w, res.dmg, arbalest ? 'arbalest' : 'frost_hunter', { knockDir: b.vel, armor: res.hitArmorFront });
      if (res.hitArmorFront) jolt(w, b.vel.x, true);
      emit('boltHit', b, w, { point, ...res });
      if (w.hp <= 0) {
        countCombo(true);
        emit('hud');
        if (arbalest && ['armor', 'elite', 'boss'].includes(w.type) && evolved('arbalest', 'shatter')) {
          emit('surge', 'armor', point, BUILD.arbalest.shatterRadius);
          burst(point, BUILD.arbalest.shatterRadius, BUILD.arbalest.shatterDamage, 'arbalest', 'shatter', true);
          emit('hud');
          // 破片可能移走了数组里的其他目标，这一帧不再继续
          return --b.pierceLeft <= 0;
        }
      } else hurt(w);
      if (stunnedBosses.length) {
        for (const boss of stunnedBosses) if (run.wolves.includes(boss)) secondaryHit(boss, BUILD.frost_hunter.shatterBonus, 'frost_hunter', 'freeze');
        return --b.pierceLeft <= 0;
      }
      spent = --b.pierceLeft <= 0;
      if (spent) break;
    }
    return spent;
  }

  // 冰矛减速或冻结一小片，返回被溅射僵直的狼王
  function chill(w, b, point) {
    const { nightly } = run, bosses = [];
    const lv = training('frost_hunter'), radius = 1.6 + lv * BUILD.frost_hunter.rangePerLevel;
    const free = terminal('frost_hunter') && ++nightly.frostShots % 3 === 0;
    const freeze = free || (evolved('frost_hunter', 'freeze') && nightly.freeze <= 0);
    if (freeze) {
      if (!free) nightly.freeze = BUILD.frost_hunter.freezeCooldown;
      emit('frozen', at(w.x, .22, w.z), radius, point);
    }
    const group = [w, ...run.wolves.filter(near => near !== w && Math.hypot(near.x - w.x, near.z - w.z) <= radius).slice(0, 2 + Number(lv === 2))];
    for (const near of group) {
      near.slowTimer = Math.max(near.slowTimer, (near === w ? 3.6 : 3) + lv * BUILD.frost_hunter.slowPerLevel);
      if (!freeze) continue;
      if (near.state === 'howl' || (near.type === 'breaker' && near.state === 'blocked')) {
        near.state = 'run'; near.blockSource = null; near.blockTimer = 0; near.actionTime = 0;
      }
      if (near.type !== 'boss') { near.frozen = Math.max(near.frozen || 0, BUILD.frost_hunter.freezeTime); continue; }
      near.frozen = Math.max(near.frozen || 0, BUILD.frost_hunter.bossStun);
      if (near === w) subtractHp(near, BUILD.frost_hunter.shatterBonus, 'frost_hunter', { knockDir: b.vel });
      else bosses.push(near);
    }
    return bosses;
  }

  // ---------- 标枪 ----------

  function addSpear(origin, velocity, isCharged, shot = { pushed: new Set() }, echo = false) {
    const blast = !run.lesson && run.profile.weapon === 'blast';
    const s = {
      pos: origin.clone(), prevPos: origin.clone(), vel: velocity.clone(),
      isCharged, isFlaming: echo || blast, gateInfused: echo, echo,
      pierceLeft: isCharged ? run.mods.chargedPierce + (evolved('spear', 'pierce') ? BUILD.spear.pierceExtra : 0) : 1,
      shot, kills: 0, hitWolves: new Set(), age: 0,
    };
    run.spears.push(s);
    emit('spearThrown', s);
    return s;
  }

  const autoFull = () => terminal('spear') && run.nightly.spearShots > 0 && run.nightly.spearShots % 3 === 0;

  /** 松手投矛。origin 是矛尖位置，ray 是视线方向。 */
  function throwSpear(origin, ray) {
    if (!playing() || run.reloadTimer > 0 || run.quiver <= 0) return false;
    const { nightly, mods } = run;
    const charged = run.chargeReady || nightly.sniper > 0 || autoFull();
    const velocity = launchVelocity(ray, getEffectiveSpread(SPEAR_SPREAD, charged ? 1 : run.charge, charged), random);
    nightly.sniper = 0;
    nightly.spearShots++;
    const shot = { pushed: new Set() };
    const fan = charged && mods.tripleVolley ? [-0.095, 0, 0.095] : [0];
    for (const angle of fan) addSpear(origin, angle ? velocity.clone().applyAxisAngle(worldUp, angle) : velocity, charged, shot);
    run.spearsThrown++;
    run.quiver--;
    emit('hud');
    run.reloadTimer = mods.throwCooldown;
    emit('thrown', charged);
    return true;
  }

  function grantSniper(w, shot) {
    if (!evolved('spear', 'snipe') || run.nightly.sniperLock > 0 || shot.sniperEarned) return;
    shot.sniperEarned = true;
    run.nightly.sniper = BUILD.spear.instantWindow;
    run.nightly.sniperLock = BUILD.spear.instantCooldown;
    emit('sniperReady', w);
    emit('hud');
  }
  function countHeadshot() {
    run.headshots++;
    if (run.headshots >= 5) emit('feat', 'headshot_5');
  }

  const pierceStep = s => s.isCharged && evolved('spear', 'pierce')
    ? Math.min(BUILD.spear.pierceMax, BUILD.spear.pierceStep * Math.max(0, s.hitWolves.size - 1)) : 0;

  function moveSpears(dt) {
    for (let i = run.spears.length - 1; i >= 0; i--) {
      const s = run.spears[i];
      s.prevPos.copy(s.pos);
      s.vel.y += SPEAR_GRAVITY * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.age += dt;
      crossGate(s);
      if (spearStrikes(s)) { run.spears.splice(i, 1); emit('spearGone', s); continue; }
      if (s.pos.y > 0.12 && s.age <= 4.2) continue;
      run.spears.splice(i, 1);
      if (s.pos.y > 0.12) { emit('spearGone', s); continue; }
      s.pos.y = 0.12;
      if (s.isFlaming) { explodeSpear(s, s.pos.clone()); emit('spearGone', s); }
      else emit('spearLanded', s);
    }
  }

  // 穿过烈焰门的标枪被点燃，满蓄矛可再分出一支
  function crossGate(s) {
    const gate = FLAME_GATE_CONFIG;
    if (!run.mods.hasFlameGate || s.gateInfused || s.prevPos.z < gate.z || s.pos.z > gate.z) return;
    const ratio = (gate.z - s.prevPos.z) / Math.min(-1e-5, s.pos.z - s.prevPos.z);
    const x = lerp(s.prevPos.x, s.pos.x, ratio), y = lerp(s.prevPos.y, s.pos.y, ratio);
    if (Math.abs(x) > gate.halfWidth || y < 0.15 || y > gate.height) return;
    const lit = s.isFlaming;
    s.isFlaming = true;
    s.gateInfused = true;
    if (s.isCharged && !s.shot.gateEcho && evolved('flame_gate', 'echo')) {
      s.shot.gateEcho = true;
      emit('surge', 'echo', at(x, y, gate.z), 2.0, 0, Math.atan2(-s.vel.x, -s.vel.z));
      addSpear(at(x, y, gate.z - .09), s.vel.clone().applyAxisAngle(worldUp, x > 0 ? .125 : -.125), true, s.shot, true);
    }
    emit('spearIgnited', s, at(x, y, gate.z), !lit);
  }

  // 返回这支矛是否用尽
  function spearStrikes(s) {
    for (let j = run.wolves.length - 1; j >= 0; j--) {
      const w = run.wolves[j];
      if (!w || w.hp <= 0 || s.hitWolves.has(w)) continue;
      w.body.getHitCenters(head, body);
      const scale = w.body.scaleFactor * w.hitScale, headR = HEAD_RADIUS * scale, bodyR = BODY_RADIUS * scale;
      const onHead = segmentDistanceSq(head, s.prevPos, s.pos) <= headR * headR;
      if (!onHead && segmentDistanceSq(body, s.prevPos, s.pos) > bodyR * bodyR) continue;
      const headAt = head.clone(), bodyAt = body.clone();
      s.hitWolves.add(w);
      if (s.hitWolves.size === 1) run.spearsHit++;
      else if (s.isCharged && evolved('spear', 'pierce') && s.hitWolves.size <= 4) emit('spearPierced', bodyAt, s.hitWolves.size);

      if (s.isFlaming) {
        const through = explodeSpear(s, bodyAt.clone(), w, onHead);
        assist(s, w);
        if (through) continue;
        return true;
      }
      stab(s, w, onHead, headAt, bodyAt);
      assist(s, w);
      if (--s.pierceLeft <= 0) return true;
    }
    return false;
  }

  function stab(s, w, onHead, headAt, bodyAt) {
    const air = w.state === 'pounce' && w.pounceProgress > 0.35;
    const stopped = s.isCharged && w.state === 'howl' ? interrupt(w) : '';
    const repelled = s.isCharged ? repel(bodyAt, s.shot) : '';
    const res = computeDamage(w, {
      rawDmg: (s.isCharged ? 2 + (mastery('spear') ? .35 : 0) : 1) + (run.upgrades.sharp_spear || 0) + pierceStep(s),
      pierceArmor: run.profile.weapon === 'lance', isHeadshot: onHead,
    });
    const headshot = res.usedHeadshot;
    const big = (headshot && w.isElite) || air || s.isCharged || res.hitWeakFlank || s.kills >= 1;
    subtractHp(w, res.dmg, 'spear', { knockDir: s.vel, isGold: big, spear: s, headshot, air, armor: res.hitArmorFront });
    jolt(w, s.vel.x, res.hitArmorFront);
    // 爆头命中即可瞬蓄，不必击杀
    if (headshot && !practicing(w)) grantSniper(w, s.shot);
    const hit = { ...res, headAt, bodyAt, headshot, air, big, interrupted: stopped || repelled };
    if (w.hp > 0) {
      hurt(w);
      w.flash = 1.0;
      if (res.hitWeakFlank) {
        w.slowTimer = Math.max(w.slowTimer, 1.8);
        w.z -= 1.4;
        w.lean = .34;
      } else if (!res.hitArmorFront) w.slowTimer = 1.6;
      emit('spearWounded', s, w, hit);
      return;
    }
    const practice = practicing(w);
    if (practice) {
      if (s.isCharged && run.lesson.targets.every(target => s.hitWolves.has(target))) finishLesson();
    } else {
      grantSniper(w, s.shot);
      if (headshot) countHeadshot();
    }
    if (air) { run.airKills++; emit('feat', 'air_kill'); }
    s.kills++;
    if (s.kills >= 2) emit('feat', 'multi_pierce');
    hit.combo = practice && run.lesson ? 1 : countCombo();
    emit('spearKilled', s, w, hit);
    emit('hud');
  }

  function explodeSpear(s, point, direct = null, onHead = false) {
    const blast = run.profile.weapon === 'blast' && !s.gateInfused;
    const through = direct && blast && !s.echo && s.isCharged && evolved('spear', 'pierce');
    const base = (blast ? (s.isCharged ? 1.5 : 1) : 2) + .5 * (run.upgrades.sharp_spear || 0) + pierceStep(s);
    explode(point, {
      source: s.gateInfused ? 'flame_gate' : 'spear', dmg: base * (s.echo ? BUILD.flame_gate.echoDamage : 1),
      radius: through ? BUILD.spear.forkArea : blast ? (s.isCharged ? 2.8 : 2.4) : 3.85,
      maxTargets: through ? 3 : blast && !s.isCharged ? 4 : 5, shot: s.shot, charged: s.isCharged, direct, onHead,
    });
    return Boolean(through && --s.pierceLeft > 0);
  }

  // 火把、爆裂矛和穿门火矛共用的范围爆炸
  function explode(center, { source, radius, dmg, maxTargets, shot = null, charged = false, direct = null, onHead = false }) {
    const { nightly } = run, torch = source === 'torch_thrower', gate = source === 'flame_gate';
    if (source === 'spear' && charged && mastery('spear')) dmg += .35;
    if (gate) {
      radius += level('flame_gate') * 0.04;
      if (terminal('flame_gate')) radius *= 1.25;
    }
    const heavyPush = torch && terminal('torch_thrower') && ++nightly.torchShots % 3 === 0;
    emit('exploded', center, { source, radius, shot });

    let targets = run.wolves.map(w => ({ w, d2: (w.x - center.x) ** 2 + (w.z - center.z) ** 2 })).filter(({ d2 }) => d2 <= radius * radius);
    if (targets.length > maxTargets) targets = targets.sort((a, b) => a.d2 - b.d2).slice(0, maxTargets);

    let interrupted = charged && targets.length ? repel(center, shot) : '';
    let contact = null, kills = 0, headAt = null, clanged = false, icefireAt = null, chainAt = null;
    for (const { w } of targets) {
      if (!run.wolves.includes(w)) continue;
      if (gate) w.gateHeat = 1.2;
      if (has('icefire') && !icefireAt && nightly.icefire <= 0 && isSlowed(w)) {
        icefireAt = at(w.x, .3, w.z);
        nightly.icefire = BUILD.icefire.cooldown;
      }
      const straight = source === 'spear' && w === direct;
      const res = computeDamage(w, { rawDmg: straight ? dmg + (charged ? 0.5 : 0.35) : dmg, isAoe: !straight, isHeadshot: straight && onHead });
      const precise = w === direct && onHead && !res.hitArmorFront;
      subtractHp(w, res.dmg, source, { blastCenter: center, isGold: !torch, headshot: precise, armor: res.hitArmorFront });
      if (shot && res.dmg > 0 && (!contact || w === direct)) contact = { w, armored: res.hitArmorFront, weak: res.hitWeakFlank, head: res.usedHeadshot };
      if (res.usedHeadshot) {
        headAt = at(w.x, 1.35, w.z);
        if (shot) grantSniper(w, shot);
      }
      const extraPush = heavyPush && !w.isElite && w.type !== 'boss';
      if ((torch && evolved('torch_thrower', 'blast')) || extraPush)
        push(w, BUILD.torch_thrower.blastPush + (extraPush ? .9 : 0), extraPush ? .58 : .42);
      if (charged && w.state === 'howl') interrupted = interrupt(w) || interrupted;
      w.flash = 1.0;
      if (res.hitArmorFront) { emit('blastClanged', w, torch, !clanged); clanged = true; }
      if (w.hp > 0) { hurt(w); continue; }
      kills++;
      countCombo(torch);
      if (shot) grantSniper(w, shot);
      if (precise && shot) countHeadshot();
      if (gate && shot && !shot.gateChain && evolved('flame_gate', 'chain')) {
        shot.gateChain = true;
        chainAt = at(w.x, .35, w.z);
      }
      emit('blastKilled', w, center, torch);
    }
    if (torch && evolved('torch_thrower', 'tar')) {
      const zones = nightly.burnZones;
      if (zones.length >= (BUILD.torch_thrower.burnZonesMax || 2)) zones.shift();
      zones.push({ at: center.clone(), radius: radius * .82, life: BUILD.torch_thrower.burnTime,
        tick: BUILD.torch_thrower.burnFirstTick ?? 0.35, hitsLeft: BUILD.torch_thrower.burnTotalCap });
    }
    if (icefireAt) {
      burst(icefireAt, BUILD.icefire.radius, BUILD.icefire.damage, source, 'icefire');
      emit('icefireBurst', icefireAt, BUILD.icefire.radius);
    }
    if (chainAt) {
      emit('surge', 'chain', chainAt, BUILD.flame_gate.chainRadius);
      burst(chainAt, BUILD.flame_gate.chainRadius, BUILD.flame_gate.chainDmg, 'flame_gate', 'chain');
    }
    emit('blastSettled', center, { shot, torch, contact, interrupted, kills, headAt });
    if (kills > 0 && !torch) emit('feat', 'flame_boom');
    emit('hud');
  }

  function burnGround(dt) {
    const zones = run.nightly.burnZones, rule = BUILD.torch_thrower;
    for (let i = zones.length - 1; i >= 0; i--) {
      const zone = zones[i];
      zone.life -= dt;
      zone.tick -= dt;
      if (zone.tick <= 0) {
        zone.tick += rule.burnTick;
        const burnt = run.wolves
          .filter(w => Math.hypot(w.x - zone.at.x, w.z - zone.at.z) <= zone.radius && !(w.burnDelay > 0))
          .sort((a, b) => b.z - a.z)
          .slice(0, Math.max(0, Math.min(rule.burnTickCap, zone.hitsLeft)));
        if (burnt.length) emit('wave', 'burn', zone.at, zone.radius);
        for (const w of burnt) {
          emit('surge', 'tar', at(w.x, .22, w.z), .94);
          w.burnDelay = rule.burnTick * .85;
          secondaryHit(w, rule.burnDmg, 'torch_thrower', 'burn');
        }
        zone.hitsLeft -= burnt.length;
      }
      if (zone.life <= 0 || zone.hitsLeft <= 0) zones.splice(i, 1);
    }
  }

  // ---------- 晶石 ----------

  function gain(value) {
    run.embers += value;
    run.embersEarned += value;
    run.nightPickedCrystals += value;
  }
  function spawnTutorialCrystal() {
    loot.spawnCrystal(run.tutorialKillPos?.x ?? 0, run.tutorialKillPos?.z ?? -6.5, 10, { scale: 1.8, beam: true, life: 14, tutorial: true });
  }
  // 教学晶石没被抓就再补一颗；补完仍没抓就放行，不卡住出怪
  loot.setOnExpire(() => {
    if (run.hookTutorialDone || !playing()) return;
    if (run.hookTutorialLeft > 0) {
      run.hookTutorialLeft -= 1;
      run.hookTutorialTimer = 1.6;
    } else run.hookTutorialCleared = true;
  });

  /** 点选晶石。返回 true 表示这次点按用于拾取，不再投矛。ground() 给出点在雪地上的位置。 */
  function pick(target, ground) {
    if (!playing()) return false;
    if (run.profile.tool === 'magnet' && !loot.tutorialCrystal()) {
      if (run.reloadTimer > 0) { run.queued = target; return Boolean(target); }
      const center = target ? target.mesh.position.clone() : ground?.();
      const count = loot.magnet(center);
      if (count) {
        run.reloadTimer = run.mods.throwCooldown;
        emit('magnetPulled', center);
      }
      return count > 0 || Boolean(target);
    }
    if (!target) return false;
    // 教学晶石不占投矛冷却，避免刚投完矛点不动
    if (!loot.available(target)) return true;
    if (!target.tutorial && (run.reloadTimer > 0 || loot.hookBusy())) {
      run.queued = target;
      loot.preserveCrystal(target, 0.8);
      return true;
    }
    if (!loot.startHook(target, run.hand)) return true;
    if (target.tutorial) skipHookLesson();
    run.reloadTimer = run.mods.throwCooldown;
    emit('hookThrown');
    return true;
  }

  // ---------- 教学与出怪 ----------

  function skipHookLesson() {
    run.hookTutorialDone = true;
    run.hookTutorialCleared = true;
    run.hookTutorialLeft = 0;
    run.hookTutorialTimer = 0;
  }
  function endTutorial() {
    run.tutorialStage = 0;
    run.tutorialKillPos = null;
    run.tutorialTipShown = false;
    skipHookLesson();
  }

  function teach(dt) {
    if (playing() && run.tutorialStage === 1) {
      run.tutorialTipTimer += dt;
      if (run.tutorialTipTimer >= 0.7) run.tutorialTipShown = true;
      if (run.kills > 0) {
        run.tutorialStage = 2;
        // 从毕业这一刻重新计时；第 2 只狼延迟为 0，钩爪教学一完成立刻刷出
        run.waveTimer = 0;
        run.tutorialTipShown = false;
        spawnTutorialCrystal();
        run.hookTutorialLeft = 2;
        run.hookTutorialDone = false;
        emit('tutorialPassed');
      }
    }
    if (playing() && run.hookTutorialTimer > 0) {
      run.hookTutorialTimer -= dt;
      if (run.hookTutorialTimer <= 0 && !run.hookTutorialDone && !loot.tutorialCrystal()) spawnTutorialCrystal();
    }
  }

  // 一穿二教学：前狼跃起悬停，后狼站在同一条弹道后方
  function piercingFormation({ frontX, frontZ, backZ, backSpread = 0 }, tip) {
    const backX = tip.x + (frontX - tip.x) * (backZ - tip.z) / (frontZ - tip.z) - backSpread;
    return [[frontX, frontZ, true], [backX, backZ, false]].map(([x, z, hoverLeap]) => ({ type: 'straight', speed: 0, x, fixedX: x, startZ: z, hoverLeap }));
  }
  function runLesson(dt) {
    const { lesson } = run;
    if (lesson.cardDelay > 0) {
      lesson.cardDelay -= dt;
      if (lesson.cardDelay <= 0) emit('lessonCard');
      return;
    }
    if (!lesson.targets.some(w => w.hp <= 0)) return;
    // 让已经击中第一只狼的矛先飞过后狼，再补回缺失的目标
    const backZ = Math.min(...lesson.targets.map(w => w.z));
    if (run.spears.some(s => s.isCharged && s.hitWolves.size && s.pos.z > backZ - 2)) return;
    lesson.retryDelay += dt;
    if (lesson.retryDelay < 0.45) return;
    lesson.targets = lesson.targets.map((w, i) => w.hp > 0 ? w : spawnWolf(lesson.formation[i]));
    lesson.retryDelay = 0;
    lesson.hint = '再试一次：蓄满后一穿二';
  }
  function finishLesson() {
    for (const w of run.lesson.targets) { run.kills++; reward(w); }
    run.lesson = null;
    emit('lessonPassed');
  }
  /** 当前瞄准能否同时穿过教学的两只狼，留出散布与呼吸动作的余量。 */
  function aimsThroughPair(origin, velocity) {
    const crosses = (center, radius) => {
      const t = (center.z - origin.z) / velocity.z;
      if (t <= 0) return false;
      const dx = origin.x + velocity.x * t - center.x;
      const dy = origin.y + velocity.y * t + 0.5 * SPEAR_GRAVITY * t * t - center.y;
      return dx * dx + dy * dy < (radius - 0.24) ** 2;
    };
    return run.lesson.targets.every(w => {
      if (w.hp <= 0) return false;
      w.body.getHitCenters(head, body);
      return crosses(head, HEAD_RADIUS) || crosses(body, BODY_RADIUS);
    });
  }

  function runWave(dt) {
    if (!playing()) return;
    const wave = run.waves[run.waveIndex];
    if (run.lesson) { runLesson(dt); return; }
    if (!wave) return;
    run.waveTimer += dt;
    // 非教学夜清场后提前推进时间轴，最多留 0.6 秒喘息
    if (run.waveSpawnCursor < wave.spawns.length && run.wolves.length === 0 && !run.tutorialStage) {
      const next = wave.spawns[run.waveSpawnCursor];
      if (typeof next.needKills !== 'number' && !next.needHook && !next.needClear && next.delay - run.waveTimer > 0.6) run.waveTimer = next.delay - 0.6;
    }
    while (run.waveSpawnCursor < wave.spawns.length && run.waveTimer >= wave.spawns[run.waveSpawnCursor].delay) {
      const next = wave.spawns[run.waveSpawnCursor];
      // 教学关按击杀数、钩爪完成和清场依次放行，一次只放一只
      if (typeof next.needKills === 'number' && run.kills < next.needKills) break;
      if (next.needHook && !run.hookTutorialCleared) break;
      if (next.needClear && run.wolves.length > 0) break;
      spawnWolf(next);
      run.waveSpawnCursor++;
      if (typeof next.needKills === 'number') break;
    }
    // 清怪 2 秒后收取仍在场的普通晶石；等晶石飞回再进营地或结算
    if (run.waveSpawnCursor < wave.spawns.length || run.wolves.length || loot.tutorialCrystal()) return;
    if (loot.count() > 0 || run.crowFlight) {
      run.lootSettledDelay = 0;
      if (run.waveClearDelay === 0) loot.protectLoose();
      run.waveClearDelay += dt;
      if (!run.autoCollectTriggered && run.waveClearDelay >= 2) {
        run.autoCollectTriggered = true;
        loot.startAutoCollect();
      }
      return;
    }
    run.lootSettledDelay += dt;
    if (run.lootSettledDelay < .72) return;
    const final = run.waveIndex >= run.waves.length - 1;
    emit('nightCleared', final);
    if (playing()) run.phase = final ? 'victory' : 'shop';
  }

  // ---------- 推进 ----------

  /** 蓄力、装填与各类冷却。dt 受顿帧和慢动作影响，rawDt 是真实时间。 */
  function advanceHand(dt, rawDt = dt, clock = run.clock + rawDt) {
    run.clock = clock;
    const { nightly, mods } = run;
    if (playing()) {
      const hadSniper = nightly.sniper > 0;
      for (const key of ['sniper', 'sniperLock', 'icefire', 'assist', 'freeze', 'ravenBuff'])
        if (nightly[key] > 0) nightly[key] = Math.max(0, nightly[key] - dt);
      if (hadSniper && nightly.sniper === 0) emit('hud');
      burnGround(dt);
    }
    if (run.queued && playing() && run.reloadTimer <= 0 && !loot.hookBusy()) {
      const target = run.queued;
      run.queued = null;
      if (loot.available(target)) pick(target);
    }
    if (run.reloadTimer > 0) run.reloadTimer = Math.max(0, run.reloadTimer - dt);
    const lv = level('spear');
    if (playing() && run.quiver < mods.quiverMax) {
      run.quiverRegen += dt;
      if (run.quiverRegen >= QUIVER_REGEN_TIME / (trainingTempoMul(lv) + 0.15 * (run.upgrades.spear_pouch || 0) + (lv >= 10 ? .10 : 0))) {
        run.quiverRegen = 0;
        // 空手时补到的矛也走一遍取矛动作
        if (run.quiver === 0) run.reloadTimer = Math.max(run.reloadTimer, mods.throwCooldown);
        run.quiver++;
        emit('hud');
      }
    } else run.quiverRegen = 0;
    if (run.killComboTimer > 0) {
      run.killComboTimer = Math.max(0, run.killComboTimer - dt);
      if (run.killComboTimer <= 0) run.killCombo = 0;
    }
    if (!isAiming()) return;
    run.charge = nightly.sniper > 0 ? 1
      : Math.min(1, Math.max(autoFull() ? 1 : 0, run.charge) + rawDt * (trainingTempoMul(lv) + (lv >= 10 ? 0.10 : 0)) / mods.chargeDuration);
    if (!run.chargeReady && run.charge >= 1) {
      run.chargeReady = true;
      emit('chargedUp');
    }
  }
  const isAiming = () => playing() && run.charging && run.reloadTimer <= 0 && run.quiver > 0;

  /** 狼、同伴、弹道、晶石与出怪。 */
  function advance(dt) {
    run.magnetLesson = playing() && run.profile.tool === 'magnet' && !run.profile.magnetTried && run.magnetPrompt < 4 && loot.magnetTarget();
    if (run.magnetLesson) run.magnetPrompt += dt;
    commandAllies(dt);
    loot.update(dt, run.clock, run.hand, (value, pos) => { gain(value); emit('crystalPicked', pos, value); emit('hud'); });
    teach(dt);
    runWave(dt);
    moveWolves(dt);
    moveBolts(dt);
    moveSpears(dt);
  }

  // ---------- 开局、换夜与存档 ----------

  function aimIdle() {
    run.charging = false;
    run.charge = 0;
    run.chargeReady = false;
  }

  function addCard(id, silent = false) {
    const { mods } = run;
    run.upgrades[id] = (run.upgrades[id] || 0) + 1;
    if (['torch_thrower', 'frost_hunter', 'arbalest', 'collector', 'drummer', 'crow_scout'].includes(id)) {
      const slot = Math.max(0, run.profile.party.indexOf(id));
      if (!run.allies.has(id)) {
        const seasoned = level(id) >= 10;
        if (id === 'frost_hunter') run.frostCooldown = seasoned ? .55 : 1.0;
        if (id === 'torch_thrower') run.torchCooldown = seasoned ? .65 : 1.2;
        if (id === 'crow_scout') run.crowTime = seasoned ? 0.35 : 0.55;
      }
      run.allies.set(id, { id, at: OUTPOST_SLOTS.allies[[1, 0, 2, 3][slot]].clone() });
    } else if (id === 'flame_gate') mods.hasFlameGate = true;
    else if (id === 'spike_barricade') { mods.hasBarricade = true; run.bites = 0; }
    else if (id === 'frost_pool') mods.hasFrostPool = true;
    else if (id === 'snare_traps') run.snares ??= SNARE_CONFIG.xs.map(x => ({ x, ready: true, cooldown: 0 }));
    else if (id === 'rapid_pierce') { mods.chargeDuration = 0.55; mods.chargedPierce = 4; }
    else if (id === 'triple_volley') mods.tripleVolley = true;
    else if (id === 'swift_throw') mods.throwCooldown = SWIFT_THROW_COOLDOWN;
    else if (id === 'spear_pouch') { mods.quiverMax++; run.quiver = Math.min(mods.quiverMax, run.quiver + 1); }
    emit('cardAdded', id, silent);
    emit('hud');
  }

  /** 清空场上一切。局内构筑由 start 或 restore 重置。 */
  function clear() {
    run.nightly.burnZones.length = 0;
    run.wolves.length = run.spears.length = run.bolts.length = 0;
    run.allies.clear();
    Object.assign(run, { snares: null, bites: 0, crowFlight: null, bossHealth: null, killCombo: 0, killComboTimer: 0,
      peckTime: 1, feathers: 0, magnetPrompt: 0, magnetLesson: false, drumTime: 0, drumBuff: 0, bowTime: 0 });
    Object.assign(run.mods, { hasFrostPool: false });
    loot.clear();
    emit('cleared');
    emit('hud');
  }

  function resetRun() {
    clear();
    aimIdle();
    Object.assign(run, {
      lesson: null, queued: null, pressed: null, upgrades: {}, evolutions: {}, mods: freshMods(), nightly: freshNightly(), damage: {},
      quiver: BASE_QUIVER_MAX, quiverRegen: 0, embers: 0, embersEarned: 0, nightPickedCrystals: 0, nightInterestPrincipal: 0, battleSec: 0,
      waveTimer: 0, waveSpawnCursor: 0, waveClearDelay: 0, lootSettledDelay: 0, autoCollectTriggered: false,
      fenceHp: MAX_FENCE_HP, kills: 0, headshots: 0, airKills: 0, spearsThrown: 0, spearsHit: 0,
      torchCooldown: 1.6, crowTime: 1.8, reloadTimer: 0,
      tutorialStage: 0, tutorialTipTimer: 0, tutorialTipShown: false, tutorialKillPos: null,
      hookTutorialLeft: 0, hookTutorialTimer: 0, hookTutorialDone: false, hookTutorialCleared: false,
    });
  }

  /** 从第 waveIndex 夜开局。先设好 profile、post、waves 与 daily。 */
  function start(waveIndex = 0) {
    resetRun();
    const { profile, post } = run;
    run.phase = 'playing';
    run.waveIndex = Math.max(0, Math.min(run.waves.length - 1, waveIndex));
    // 首次守第一据点从教学开始，再次挑战换成普通狼群
    run.tutorialStage = !profile.cleared && post.id === 1 && !run.daily && run.waveIndex === 0 ? 1 : 0;
    if (post.id === 1 && !run.daily && profile.cleared) {
      const [first, ...rest] = post.nights;
      run.waves = [{ ...first, subtitle: '守住雪原入口', spawns: [
        { delay: .5, x: -2, type: 'straight', speed: 6.2 },
        { delay: 2, x: 2, type: 'straight', speed: 6.4 },
        { delay: 3, x: 0, type: 'straight', speed: 6.4 },
      ] }, ...rest];
    }
    run.plan = run.tutorialStage ? '' : profile.frontPlan;
    if (!run.tutorialStage && profile.party[0]) addCard(profile.party[0], true);
    if (run.plan) addCard(run.plan, true);
    emit('hud');
    emit('nightStarted', run.waves[run.waveIndex]);
  }

  /** 离开营地，进入下一夜。tip 是矛尖位置，用来摆一穿二教学的队形。没有下一夜时返回 false。 */
  function nextNight(tip) {
    run.nightly.burnZones.length = 0;
    run.nightly = freshNightly();
    run.waveIndex++;
    Object.assign(run, { waveTimer: 0, waveSpawnCursor: 0, waveClearDelay: 0, lootSettledDelay: 0, autoCollectTriggered: false,
      nightPickedCrystals: 0, nightInterestPrincipal: run.embers });
    endTutorial();
    if (run.waveIndex >= run.waves.length) return false;
    run.phase = 'playing';
    run.quiver = run.mods.quiverMax;
    run.quiverRegen = 0;
    emit('hud');
    const night = run.waves[run.waveIndex];
    if (night.piercingPair) {
      const formation = piercingFormation(night.piercingPair, tip);
      if (!run.daily && run.post.id === 1 && !run.profile.cleared) {
        run.lesson = { formation, targets: formation.map(spawnWolf), retryDelay: 0, aligned: false, cardDelay: 1.1, hint: '长按蓄力，可一穿二' };
      } else for (const wolf of formation) spawnWolf({ ...wolf, hoverLeap: false, speed: 5.5, startZ: SPAWN_Z });
    }
    emit('nightStarted', night);
    return true;
  }

  const count = (value, fallback = 0) => Math.max(0, Math.floor(Number(value) || fallback));
  /** 从存档恢复到第 cp.waveIndex 夜之后的营地。 */
  function restore(cp) {
    resetRun();
    run.waveIndex = Math.max(0, Math.min(run.waves.length - 1, cp.waveIndex));
    run.fenceHp = Math.max(1, Math.min(MAX_FENCE_HP, Number(cp.fenceHp) || MAX_FENCE_HP));
    run.embers = count(cp.embers);
    run.embersEarned = Math.max(run.embers, count(cp.embersEarned, run.embers));
    for (const key of ['kills', 'headshots', 'airKills', 'spearsThrown', 'spearsHit', 'feathers']) run[key] = count(cp[key]);
    run.battleSec = count(cp.runBattleSec);
    run.plan = cp.runPlan || '';
    endTutorial();
    const cards = cp.ownedUpgrades && typeof cp.ownedUpgrades === 'object' ? { ...cp.ownedUpgrades } : {};
    if (!cards.torch_thrower_training && (cards.torch_radius || cards.torch_haste))
      cards.torch_thrower_training = Math.max(Number(cards.torch_radius) || 0, Number(cards.torch_haste) || 0);
    for (const [id, stacks] of Object.entries(cards)) {
      const card = CAMP_CARDS.get(id);
      if (card) for (let i = Math.min(card.maxStacks, count(stacks)); i > 0; i--) addCard(id, true);
    }
    for (const [unit, id] of Object.entries(cp.runEvolutions || {}))
      if (CAMP_CARDS.get(unit + '_evolution')?.choices.some(choice => choice.id === id)) run.evolutions[unit] = id;
    if (run.mods.hasBarricade) while (run.bites < Math.min(2, cp.biteCount || 0)) emit('barricadeRestored', ++run.bites);
    run.quiver = run.mods.quiverMax;
  }

  /** 收走场上的狼而不结算击杀，用于测试面板。 */
  function dismissWolves() {
    for (const w of run.wolves.splice(0)) emit('wolfDismissed', w);
  }

  return Object.assign(run, {
    has, evolved, training, level, mastery, isSlowed, isAiming, aimsThroughPair,
    advanceHand, advance, throwSpear, pick, addCard, spawnWolf, addSpear, start, nextNight, restore, clear, endTutorial, dismissWolves, aimIdle,
  });
}
