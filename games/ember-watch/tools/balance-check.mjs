/**
 * 微光守望 · 只读数值体检脚本（基于 1U 战力标尺 + 0.1s 离散时间步模拟）
 * 用法：node games/ember-watch/tools/balance-check.mjs
 */
import {
  OUTPOSTS,
  ENEMY_STATS,
  CHALLENGE_MODIFIERS,
  createChallengeStages,
  NIGHT_SALARY, INTEREST_STEP, INTEREST_MAX, INTEREST_PER_STEP, SHOP_REFRESH_BASE,
} from '../src/campaign.js';
import {BUILD,CAMP_CARDS,campCandidates,rollCampCards} from '../src/roguelike.js';
import {TRAINING_PRICES, trainingPower, trainingCostTo} from '../src/item-training.js';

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
  ['defense_resonance','联动(1.8-2.2U)',.68,'双防线受控目标增伤'],
  ['crystal_war','联动(1.8-2.2U)',.74,'留晶石全队增伤'],
].map(([id,kind,effDps,note])=>({...CAMP_CARDS.get(id),kind,effDps,note}));

// ==========================================
// 二、0.1s 离散时间步波次仿真器（按真实武器与有效命中频率 R = 每秒命中几矛）
// ==========================================
function simulateWave(spawns, loadout, hitRate, opts = {}) {
  const { aoeCap = Infinity, weapon = 'spear' } = opts;
  const list = spawns
    .filter((s) => !s.needHook && !s.needClear && (s.speed === undefined || s.speed > 0))
    .map((s, idx) => {
      const st = ENEMY_STATS[s.type] || ENEMY_STATS.straight;
      const baseHp = s.hp || st.hp;
      return {
        id: idx,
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
        crossPlan:s.type==='armor'?(s.crosses===0?[]:s.crosses>=2?[-21,-11]:[-15]):[],
        crossTimer:0, crossFrom:0, crossTo:0,
      };
    });

  let barricadeHp = loadout.barricade ? 3 : 0;
  let torchCd = loadout.torch ? 1.2 : Infinity;
  let frostCd = loadout.frost ? 1.0 : Infinity;
  let bowCd = loadout.arbalest ? 1.1 : Infinity;
  let drumCd = loadout.drummer ? 2.0 : Infinity;
  let drumBuff = 0;
  let playerCd = hitRate > 0 ? 0.4 : Infinity;
  // 模拟真实箭袋（基础 3 支，每 1.35s 回 1 支），防止脚本靠无限瞬发掩盖瞬间冲脸
  const quiverMax = 3 + (loadout.pouch || 0);
  let quiver = quiverMax;
  let quiverRegen = 0;

  let t = 0;
  let leaked = 0;
  let activeTime = 0;
  let aoeDamage = 0;
  let singleDamage = 0;
  let playerDamage = 0;
  const totalHp = list.reduce((s, w) => s + w.maxHp, 0);

  const rallyMul = 1 + 0.1 * (loadout.warRally || 0);
  const torchRadius = 2.1 + BUILD.torch_thrower.rangePerLevel * (loadout.torchLevel || 0);
  const torchCap = (Number.isFinite(aoeCap) ? aoeCap : 3) + Number(loadout.torchLevel===2);
  const blastCap = 4;
  const arbalestBaseDmg = 1.0;
  const arbalestArmorDmg = 2.0;

  while (t < 120) {
    for (const w of list) {
      if (!w.alive && !w.dead && t >= w.delay) w.alive = true;
    }
    const active = list.filter((w) => w.alive && !w.dead);
    if (!active.length) {
      if (list.every((w) => w.dead)) break;
      t += DT;
      continue;
    }

    activeTime += DT;

    if (loadout.drummer) {
      drumBuff = Math.max(0, drumBuff - DT);
      drumCd -= DT;
      if (drumCd <= 0) {
        drumBuff = 2.8;
        drumCd = 5.0;
      }
    }

    for (const w of active) {
      if (w.slowTimer > 0) w.slowTimer = Math.max(0, w.slowTimer - DT);
      if (w.blockTimer > 0) {
        w.blockTimer -= DT;
        if (w.blockTimer <= 0) {
          if (w.type === 'breaker' && barricadeHp > 0) {
            barricadeHp--;
            if (barricadeHp > 0) w.blockTimer = 1.55;
            else {
              for (const o of active) {
                if (o.blockTimer > 0) { o.blockTimer = 0; o.passedBarricade = true; }
              }
            }
          } else {
            w.passedBarricade = true;
          }
        }
        continue;
      }

      const inPool = loadout.frostPool && w.z >= FROST_POOL_MIN_Z && w.z <= FROST_POOL_MAX_Z;
      const slowMul = (w.slowTimer > 0 || inPool) ? 0.48 : 1;
      if (w.crossTimer>0) {
        w.crossTimer=Math.max(0,w.crossTimer-DT*slowMul);
        w.x=w.crossTo+(w.crossFrom-w.crossTo)*w.crossTimer/2.1;
        w.z+=w.speed*slowMul*DT*.24;
      } else {
        w.z+=w.speed*slowMul*DT;
        if (w.crossPlan.length && w.z>=w.crossPlan[0]) {
          w.crossPlan.shift(); w.crossTimer=2.1; w.crossFrom=w.x; w.crossTo=w.x<=0?2.2:-2.2;
        }
      }

      if (barricadeHp > 0 && !w.passedBarricade && Math.abs(w.x) < 1.95 && w.z >= BARRICADE_Z - 0.85 && w.z < BARRICADE_Z + 0.5) {
        w.z = BARRICADE_Z - 0.85;
        w.blockTimer = w.type === 'breaker' ? 1.55 : 3.1;
      }
      if (w.z >= FENCE_Z) {
        w.dead = true;
        w.alive = false;
        leaked++;
      }
    }

    const living = () => list.filter((w) => w.alive && !w.dead);
    const deal = (w, dmg, bucket) => {
      const actual = Math.min(w.hp, dmg);
      w.hp -= dmg;
      if (bucket === 'aoe') aoeDamage += actual;
      else if (bucket === 'single') singleDamage += actual;
      else playerDamage += actual;
      if (w.hp <= 0) { w.dead = true; w.alive = false; }
    };

    if (loadout.torch) {
      torchCd -= DT;
      const cur = living();
      if (torchCd <= 0 && cur.length) {
        const lead = cur.reduce((a, b) => (a.z > b.z ? a : b));
        const inRange = cur
          .filter((w) => {
            // 高速快狼在火把飞行途中常跑出爆炸边缘，有效命中半径按 0.72 折算
            const effR = w.speed >= 8.0 && w.slowTimer <= 0 ? torchRadius * 0.72 : torchRadius;
            return Math.hypot(w.x - lead.x, w.z - lead.z) <= effR;
          })
          .sort((a, b) => b.z - a.z)
          .slice(0, torchCap);
        for (const w of inRange) {
          deal(w,w.type==='armor' && !w.crossTimer?0.5:1,'aoe');
        }
        torchCd = 3 / ((1 + BUILD.torch_thrower.tempoPerLevel * (loadout.torchLevel || 0)) * rallyMul * (drumBuff>0?1.48:1));
      }
    }

    if (loadout.frost) {
      frostCd -= DT;
      const cur = living();
      if (frostCd <= 0 && cur.length) {
        const unslowed = cur.filter((w) => w.slowTimer <= 0.15);
        const lead = (unslowed.length ? unslowed : cur).reduce((a, b) => (a.z > b.z ? a : b));
        lead.slowTimer = Math.max(lead.slowTimer, 3.6);
        let splashed = 0;
        for (const near of cur) {
          if (near === lead || splashed >= 2) continue;
          if (Math.hypot(near.x - lead.x, near.z - lead.z) <= 1.6) {
            near.slowTimer = Math.max(near.slowTimer, 3.0);
            splashed++;
          }
        }
        deal(lead,lead.type==='armor'?(lead.crossTimer>0?1.5:.5):1,'single');
        frostCd = (drumBuff > 0 ? 1.25 : 2.0) / rallyMul;
      }
    }

    if (loadout.arbalest) {
      bowCd -= DT;
      const cur = living();
      if (bowCd <= 0 && cur.length) {
        const target = cur.find((w) => w.type === 'armor') || cur.reduce((a, b) => (a.z > b.z ? a : b));
        deal(target, target.type === 'armor' ? arbalestArmorDmg : arbalestBaseDmg, 'single');
        bowCd = (drumBuff > 0 ? 1.3 : 2.0) / rallyMul;
      }
    }

    // 玩家按真实武器机制离散命中（hitRate = 每秒有效命中几矛，受箭袋与回矛约束）
    if (hitRate > 0) {
      if (quiver < quiverMax) {
        quiverRegen += DT;
        if (quiverRegen >= 1.25) { quiver++; quiverRegen -= 1.25; }
      }
      playerCd -= DT;
      while (playerCd <= 0 && quiver > 0) {
        const cur = living();
        if (!cur.length) break;
        const target = cur.reduce((a, b) => (a.z > b.z ? a : b));
        if (weapon === 'blast') {
          // 范围标枪：平投半径 2.4m，最多 4 只活怪各受 1 伤（披甲正面 0.5）
          const inRange = cur
            .filter((w) => Math.hypot(w.x - target.x, w.z - target.z) <= 2.4)
            .sort((a, b) => b.z - a.z)
            .slice(0, blastCap);
          for (const w of inRange) {
            deal(w,w.type==='armor' && !w.crossTimer?0.5:1,'player');
          }
        } else {
          // 普通标枪 / 贯甲矛：按统一公式估算（均伤约 1.6，打披甲正面普通 0.75、贯甲 1.5）
          const rawDmg = target.type === 'boss' ? 2.4 : 1.6;
          const armorMul=target.type==='armor'?(target.crossTimer>0?1.5:weapon==='lance'?1:.5):1;
          deal(target, rawDmg * armorMul, 'player');
        }
        quiver--;
        playerCd += 1 / hitRate;
      }
    }

    t += DT;
  }

  return { leaked, totalHp, activeTime, aoeDamage, singleDamage, playerDamage };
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
console.log('=== 表 1：横向统一 U 值标尺校验（8 晶石 = 1U ≈ 0.35 有效 DPS，按档位校验）===');
console.log('卡牌           | 档位          | 售价 | 标尺U | 目标DPS | 估算DPS | 倍率  | 状态   | 备注');
console.log('---------------|---------------|------|-------|---------|---------|-------|--------|-----');
const TIER_BANDS = {
  '基础强化': [0.68, 1.25],
  '部署·普通': [0.95, 1.55],
  '部署·稀有': [0.95, 1.50],
  '防线·普通': [0.95, 1.35],
  '防线·稀有': [0.95, 1.35],
  '部署·传说': [1.30, 1.85],
  '质变进阶': [1.05, 1.60],
  '联动(1.8-2.2U)': [1.20, 1.85],
};
for (const c of CARD_AUDIT) {
  const u = c.cost / 8;
  const target = u * UNIT_DPS;
  const ratio = c.effDps / target;
  const [lo, hi] = TIER_BANDS[c.kind] || [0.75, 1.35];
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
    balance+=Math.round(expectedGround(wave)*.85);
    const salary=NIGHT_SALARY+Math.min(INTEREST_MAX,Math.floor(balance/INTEREST_STEP)*INTEREST_PER_STEP)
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
console.log('\n=== 表 5：纵向闭环校验（局外金币 → 4件主力平均等级 → 供给战力 P_supply vs 阶数需求 P_req）===');
let mainlineGold = 0;
for (const op of OUTPOSTS) {
  const k = op.nights.reduce((s, n) => s + n.spawns.length, 0);
  const n = op.nights.length;
  mainlineGold += k + 2 * n + 5 + (op.id - 1) * 3 + (5 + (op.id - 1) * 2) + 15;
}
function avgLevelForGold(gold, slots = 4) {
  let lv = 0;
  while (lv < TRAINING_PRICES.length && trainingCostTo(lv + 1) * slots <= gold) lv++;
  return lv;
}
console.log(`主线 1~10 首通+满星总金币: ${mainlineGold}（4件主力平均可达 Lv.${avgLevelForGold(mainlineGold)}）`);
console.log('挑战阶              | 怪血倍率 | C-10总HP | 首通金币 | 重复金币 | 累计金币(首通+1刷) | 4主力Lv | 供给战力 | 阶数需求 | 比值  | 结论');
console.log('--------------------|----------|----------|----------|----------|--------------------|---------|----------|----------|-------|------');
let cumGold = mainlineGold;
const baseC10Hp = createChallengeStages(CHALLENGE_MODIFIERS[0])[9].spawns.reduce((s, w) => s + (w.hp || (ENEMY_STATS[w.type]?.hp ?? 1)), 0);
for (const mod of CHALLENGE_MODIFIERS) {
  const stages = createChallengeStages(mod);
  const totalKills = stages.reduce((s, n) => s + n.spawns.length, 0);
  const c10Hp = stages[9].spawns.reduce((s, w) => s + (w.hp || (ENEMY_STATS[w.type]?.hp ?? 1)), 0);
  const repeatGold = totalKills + mod.goldPerNight * 10;
  const firstGold = repeatGold + mod.firstGold;
  const avgLv = avgLevelForGold(cumGold, 4);
  const pSupply = trainingPower(avgLv);
  // 需求战力按该阶 C-10 总血量相对 1 阶基线 + 移速压迫折算（假设成型质变联动提供额外 1.45x 基础容错）
  const pReq = (c10Hp / baseC10Hp) * (mod.speedMul || 1) * 0.68;
  const ratio = pSupply / pReq;
  const verdict = ratio < 0.78 ? '🔴偏难' : ratio > 1.28 ? '🔵偏松' : '🟢阶梯合理';
  console.log(
    `${mod.name.padEnd(11, '　')} | ×${mod.hpMul.toFixed(1).padStart(5)} | ${c10Hp.toFixed(0).padStart(8)} | ${String(firstGold).padStart(8)} | ${String(repeatGold).padStart(8)} | ${String(cumGold).padStart(18)} | Lv.${String(avgLv).padStart(2)}  | ${pSupply.toFixed(2).padStart(8)} | ${pReq.toFixed(2).padStart(8)} | ${ratio.toFixed(2).padStart(5)} | ${verdict}`
  );
  cumGold += firstGold + repeatGold;
}
console.log('注：波次表为无操作误差的近似压强，不包含所有质变连锁；表 5 衡量「上一阶首通+1次复刷」的金币能否平滑支撑进入下一阶。');
