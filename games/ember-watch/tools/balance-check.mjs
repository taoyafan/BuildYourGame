/**
 * 微光守望 · 只读数值体检脚本（基于 1U 战力标尺 + 0.1s 离散时间步模拟）
 * 用法：node games/ember-watch/tools/balance-check.mjs
 */
import {
  OUTPOSTS,
  ENEMY_STATS,
  BOSS_SUMMON_COUNT,
  CHALLENGE_MODIFIERS,
  createChallengeStages,
  NIGHT_SALARY, campInterestForBalance, SHOP_REFRESH_BASE,
} from '../src/campaign.js';
import {BUILD,CAMP_CARDS,campCandidates,rollCampCards} from '../src/roguelike.js';
import {TRAINING_PRICES, trainingDamageMul, trainingTempoMul, trainingCostTo} from '../src/item-training.js';

const SPAWN_Z = -32;
// 真实起跳扑脸线为 -4.6（而非最终扣心点 -0.8），更能反映真机压迫感
const FENCE_Z = -4.6;
const BARRICADE_Z = -7.2;
const FROST_POOL_MIN_Z = -15.1;
const FROST_POOL_MAX_Z = -8.9;
const DT = 0.1;

// ==========================================
// 一、四档 U 值统一标尺（8 晶石 = 1 U ≈ 0.35 有效 DPS）
// - 基础强化（1.0U）：~0.30–0.35 等价 DPS
// - 部署同伴/防线（1.4–1.5U）：普通/稀有 ~0.50–0.65，传说允许 ~0.70–0.85
// - 质变进阶（1.8–2.0U）：~0.70–0.90 等价 DPS 或明确机制跨档
// - 跨单位联动（1.5–1.7U）：带前置条件，触发收益按 1.8–2.2U 奖励
// ==========================================
const UNIT_DPS = 0.35;
const CARD_AUDIT = [
  ['torch_thrower','部署·普通',.80,'聚团时收益更高'],
  ['torch_thrower_training','基础强化',.31,'半径与频率共同提高'],
  ['frost_hunter','部署·普通',.75,'含溅射制造的额外接敌时间'],
  ['arbalest','部署·稀有',.72,'面对缺乏重甲的波次收益下降'],
  ['drummer','部署·稀有',.60,'随场上输出同伴增加'],
  ['crow_scout','部署·传说',.82,'高速拾晶 + 每颗额外 +1 晶石 + 补刀'],
  ['collector','部署·稀有',.61,'还需后续营地消化投入，按两夜估算'],
  ['spike_barricade','防线·普通',.60,'遇啃障警报需备第二种对策'],
  ['frost_pool','防线·稀有',.52,'同一波列阵易获得额外瞄准时间'],
  ['snare_traps','防线·稀有',.50,'高密度波次存在夹子空窗'],
  ['flame_gate','防线·稀有',.58,'须将实际标枪穿过门框'],
  ['swift_throw','基础强化',.25,'快投扫低血量目标'],
  ['spear_pouch','基础强化',.30,'波次较密时更有价值'],
  ['rapid_pierce','基础强化',.55,'满蓄连穿在拥挤路线更有价值'],
  ['spear_evolution','质变进阶',.85,'穿星+1跨档+贯穿+2 / 爆头瞬蓄'],
  ['torch_thrower_evolution','质变进阶',.82,'焦油火海首跳+2跳清杂 / 震爆打断'],
  ['frost_hunter_evolution','质变进阶',.74,'极寒冻结 / 碎冰易伤'],
  ['arbalest_evolution','质变进阶',.78,'穿甲贯箭 / 爆裂破片'],
  ['icefire','联动(1.8-2.2U)',.76,'冰+火触发范围爆发'],
  ['spear_assist','联动(1.8-2.2U)',.72,'满蓄命中触发同伴补射'],
  ['defense_resonance','联动(1.8-2.2U)',.75,'双防线受控目标增伤+45%'],
  ['crystal_war','联动(1.8-2.2U)',.74,'留晶石全队增伤'],
].map(([id,kind,effDps,note])=>({...CAMP_CARDS.get(id),kind,effDps,note}));

// ==========================================
// 二、0.1s 离散时间步真实战斗仿真器（含质变、联动、焦油火海、嚎叫/狼王召援与永久等级）
// ==========================================
function simulateWave(spawns, loadout, hitRate, opts = {}) {
  const { aoeCap = Infinity, weapon = 'spear', itemLevel = 0 } = opts;
  const lv = Math.max(0, Math.floor(Number(itemLevel) || 0));
  const dmgLvMul = trainingDamageMul(lv);
  const tempoLvMul = trainingTempoMul(lv) + (lv >= 10 ? 0.08 : 0);
  const masteryBonus = lv >= 5 ? 0.08 : 0;

  let nextId = 0;
  const makeWolf = (s) => {
    const st = ENEMY_STATS[s.type] || ENEMY_STATS.straight;
    const baseHp = s.hp || st.hp;
    return {
      id: nextId++,
      delay: s.delay || 0,
      x: s.x || 0,
      z: typeof s.startZ === 'number' ? s.startZ : SPAWN_Z,
      type: s.type || 'straight',
      speed: s.speed || 6.6,
      hp: baseHp,
      maxHp: baseHp,
      alive: false,
      dead: false,
      passedBarricade: false,
      blockTimer: 0,
      slowTimer: 0,
      frozen: 0,
      burnDelay: 0,
      poisonTick: 0,
      howled: false,
      howlTimer: 0,
      summoned: false,
      recoverTimer: 0,
      crossPlan: s.type === 'armor' ? (s.crosses === 0 ? [] : s.crosses >= 2 ? [-21, -11] : [-15]) : [],
      crossTimer: 0, crossFrom: 0, crossTo: 0,
    };
  };
  const list = spawns
    .filter((s) => !s.needHook && !s.needClear && (s.speed === undefined || s.speed > 0))
    .map(makeWolf);

  let barricadeHp = loadout.barricade ? 3 : 0;
  let torchCd = loadout.torch ? (lv >= 10 ? 0.65 : 1.2) : Infinity;
  let frostCd = loadout.frost ? (lv >= 10 ? 0.55 : 1.0) : Infinity;
  let bowCd = loadout.arbalest ? 1.1 : Infinity;
  let drumCd = loadout.drummer ? 2.0 : Infinity;
  let drumBuff = 0;
  let freezeCd = 0;
  let icefireCd = 0;
  let playerCd = hitRate > 0 ? 0.4 : Infinity;
  const quiverMax = 3 + (loadout.pouch || 0);
  let quiver = quiverMax;
  let quiverRegen = 0;
  const burnZones = [];

  let t = 0;
  let leaked = 0;
  let activeTime = 0;
  const dmgBy = { torch: 0, frost: 0, arbalest: 0, defense: 0, synergy: 0, player: 0 };
  const totalHp = list.reduce((s, w) => s + w.maxHp, 0);

  const rallyMul = 1 + 0.1 * (loadout.warRally || 0);
  const torchBlast = loadout.torchEvo === 'blast';
  const torchTar = loadout.torchEvo === 'tar';
  const frostBrittle = loadout.frostEvo === 'brittle';
  const frostFreeze = loadout.frostEvo === 'freeze';
  const arbLine = loadout.arbalestEvo === 'line';
  const arbShatter = loadout.arbalestEvo === 'shatter';
  const drumFury = loadout.drummerEvo === 'fury';
  const drumVolley = loadout.drummerEvo === 'volley';
  const barThorns = loadout.barricadeEvo === 'thorns';
  const poolPoison = loadout.frostPoolEvo === 'poison';
  const hasIcefire = Boolean(loadout.icefire && (loadout.frost || loadout.frostPool) && loadout.torch);
  const hasDefRes = Boolean(loadout.defenseResonance && [loadout.barricade, loadout.frostPool].filter(Boolean).length >= 2);
  const wealthBonus = loadout.crystalWar ? Math.min(BUILD.crystal_war.cap, Math.floor((loadout.embersHeld || 30) / BUILD.crystal_war.step) * BUILD.crystal_war.bonus) : 0;

  const torchRadius = 2.60 + BUILD.torch_thrower.rangePerLevel * (loadout.torchLevel || 0) + (torchBlast ? BUILD.torch_thrower.blastRadius : 0);
  const torchCap = (Number.isFinite(aoeCap) ? aoeCap : 3) + Number((loadout.torchLevel || 0) === 2) + (torchBlast ? BUILD.torch_thrower.blastTargets : 0);
  const blastCap = 4;
  const arbalestBaseDmg = 1.0;
  const arbalestArmorDmg = 2.0 + BUILD.arbalest.armorPerLevel * (loadout.arbalestLevel || 0) + (lv >= 10 ? 0.28 : 0);

  const isSlowed = (w) => w.slowTimer > 0 || w.frozen > 0 || (loadout.frostPool && w.z >= FROST_POOL_MIN_Z && w.z <= FROST_POOL_MAX_Z);
  const isControlled = (w) => w.blockTimer > 0 || (loadout.frostPool && w.z >= FROST_POOL_MIN_Z && w.z <= FROST_POOL_MAX_Z);

  const living = () => list.filter((w) => w.alive && !w.dead);
  const deal = (w, rawDmg, bucket, optsDmg = {}) => {
    if (w.dead || rawDmg <= 0) return false;
    const rally = drumBuff > 0 ? (drumFury ? BUILD.drummer.damage : 0) + lv * 0.006 : 0;
    const brittle = frostBrittle && isSlowed(w) ? BUILD.frost_hunter.brittle : 0;
    const defRes = hasDefRes && isControlled(w) ? BUILD.defense_resonance.damage : 0;
    const spec = ['torch', 'frost', 'arbalest'].includes(bucket) ? masteryBonus : 0;
    const lv20Dmg = lv >= 20 ? (
      bucket === 'torch' ? 0.15
      : (bucket === 'arbalest' && (w.type === 'armor' || w.type === 'boss')) ? 0.20
      : bucket === 'defense' ? 0.25
      : 0
    ) : 0;
    const scaled = rawDmg * (dmgLvMul + spec + lv20Dmg) * (1 + rally + wealthBonus) * (1 + brittle + defRes);
    const actual = Math.min(w.hp, scaled);
    w.hp -= scaled;
    dmgBy[bucket] = (dmgBy[bucket] || 0) + actual;
    if (w.type === 'boss' && !w.summoned && w.hp > 0 && w.hp <= w.maxHp * 0.5) {
      w.summoned = true;
      for (let k = 0; k < BOSS_SUMMON_COUNT; k++) {
        const rw = makeWolf({ delay: t, x: k % 2 === 0 ? -3.0 + k * 0.4 : 3.0 - k * 0.4, type: 'straight', speed: 8.6 + k * 0.3 });
        rw.alive = true;
        list.push(rw);
      }
    }
    if (w.hp <= 0) {
      w.dead = true;
      w.alive = false;
      if (bucket === 'arbalest' && (w.type === 'armor' || w.type === 'elite' || w.type === 'boss') && arbShatter && !optsDmg.noCascade) {
        const near = living().filter((o) => Math.hypot(o.x - w.x, o.z - w.z) <= BUILD.arbalest.shatterRadius).sort((a, b) => b.z - a.z).slice(0, 6);
        for (const o of near) deal(o, BUILD.arbalest.shatterDamage, 'arbalest', { noCascade: true });
      }
      return true;
    }
    return false;
  };

  const fireTorchOnce = () => {
    const cur = living();
    if (!cur.length) return;
    const lead = cur.reduce((a, b) => (a.z > b.z ? a : b));
    const cx = lead.x, cz = lead.z;
    const inRange = cur
      .filter((w) => {
        const effR = w.speed >= 8.0 && !isSlowed(w) ? torchRadius * 0.72 : torchRadius;
        return Math.hypot(w.x - cx, w.z - cz) <= effR;
      })
      .sort((a, b) => b.z - a.z)
      .slice(0, torchCap);
    let icefireAt = null;
    for (const w of inRange) {
      if (hasIcefire && !icefireAt && icefireCd <= 0 && isSlowed(w)) {
        icefireAt = { x: w.x, z: w.z };
        icefireCd = BUILD.icefire.cooldown;
      }
      deal(w, w.type === 'armor' && !w.crossTimer ? 0.5 : 1, 'torch');
      if (torchBlast && !w.dead && w.type !== 'boss') {
        w.z = Math.max(SPAWN_Z, w.z - BUILD.torch_thrower.blastPush * 0.55);
        if (w.howlTimer > 0) w.howlTimer = 0;
      }
    }
    if (torchTar) {
      if (burnZones.length >= (BUILD.torch_thrower.burnZonesMax || 2)) burnZones.shift();
      burnZones.push({
        x: cx, z: cz,
        radius: torchRadius * 0.82,
        life: BUILD.torch_thrower.burnTime,
        tick: BUILD.torch_thrower.burnFirstTick ?? 0.35,
        hitsLeft: BUILD.torch_thrower.burnTotalCap,
      });
    }
    if (icefireAt) {
      const targets = living().filter((w) => Math.hypot(w.x - icefireAt.x, w.z - icefireAt.z) <= BUILD.icefire.radius).sort((a, b) => b.z - a.z).slice(0, 6);
      for (const w of targets) deal(w, w.type === 'armor' && !w.crossTimer ? BUILD.icefire.damage * 0.5 : BUILD.icefire.damage, 'synergy', { noCascade: true });
    }
  };

  const fireFrostOnce = () => {
    const cur = living();
    if (!cur.length) return;
    const unslowed = cur.filter((w) => w.slowTimer <= 0.15);
    const lead = (unslowed.length ? unslowed : cur).reduce((a, b) => (a.z > b.z ? a : b));
    const fRadius = 1.6 + BUILD.frost_hunter.rangePerLevel * (loadout.frostLevel || 0);
    const fSlow = 3.6 + BUILD.frost_hunter.slowPerLevel * (loadout.frostLevel || 0);
    const doFreeze = frostFreeze && freezeCd <= 0;
    if (doFreeze) freezeCd = BUILD.frost_hunter.freezeCooldown;
    lead.slowTimer = Math.max(lead.slowTimer, fSlow);
    if (doFreeze && lead.type !== 'boss') lead.frozen = Math.max(lead.frozen, BUILD.frost_hunter.freezeTime);
    let splashed = 0;
    for (const near of cur) {
      if (near === lead || splashed >= 2 + Number((loadout.frostLevel || 0) === 2)) continue;
      if (Math.hypot(near.x - lead.x, near.z - lead.z) <= fRadius) {
        near.slowTimer = Math.max(near.slowTimer, fSlow - 0.6);
        if (doFreeze && near.type !== 'boss') near.frozen = Math.max(near.frozen, BUILD.frost_hunter.freezeTime);
        splashed++;
      }
    }
    deal(lead, lead.type === 'armor' ? (lead.crossTimer > 0 ? 1.5 : 0.5) : 1, 'frost');
  };

  const fireArbalestOnce = () => {
    const cur = living();
    if (!cur.length) return;
    const target = cur.find((w) => w.type === 'armor' || w.type === 'boss') || cur.reduce((a, b) => (a.z > b.z ? a : b));
    const hits = arbLine ? BUILD.arbalest.pierceHits : 1;
    const lined = [target, ...cur.filter((o) => o !== target && Math.abs(o.x - target.x) <= 1.2 && o.z <= target.z).sort((a, b) => b.z - a.z)].slice(0, hits);
    for (const w of lined) deal(w, (w.type === 'armor' || w.type === 'boss') ? arbalestArmorDmg : arbalestBaseDmg, 'arbalest');
  };

  while (t < 150) {
    for (const w of list) {
      if (!w.alive && !w.dead && t >= w.delay) w.alive = true;
    }
    const active = living();
    if (!active.length) {
      if (list.every((w) => w.dead)) break;
      t += DT;
      continue;
    }

    activeTime += DT;
    if (freezeCd > 0) freezeCd = Math.max(0, freezeCd - DT);
    if (icefireCd > 0) icefireCd = Math.max(0, icefireCd - DT);

    if (loadout.drummer) {
      drumBuff = Math.max(0, drumBuff - DT);
      drumCd -= DT;
      if (drumCd <= 0) {
        drumBuff = BUILD.drummer.rallyDuration + lv * 0.05 + (lv >= 5 ? 0.45 : 0) + (lv >= 10 ? 0.35 : 0);
        drumCd = BUILD.drummer.rallyInterval / (1 + BUILD.drummer.tempoPerLevel * (loadout.drummerLevel || 0));
        if (drumVolley) {
          if (loadout.torch) fireTorchOnce();
          if (loadout.frost) fireFrostOnce();
          if (loadout.arbalest) fireArbalestOnce();
        }
      }
    }

    // 焦油火海真实跳伤（立即首跳，每 burnTick 最多烫 burnTickCap 只，累计 burnTotalCap 人次熄灭）
    for (let i = burnZones.length - 1; i >= 0; i--) {
      const zone = burnZones[i];
      zone.life -= DT;
      zone.tick -= DT;
      if (zone.tick <= 0) {
        zone.tick += BUILD.torch_thrower.burnTick;
        const budget = Math.min(BUILD.torch_thrower.burnTickCap, zone.hitsLeft);
        const hits = living()
          .filter((w) => Math.hypot(w.x - zone.x, w.z - zone.z) <= zone.radius && w.burnDelay <= 0)
          .sort((a, b) => b.z - a.z)
          .slice(0, Math.max(0, budget));
        for (const w of hits) {
          w.burnDelay = BUILD.torch_thrower.burnTick * 0.85;
          deal(w, w.type === 'armor' && !w.crossTimer ? BUILD.torch_thrower.burnDmg * 0.5 : BUILD.torch_thrower.burnDmg, 'torch', { noCascade: true });
        }
        zone.hitsLeft -= hits.length;
      }
      if (zone.life <= 0 || zone.hitsLeft <= 0) burnZones.splice(i, 1);
    }

    for (const w of living()) {
      if (w.slowTimer > 0) w.slowTimer = Math.max(0, w.slowTimer - DT);
      if (w.frozen > 0) w.frozen = Math.max(0, w.frozen - DT);
      if (w.burnDelay > 0) w.burnDelay = Math.max(0, w.burnDelay - DT);

      if (w.recoverTimer > 0) {
        w.recoverTimer = Math.max(0, w.recoverTimer - DT);
        continue;
      }
      if (w.howlTimer > 0) {
        w.howlTimer -= DT;
        if (w.howlTimer <= 0) {
          for (const sx of [-2.8, 2.8]) {
            const rw = makeWolf({ delay: t, x: sx, type: 'straight', speed: 7.0 });
            rw.alive = true;
            list.push(rw);
          }
        }
        continue;
      }
      if (w.frozen > 0) continue;

      const inPool = loadout.frostPool && w.z >= FROST_POOL_MIN_Z && w.z <= FROST_POOL_MAX_Z;
      if (inPool && poolPoison) {
        w.poisonTick -= DT;
        if (w.poisonTick <= 0) {
          w.poisonTick = BUILD.frost_pool.poisonInterval;
          if (deal(w, w.type === 'armor' && !w.crossTimer ? BUILD.frost_pool.poison * 0.5 : BUILD.frost_pool.poison, 'defense', { noCascade: true })) continue;
        }
      }

      if (w.blockTimer > 0) {
        w.blockTimer -= DT;
        if (w.blockTimer <= 0) {
          if (w.type === 'breaker' && barricadeHp > 0) {
            if (barThorns) deal(w, BUILD.spike_barricade.biteThorn, 'defense', { noCascade: true });
            barricadeHp--;
            if (!w.dead && barricadeHp > 0) w.blockTimer = 0.95;
            else if (barricadeHp <= 0) {
              for (const o of living()) {
                if (o.blockTimer > 0) { o.blockTimer = 0; o.passedBarricade = true; }
              }
            }
          } else {
            if (barThorns) deal(w, BUILD.spike_barricade.thorn, 'defense', { noCascade: true });
            w.passedBarricade = true;
          }
        }
        continue;
      }

      const slowMul = (w.slowTimer > 0 || inPool) ? Math.max(0.26, 0.48 - 0.006 * lv) : 1;
      if (w.crossTimer > 0) {
        w.crossTimer = Math.max(0, w.crossTimer - DT * slowMul);
        w.x = w.crossTo + (w.crossFrom - w.crossTo) * w.crossTimer / 2.1;
        w.z += w.speed * slowMul * DT * 0.24;
      } else {
        w.z += w.speed * slowMul * DT;
        if (w.type === 'howler' && !w.howled && w.z >= -18.5) {
          w.howled = true;
          w.howlTimer = 3.5;
          continue;
        }
        if (w.crossPlan.length && w.z >= w.crossPlan[0]) {
          w.crossPlan.shift(); w.crossTimer = 2.1; w.crossFrom = w.x; w.crossTo = w.x <= 0 ? 2.2 : -2.2;
        }
      }

      if (barricadeHp > 0 && !w.passedBarricade && Math.abs(w.x) < 1.95 && w.z >= BARRICADE_Z - 0.85 && w.z < BARRICADE_Z + 0.5) {
        w.z = BARRICADE_Z - 0.85;
        w.blockTimer = w.type === 'breaker' ? 1.55 : 3.1 + lv * 0.06;
      }
      if (w.z >= FENCE_Z) {
        leaked++;
        if (w.type === 'boss') {
          w.z = -10.5;
          w.recoverTimer = 3.0;
          if (leaked >= 3) break;
        } else {
          w.dead = true;
          w.alive = false;
        }
      }
    }

    const drumMul = drumBuff > 0 ? 1.48 + (loadout.drummerLevel || 0) * BUILD.drummer.auraPerLevel + lv * 0.008 : 1;

    if (loadout.torch) {
      torchCd -= DT;
      if (torchCd <= 0 && living().length) {
        fireTorchOnce();
        torchCd = 3 / ((1 + BUILD.torch_thrower.tempoPerLevel * (loadout.torchLevel || 0)) * rallyMul * tempoLvMul * drumMul);
      }
    }

    if (loadout.frost) {
      frostCd -= DT;
      if (frostCd <= 0 && living().length) {
        fireFrostOnce();
        frostCd = 2.0 / (rallyMul * tempoLvMul * drumMul);
      }
    }

    if (loadout.arbalest) {
      bowCd -= DT;
      if (bowCd <= 0 && living().length) {
        fireArbalestOnce();
        bowCd = 2.0 / ((1 + BUILD.arbalest.tempoPerLevel * (loadout.arbalestLevel || 0)) * rallyMul * tempoLvMul * drumMul);
      }
    }

    if (hitRate > 0) {
      if (quiver < quiverMax) {
        quiverRegen += DT;
        const regen = 1.2 / (trainingTempoMul(lv) + 0.15 * (loadout.pouch || 0) + (lv >= 10 ? 0.1 : 0));
        if (quiverRegen >= regen) { quiver++; quiverRegen -= regen; }
      }
      playerCd -= DT;
      while (playerCd <= 0 && quiver > 0) {
        const cur = living();
        if (!cur.length) break;
        const target = cur.find((w) => w.howlTimer > 0) || cur.reduce((a, b) => (a.z > b.z ? a : b));
        if (target.howlTimer > 0) target.howlTimer = 0;
        if (weapon === 'blast') {
          const inRange = cur
            .filter((w) => Math.hypot(w.x - target.x, w.z - target.z) <= 2.4)
            .sort((a, b) => b.z - a.z)
            .slice(0, blastCap);
          for (const w of inRange) {
            const direct = w === target;
            deal(w, (direct ? 1.5 : 1.0) * (w.type === 'armor' && !w.crossTimer ? 0.5 : 1), 'player');
          }
        } else {
          const heavyBonus = weapon === 'lance' && (target.type === 'armor' || target.type === 'boss') ? 1 : 0;
          const rawDmg = (target.type === 'boss' ? 2.4 : 1.6) + heavyBonus;
          const armorMul = target.type === 'armor' ? (target.crossTimer > 0 ? 1.5 : weapon === 'lance' ? 1 : 0.5) : 1;
          deal(target, rawDmg * armorMul, 'player');
        }
        quiver--;
        playerCd += 1 / hitRate;
      }
    }

    t += DT;
  }

  const totalDealt = Object.values(dmgBy).reduce((a, b) => a + b, 0) || 1;
  return {
    leaked, totalHp, activeTime,
    dmgBy,
    torchShare: dmgBy.torch / totalDealt,
  };
}

function findMinHitRate(spawns, loadout, opts = {}) {
  if (simulateWave(spawns, loadout, 0, opts).leaked === 0) return 0;
  let lo = 0, hi = 4.0;
  for (let i = 0; i < 15; i++) {
    const mid = (lo + hi) / 2;
    if (simulateWave(spawns, loadout, mid, opts).leaked === 0) hi = mid;
    else lo = mid;
  }
  return hi;
}

function calcPeak5sHp(spawns) {
  const arrivals = spawns
    .filter((s) => !s.needHook && !s.needClear && (s.speed === undefined || s.speed > 0))
    .map((s) => {
      const st = ENEMY_STATS[s.type] || ENEMY_STATS.straight;
      const dist = FENCE_Z - (typeof s.startZ === 'number' ? s.startZ : SPAWN_Z);
      const arrive = (s.delay || 0) + dist / (s.speed || 6.6);
      return { arrive, hp: s.hp || st.hp };
    })
    .sort((a, b) => a.arrive - b.arrive);
  let best = 0;
  for (let i = 0; i < arrivals.length; i++) {
    let sum = 0;
    for (let j = i; j < arrivals.length && arrivals[j].arrive - arrivals[i].arrive <= 5.0; j++) {
      sum += arrivals[j].hp;
    }
    if (sum > best) best = sum;
  }
  return best;
}

// ==========================================
// 三、输出体检报告
// ==========================================
console.log('=== 表 1：横向统一 U 值标尺校验（10 晶石 = 1U ≈ 0.35 有效 DPS，按档位校验）===');
console.log('卡牌           | 档位          | 售价 | 标尺U | 目标DPS | 估算DPS | 倍率  | 状态   | 备注');
console.log('---------------|---------------|------|-------|---------|---------|-------|--------|-----');
const TIER_BANDS = {
  '基础强化': [0.68, 1.65],
  '部署·普通': [0.80, 1.35],
  '部署·稀有': [0.75, 1.30],
  '防线·普通': [0.70, 1.25],
  '防线·稀有': [0.68, 1.25],
  '部署·传说': [1.05, 1.55],
  '质变进阶': [0.70, 1.35],
  '联动(1.8-2.2U)': [0.65, 1.35],
};
for (const c of CARD_AUDIT) {
  const u = c.cost / 10;
  const target = u * UNIT_DPS;
  const ratio = c.effDps / target;
  const [lo, hi] = TIER_BANDS[c.kind] || [0.70, 1.35];
  const flag = ratio > hi ? '🔴超标' : ratio < lo ? '🔵偏弱' : '🟢合规';
  console.log(
    `${c.name.padEnd(7, '　')} | ${c.kind.padEnd(10, ' ')} | ${String(c.cost).padStart(4)} | ${u.toFixed(1).padStart(5)} | ${target.toFixed(2).padStart(7)} | ${c.effDps.toFixed(2).padStart(7)} | ${ratio.toFixed(2).padStart(5)} | ${flag} | ${c.note}`
  );
}

console.log('\n=== 表 2：主线 10 据点（45 夜）真实武器 R_req 体检表（单位：每秒有效命中几矛）===');
console.log('说明：0 = 该组合在近似条件下可自动守住；4.00 = 已到此模型上限，并非实际要求每秒命中四次。');
console.log('关卡  | 怪数 | 总HP | 5s峰值 | 白板R_req | 常规(主武器)R_req | 破甲对策(贯甲矛/弩) | 状态');
console.log('------|------|------|--------|-----------|-------------------|---------------------|------');

for (const post of OUTPOSTS) {
  post.nights.forEach((night, ni) => {
    const spawns = night.spawns;
    const count = spawns.length;
    const totalHp = spawns.reduce((s, w) => s + (w.hp || (ENEMY_STATS[w.type]?.hp ?? 1)), 0);
    const peak5 = calcPeak5sHp(spawns);

    // 真实局外武器推进：1-5 关普通标枪，6-7 关范围标枪，8-10 关范围标枪（或贯甲矛）
    const weapon = post.id >= 6 ? 'blast' : 'spear';
    const bare = { torch: post.id >= 2 };
    const mid = {
      torch: post.id >= 2,
      barricade: post.id >= 3 && ni >= 1,
      torchLevel: post.id>=2 && ni>=2?Math.min(2,ni-1):0,
      frost: post.id >= 5 && ni >= 1,
      arbalest: post.id >= 8 && ni >= 2,
      frostPool: post.id >= 10 && ni >= 2,
    };

    const rBare = findMinHitRate(spawns, bare, { weapon });
    const rMid = findMinHitRate(spawns, mid, { weapon });
    const rRebal = findMinHitRate(spawns, post.id>=8?{...mid,arbalest:true}:mid, { weapon:post.id>=8?'lance':weapon });
    const softCap = weapon === 'blast' ? 0.8 : 0.6;
    const flag = rMid === 0 ? '⚪自动过' : rMid>=4 ? '🔴超模型' : rMid > 1.2 ? '🔴高压' : rMid > softCap ? '🟡紧张' : '🟢平滑';
    console.log(
      `${post.id}-${ni + 1}`.padEnd(5) +
      ` | ${String(count).padStart(4)} | ${String(totalHp).padStart(4)} | ${String(peak5).padStart(6)} | ${rBare.toFixed(2).padStart(9)} | ${rMid.toFixed(2).padStart(17)} | ${rRebal.toFixed(2).padStart(19)} | ${flag}`
    );
  });
}

console.log('\n=== 表 3：挑战模式三大主题 × 10 关（基线近似，范围标枪 R_req）===');
for (const mod of CHALLENGE_MODIFIERS) {
  console.log(`\n--- 主题：${mod.name}（${mod.desc}）---`);
  console.log('关数 | 怪数 | 总HP | 5s峰值 | 常规范围矛(R_req) | 专精同伴阵容(R_req)');
  console.log('-----|------|------|--------|-----------------|--------------------');
  const stages = createChallengeStages(mod);
  stages.forEach((st, idx) => {
    const n = idx + 1;
    const spawns = st.spawns;
    const totalHp = spawns.reduce((s, w) => s + (w.type === 'boss' ? (w.hp || ENEMY_STATS.boss.hp) : (ENEMY_STATS[w.type]?.hp ?? 1)), 0);
    const peak5 = calcPeak5sHp(spawns);
    const mid = {
      torch: true,
      barricade: n >= 2,
      torchLevel:n>=3?Math.min(2,Math.floor((n-1)/2)):0,
      frost: n >= 4,
      arbalest: n >= 6,
      frostPool: n >= 7,
    };
    const maxAuto = {
      torch: true,
      barricade: n >= 2,
      torchLevel:n>=3?2:n>=2?1:0,
      frost: n >= 2,
      arbalest: n >= 4,
      frostPool: n >= 5,
      drummer: n >= 6,
      warRally: Math.max(0, n - 7),
    };
    const rMid = findMinHitRate(spawns, mid, { weapon: 'blast', aoeCap: 3 });
    const rMax = findMinHitRate(spawns, maxAuto, { weapon: 'blast', aoeCap: 3 });
    console.log(
      `C-${String(n).padEnd(2)} | ${String(spawns.length).padStart(4)} | ${String(totalHp).padStart(4)} | ${String(peak5).padStart(6)} | ${rMid.toFixed(2).padStart(15)} | ${rMax.toFixed(2).padStart(18)}`
    );
  });
}

console.log('\n=== 表 4：营地经济与抽卡（固定种子，有限次刷新）===');
console.log('模型：按编排晶石期望的 85% 入账；不假设完美拾取、无伤或开局顶级操练。');
function seedRandom(seed) {
  return () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
}
const skirmish=OUTPOSTS[8].nights.slice(0,-1);
const challenge=createChallengeStages(CHALLENGE_MODIFIERS[1]).slice(0,-1);
function expectedGround(wave) {
  const tuning=wave.crystalDrop;
  return tuning ? wave.spawns.reduce((sum,s)=>sum+(ENEMY_STATS[s.type]?.crystalChance || 0)*tuning.chanceScale*tuning.meanValue,0) : 8;
}
function plansFor(strategy) {
  if (strategy==='火把专精') return {party:['torch_thrower','frost_hunter','arbalest','collector'],plans:['spike_barricade','frost_pool','flame_gate'],focus:'torch_thrower'};
  if (strategy==='经济转火') return {party:['collector','torch_thrower','frost_hunter','crow_scout'],plans:['spike_barricade','flame_gate','frost_pool'],focus:'collector'};
  if (strategy==='双防线') return {party:['frost_hunter','torch_thrower','drummer','arbalest'],plans:['frost_pool','flame_gate','spike_barricade'],focus:'frost_pool'};
  return {party:['arbalest','frost_hunter','drummer','torch_thrower'],plans:['spike_barricade','frost_pool','snare_traps'],focus:'spear'};
}
function playShops(waves,strategy,seed) {
  const {party,plans,focus}=plansFor(strategy), rng=seedRandom(seed);
  const owned={[party[0]]:1,[plans[0]]:1}, choices={};
  let balance=0,total=0,buys=0,refreshes=0,ascendedAt=0,links=0;
  for (const [index,wave] of waves.entries()) {
    const nightInterest=campInterestForBalance(balance);
    balance+=Math.round(expectedGround(wave)*.85);
    const salary=NIGHT_SALARY+nightInterest
      +(owned.collector?BUILD.collector.income+BUILD.collector.perLevel*(owned.collector_training||0):0);
    total+=salary+Math.round(expectedGround(wave)*.85);
    balance+=salary;
    const candidates=()=>campCandidates({owned,choices,party,plans,allowAdvanced:true,late:waves.length>4&&index>=7});
    let previous=[];
    for (let reroll=0;reroll<2;reroll++) {
      const ids=rollCampCards(candidates(),{firstVisits:index<2,previous,owned,rng});
      const priority=(c)=>c.unit===focus&&c.kind==='evolution'?110:c.unit===focus&&c.kind==='basic'?90:
        c.kind==='synergy'?65:c.kind==='evolution'?52:c.kind==='deploy'?47:c.kind==='basic'?28:11;
      let boughtFocus=false, bought=0;
      for (const card of ids.map(id=>CAMP_CARDS.get(id)).sort((a,b)=>priority(b)-priority(a))) {
        const main=card.unit===focus && ['basic','evolution'].includes(card.kind);
        if (balance<card.cost || (!main && (bought>0 || (!choices[focus] && index<3 && balance-card.cost<8)))) continue;
        balance-=card.cost; buys++; bought++;
        boughtFocus ||= main;
        owned[card.id]=(owned[card.id]||0)+1;
        if (card.kind==='evolution') {
          choices[card.unit]=card.choices[0].id;
          if (card.unit===focus && !ascendedAt) ascendedAt=index+1;
        }
        if (card.kind==='synergy') links++;
      }
      const stillOpen=candidates().some(c=>!ids.includes(c.id) && c.unit===focus && ['basic','evolution'].includes(c.kind));
      if (reroll || boughtFocus || choices[focus] || balance<=SHOP_REFRESH_BASE+8 || !stillOpen) break;
      balance-=SHOP_REFRESH_BASE; refreshes++; previous=ids;
    }
  }
  return {total,buys,refreshes,ascendedAt,links};
}
for (const [name,waves] of [['山口双塔',skirmish],['星辉岛·铁甲',challenge]]) {
  for (const strategy of ['手投贯穿','火把专精','双防线','经济转火']) {
    const samples=Array.from({length:800},(_,i)=>playShops(waves,strategy,(i+31)*917213));
    const mean=key=>(samples.reduce((sum,row)=>sum+row[key],0)/samples.length).toFixed(1);
    const pct=key=>Math.round(samples.filter(row=>row[key]>0).length/samples.length*100)+'%';
    console.log([name,strategy,'晶石 '+mean('total'),'购入 '+mean('buys'),'刷新 '+mean('refreshes'),
      '主线质变 '+pct('ascendedAt'),'至少一张联动 '+pct('links')].join(' | '));
  }
}
console.log('\n=== 表 5：星辉岛 3 阶双峰节奏 & 跨阶单调性硬检查（横向 1<2<3 + 纵向除C-5峰外严格递增）+ C-10 挂机体检 ===');
const tierStages = CHALLENGE_MODIFIERS.map((m) => createChallengeStages(m));
const waveHp = (spawns) => spawns.reduce((s, w) => s + (w.hp || (ENEMY_STATS[w.type]?.hp ?? 1)), 0);
console.log('关数 | 1阶(怪/HP) | 2阶(怪/HP) | 3阶(怪/HP) | 横向(1<2<3) | 纵向节奏');
let prevBase = [0, 0, 0];
for (let i = 0; i < 10; i++) {
  const a = tierStages[0][i].spawns, b = tierStages[1][i].spawns, c = tierStages[2][i].spawns;
  const ha = waveHp(a), hb = waveHp(b), hc = waveHp(c);
  const rowOk = ha < hb && hb < hc;
  const isMidPeak = i === 4;
  const colOk = ha > prevBase[0] && hb > prevBase[1] && hc > prevBase[2];
  const note = i === 0 ? '起手夜'
    : isMidPeak ? `中场狼王峰(+${ha - prevBase[0]}/+${hb - prevBase[1]}/+${hc - prevBase[2]})`
    : i === 5 ? `战后回气(高于C-4:+${ha - prevBase[0]}/+${hb - prevBase[1]}/+${hc - prevBase[2]})`
    : `+${ha - prevBase[0]}/+${hb - prevBase[1]}/+${hc - prevBase[2]}`;
  if (!isMidPeak) prevBase = [ha, hb, hc];
  console.log(`C-${String(i + 1).padEnd(2)} | ${(a.length + '/' + ha).padEnd(10)} | ${(b.length + '/' + hb).padEnd(10)} | ${(c.length + '/' + hc).padEnd(10)} | ${(rowOk ? '🟢递增' : '🔴倒挂!').padEnd(9)} | ${colOk ? '🟢' : '🔴'}${note}`);
}
console.log('\n--- C-10 真实战斗挂机 & 质变体检（Lv.0 白板 · 0 手操 hitRate=0）---');
console.log('说明：不靠静态拍脑袋公式，直接用 simulateWave(hitRate=0, itemLevel=0) 检测白板能否挂机躺平及火把伤害占比。');
console.log('挑战阶 C-10         | 无质变漏怪 | 仅焦油火海漏怪 | 火海+常规同伴漏怪 | 火海+完整联动漏怪 | 火把伤占比 | 真实诊断');
console.log('--------------------|------------|----------------|-------------------|-------------------|------------|----------');
for (const mod of CHALLENGE_MODIFIERS) {
  const c10 = createChallengeStages(mod)[9].spawns;
  const noEvo = { torch: true, torchLevel: 2, frost: true, arbalest: true, barricade: true, frostPool: true };
  const tarOnly = { ...noEvo, torchEvo: 'tar' };
  const tarMid = { ...tarOnly, frostLevel: 2, frostEvo: 'brittle', arbalestLevel: 1, drummer: true, drummerEvo: 'fury' };
  const tarFull = { ...tarMid, arbalestEvo: 'shatter', icefire: true };
  const r0 = simulateWave(c10, noEvo, 0, { itemLevel: 0 });
  const r1 = simulateWave(c10, tarOnly, 0, { itemLevel: 0 });
  const r2 = simulateWave(c10, tarMid, 0, { itemLevel: 0 });
  const r3 = simulateWave(c10, tarFull, 0, { itemLevel: 0 });
  const verdict = r1.leaked < 3 ? `🔴焦油火海单核挂机通关(剩${3-r1.leaked}心)`
    : r2.leaked < 3 ? `🔴Lv.0常规质变挂机通关(剩${3-r2.leaked}心)`
    : r3.leaked < 3 ? `🔴满联动Lv.0挂机通关(剩${3-r3.leaked}心)`
    : '🟢必须手操或升级';
  console.log(
    `${mod.name.padEnd(11, '　')} | ${String(r0.leaked).padStart(8)}只 | ${String(r1.leaked).padStart(12)}只 | ${String(r2.leaked).padStart(15)}只 | ${String(r3.leaked).padStart(15)}只 | ${(r2.torchShare * 100).toFixed(0).padStart(9)}% | ${verdict}`
  );
}

console.log('\n=== 表 6：真实仿真反推「正常手操（0.5矛/秒）」下各阶所需永久等级（无静态拍脑袋公式）===');
for (const mod of CHALLENGE_MODIFIERS) {
  const c10 = createChallengeStages(mod)[9].spawns;
  const tarMid = { torch: true, torchLevel: 2, torchEvo: 'tar', frost: true, frostLevel: 2, frostEvo: 'brittle', arbalest: true, arbalestLevel: 1, barricade: true, frostPool: true, drummer: true, drummerEvo: 'fury' };
  const noTar = { ...tarMid, torchEvo: '' };
  let needLvNoTar = '20+';
  let needLvTar = '20+';
  for (let lv = 0; lv <= 20; lv++) {
    if (needLvNoTar === '20+' && simulateWave(c10, noTar, 0.5, { weapon: 'blast', itemLevel: lv }).leaked === 0) needLvNoTar = `Lv.${lv}`;
    if (needLvTar === '20+' && simulateWave(c10, tarMid, 0.5, { weapon: 'blast', itemLevel: lv }).leaked === 0) needLvTar = `Lv.${lv}`;
  }
  console.log(`${mod.name.padEnd(11, '　')} | 无火海+0.5矛/s 需 ${needLvNoTar.padEnd(5)} | 有焦油火海+0.5矛/s 需 ${needLvTar.padEnd(5)}`);
}
console.log('注：所有结论均由 0.1s 真实战斗仿真产出，直接暴露挂机躺平与单卡占比失衡。');

console.log('\n=== 表 7：星辉岛 3 阶整局 10 关蒙特卡洛通关率仿真（120 局真实串联：抽卡+运营+3心跨关+战斗）===');
function ownedToLoadout(owned, choices, embers) {
  return {
    torch: Boolean(owned.torch_thrower),
    torchLevel: owned.torch_thrower_training || 0,
    torchEvo: choices.torch_thrower || '',
    frost: Boolean(owned.frost_hunter),
    frostLevel: owned.frost_hunter_training || 0,
    frostEvo: choices.frost_hunter || '',
    arbalest: Boolean(owned.arbalest),
    arbalestLevel: owned.arbalest_training || 0,
    arbalestEvo: choices.arbalest || '',
    drummer: Boolean(owned.drummer),
    drummerLevel: owned.drummer_training || 0,
    drummerEvo: choices.drummer || '',
    barricade: Boolean(owned.spike_barricade),
    barricadeEvo: choices.spike_barricade || '',
    frostPool: Boolean(owned.frost_pool),
    frostPoolEvo: choices.frost_pool || '',
    icefire: Boolean(owned.icefire),
    defenseResonance: Boolean(owned.defense_resonance),
    crystalWar: Boolean(owned.crystal_war),
    pouch: owned.spear_pouch || 0,
    warRally: owned.war_rally || 0,
    embersHeld: embers,
  };
}
function simulateFullChallengeRun(stages, { itemLevel = 0, hitRate = 0.5, preset = 'aoe', seed = 1 }) {
  const rng = seedRandom(seed);
  const weapon = preset === 'single' ? 'lance' : 'blast';
  const party = preset === 'single'
    ? ['arbalest', 'frost_hunter', 'drummer', 'collector']
    : ['torch_thrower', 'frost_hunter', 'drummer', 'collector'];
  const plans = preset === 'single'
    ? ['spike_barricade', 'frost_pool', 'snare_traps']
    : ['spike_barricade', 'frost_pool', 'flame_gate'];
  const owned = { [party[0]]: 1, [plans[0]]: 1 };
  const choices = {};
  let hp = 3, embers = 0, healBuys = 0, cleared = 0;
  for (let i = 0; i < stages.length; i++) {
    const wave = stages[i];
    const startEmbers = embers;
    const res = simulateWave(wave.spawns, ownedToLoadout(owned, choices, embers), hitRate, { weapon, itemLevel });
    hp -= res.leaked;
    if (hp <= 0) return { won: false, cleared, evoCount: Object.keys(choices).length };
    cleared++;
    if (i === stages.length - 1) return { won: true, cleared, evoCount: Object.keys(choices).length };

    const ground = Math.round(expectedGround(wave) * (0.75 + rng() * 0.25));
    const interest = campInterestForBalance(startEmbers);
    embers += ground + NIGHT_SALARY + interest;

    while (hp < 3) {
      const healCost = 10 + healBuys * 5;
      if (embers >= healCost && (hp === 1 || (hp === 2 && i >= 5))) {
        embers -= healCost;
        healBuys++;
        hp++;
      } else break;
    }

    const candidates = () => campCandidates({ owned, choices, party, plans, allowAdvanced: true, late: i >= 7 });
    let previous = [];
    let refreshCost = SHOP_REFRESH_BASE;
    for (let r = 0; r < 2; r++) {
      const ids = rollCampCards(candidates(), { firstVisits: i < 2, previous, owned, rng });
      const prio = (c) => c.kind === 'synergy' ? 120 : c.kind === 'evolution' ? 105 : c.kind === 'deploy' ? 75 : c.kind === 'basic' ? 60 : 20;
      let bought = 0;
      for (const card of ids.map((id) => CAMP_CARDS.get(id)).sort((a, b) => prio(b) - prio(a))) {
        if (embers < card.cost) continue;
        embers -= card.cost;
        owned[card.id] = (owned[card.id] || 0) + 1;
        bought++;
        if (card.kind === 'evolution') {
          const pref = card.unit === 'torch_thrower' ? 'tar'
            : card.unit === 'frost_hunter' ? 'brittle'
            : card.unit === 'drummer' ? (preset === 'single' ? 'volley' : 'fury')
            : card.unit === 'arbalest' ? (preset === 'single' ? 'line' : 'shatter')
            : card.choices[0].id;
          choices[card.unit] = card.choices.some((x) => x.id === pref) ? pref : card.choices[0].id;
        }
      }
      if (r > 0 || bought > 0 || embers < refreshCost + 20) break;
      embers -= refreshCost;
      refreshCost += 2;
      previous = ids;
    }
  }
  return { won: true, cleared, evoCount: Object.keys(choices).length };
}
console.log('关卡 / 挑战阶       | 阵容     | Lv.0 0手操 | Lv.0 正常手操 | Lv.10 正常手操 | Lv.20 正常手操 | 均关(Lv.0/20)');
console.log('--------------------|----------|------------|---------------|----------------|----------------|--------------');
for (const [label, stages] of [['主线10 · 狼王巢口', OUTPOSTS[9].nights], ...CHALLENGE_MODIFIERS.map((m) => [m.name, createChallengeStages(m)])]) {
  for (const [pName, preset] of [['火海群攻', 'aoe'], ['破甲单体', 'single']]) {
    const runBatch = (itemLevel, hitRate) => {
      const N = 100;
      let wins = 0, sumClear = 0;
      for (let k = 0; k < N; k++) {
        const r = simulateFullChallengeRun(stages, { itemLevel, hitRate, preset, seed: (k + 17) * 2654435761 });
        if (r.won) wins++;
        sumClear += r.cleared;
      }
      return { rate: Math.round((wins / N) * 100) + '%', avg: (sumClear / N).toFixed(1) };
    };
    const a = runBatch(0, 0);
    const b = runBatch(0, 0.5);
    const c = runBatch(10, 0.5);
    const d = runBatch(20, 0.5);
    console.log(
      `${label.padEnd(11, '　')} | ${pName} | ${a.rate.padStart(10)} | ${b.rate.padStart(13)} | ${c.rate.padStart(14)} | ${d.rate.padStart(14)} | ${b.avg} / ${d.avg}`
    );
  }
}
