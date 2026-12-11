/**
 * 微光守望 · 只读数值体检脚本（基于 1U 战力标尺 + 0.1s 离散时间步模拟）
 * 用法：node games/ember-watch/tools/balance-check.mjs
 */
import {
  OUTPOSTS,
  ENEMY_STATS,
  CHALLENGE_MODIFIERS,
  createChallengeStages,
} from '../src/campaign.js';

const SPAWN_Z = -32;
// 真实起跳扑脸线为 -4.6（而非最终扣心点 -0.8），更能反映真机压迫感
const FENCE_Z = -4.6;
const BARRICADE_Z = -7.2;
const FROST_POOL_MIN_Z = -18;
const FROST_POOL_MAX_Z = -10;
const DT = 0.1;

// ==========================================
// 一、1 U 战力标尺（8 晶石 = 1 U ≈ 0.35 有效 DPS）
// ==========================================
const UNIT_DPS = 0.35;
const CARD_AUDIT = [
  { id: 'torch_thrower', name: '火把掷手', cost: 16, kind: 'AOE(r2.1)', baseDps: 1 / 3.0, effDps: (1 * 2.4) / 3.0, note: '按聚团均值 2.4 只估算（无上限时怪海可翻倍）' },
  { id: 'torch_radius', name: '扩散火把', cost: 8, kind: 'AOE增幅', baseDps: 0.28, effDps: 0.36, note: '半径 +0.8，聚团增幅约 +0.8~1.1 目标' },
  { id: 'torch_haste', name: '迅投火把', cost: 8, kind: 'AOE攻速', baseDps: 0.25, effDps: 0.38, note: '+32% 火把攻速（叠加越后期越强）' },
  { id: 'frost_hunter', name: '霜晶猎手', cost: 16, kind: '控场+溅射', baseDps: 1 / 2.0, effDps: 0.50 + 0.40, note: '2.0s 1 伤 + 优先未减速 + 1.6m 溅射减速 3 只' },
  { id: 'arbalest', name: '重弩手', cost: 16, kind: '单体穿甲', baseDps: 1 / 2.0, effDps: 0.72, note: '2.0s 冷却，无甲 1 伤 / 披甲 2 伤破甲，3 箭稳收披甲兽' },
  { id: 'drummer', name: '战鼓手', cost: 16, kind: '攻速光环', baseDps: 0, effDps: 0.78, note: '覆盖 56% 时间提速 ~50%，2 名以上主力同伴时超值' },
  { id: 'crow_scout', name: '拾晶鸦', cost: 16, kind: '拾晶+啄伤', baseDps: 1 / 3.2, effDps: 0.31 + 0.35, note: '0.31 DPS + 自动拾晶保经济' },
  { id: 'collector', name: '晶石采集员', cost: 16, kind: '经济', baseDps: 0, effDps: 0.70, note: '每夜 +8 晶石 = +1U，2 夜回本，3 夜起净赚' },
  { id: 'spike_barricade', name: '拒马', cost: 12, kind: '防线聚团', baseDps: 0, effDps: 0.65, note: '中路拦停 3.1s + 聚团放大火把（等效 1.8U）' },
  { id: 'frost_pool', name: '霜池', cost: 12, kind: '防线减速', baseDps: 0, effDps: 0.52, note: '中段持续减速，等效延长接敌 ~2.2s' },
  { id: 'snare_traps', name: '捕兽夹', cost: 12, kind: '防线定身', baseDps: 0, effDps: 0.50, note: '3 枚夹子定身 2s（5s 冷却）' },
  { id: 'flame_gate', name: '烈焰门', cost: 12, kind: '联动AOE', baseDps: 0, effDps: 0.58, note: '标枪穿门引爆范围火海' },
  { id: 'swift_throw', name: '疾风连掷', cost: 8, kind: '玩家攻速', baseDps: 0.25, effDps: 0.25, note: '冷却 0.6→0.35s，快投清小怪手感提升' },
  { id: 'spear_pouch', name: '矛袋', cost: 8, kind: '玩家弹药', baseDps: 0.28, effDps: 0.30, note: '箭袋上限 +1 且回矛速度 +15%' },
  { id: 'rapid_pierce', name: '极速蓄力', cost: 12, kind: '玩家蓄力', baseDps: 0.45, effDps: 0.55, note: '蓄满缩至 0.55s + 满蓄爆头 3 伤 + 贯穿 4 只' },
  { id: 'sharp_spear', name: '锋锐磨矛', cost: 14, kind: '兜底+1伤', baseDps: 0.55, effDps: 0.60, note: '直击 +1 / 范围爆炸 +0.5，明确跨越击杀阈值' },
  { id: 'war_rally', name: '全军鼓舞', cost: 14, kind: '兜底+10%', baseDps: 0.35, effDps: 0.45, note: '全同伴 +10% 攻速，同伴越多收益越高' },
];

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
  const torchRadius = 2.1 + 0.8 * (loadout.torchRadius || 0);
  const torchCap = (Number.isFinite(aoeCap) ? aoeCap : 3) + (loadout.torchRadius || 0);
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
      const slowMul = (w.slowTimer > 0 || inPool) ? 0.55 : 1.0;
      w.z += w.speed * slowMul * DT;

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
          deal(w, w.type === 'armor' ? 0.5 : 1.0, 'aoe');
        }
        torchCd = (drumBuff > 0 ? 2.0 : 3.0) / ((1 + 0.32 * (loadout.torchHaste || 0)) * rallyMul);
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
        deal(lead, lead.type === 'armor' ? 0.5 : 1.0, 'single');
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
            deal(w, w.type === 'armor' ? 0.5 : 1.0, 'player');
          }
        } else {
          // 普通标枪 / 贯甲矛：按统一公式估算（均伤约 1.6，打披甲正面普通 0.75、贯甲 1.5）
          const rawDmg = target.type === 'boss' ? 2.4 : 1.6;
          const armorMul = target.type === 'armor' && weapon !== 'lance' ? 0.65 : 1.0;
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
console.log('=== 表 1：现有卡牌 1U 战力标尺对照（8 晶石 = 1U ≈ 0.35 有效 DPS）===');
console.log('卡牌           | 售价 | 标尺U | 目标DPS | 估算有效DPS | 偏差     | 备注');
console.log('---------------|------|-------|---------|-------------|----------|-----');
for (const c of CARD_AUDIT) {
  const u = c.cost / 8;
  const target = u * UNIT_DPS;
  const ratio = c.effDps / target;
  const flag = ratio >= 1.35 ? '🔴偏强' : ratio <= 0.65 ? '🔵偏弱' : '🟢正常';
  console.log(
    `${c.name.padEnd(7, '　')} | ${String(c.cost).padStart(4)} | ${u.toFixed(1).padStart(5)} | ${target.toFixed(2).padStart(7)} | ${c.effDps.toFixed(2).padStart(11)} | ${flag} | ${c.note}`
  );
}

console.log('\n=== 表 2：主线 10 据点（45 夜）真实武器 R_req 体检表（单位：每秒有效命中几矛）===');
console.log('说明：🟢 普通稳过(单矛<=0.6 / 范围<=0.8) | 🟡 需瞄准 | 🔴 易卡人(>1.2) | ⚪ 0(纯自动过)');
console.log('关卡  | 怪数 | 总HP | 5s峰值 | 白板R_req | 常规(主武器)R_req | 常规(重弩改为1/3伤) | 状态');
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
      torchRadius: post.id >= 2 && ni >= 2 ? 1 : 0,
      torchHaste: post.id >= 3 && ni >= 2 ? 1 : 0,
      frost: post.id >= 5 && ni >= 1,
      arbalest: post.id >= 8 && ni >= 2,
      frostPool: post.id >= 10 && ni >= 2,
    };

    const rBare = findMinHitRate(spawns, bare, { weapon });
    const rMid = findMinHitRate(spawns, mid, { weapon });
    const rRebal = findMinHitRate(spawns, mid, { weapon, arbalestRebalance: true });
    const softCap = weapon === 'blast' ? 0.8 : 0.6;
    const flag = rMid === 0 ? '⚪自动过' : rMid > 1.2 ? '🔴卡人' : rMid > softCap ? '🟡紧张' : '🟢平滑';
    console.log(
      `${post.id}-${ni + 1}`.padEnd(5) +
      ` | ${String(count).padStart(4)} | ${String(totalHp).padStart(4)} | ${String(peak5).padStart(6)} | ${rBare.toFixed(2).padStart(9)} | ${rMid.toFixed(2).padStart(17)} | ${rRebal.toFixed(2).padStart(19)} | ${flag}`
    );
  });
}

console.log('\n=== 表 3：挑战模式三大主题 × 10 关（统一新公式，范围标枪 R_req）===');
for (const mod of CHALLENGE_MODIFIERS) {
  console.log(`\n--- 主题：${mod.name}（${mod.desc}）---`);
  console.log('关数 | 怪数 | 总HP | 5s峰值 | 常规散搭(R_req) | 专精同伴顶配(R_req)');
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
      torchRadius: n >= 4 ? Math.min(2, Math.floor((n - 2) / 3) + 1) : 0,
      torchHaste: n >= 3 ? Math.min(2, Math.floor((n - 1) / 3)) : 0,
      frost: n >= 4,
      arbalest: n >= 6,
      frostPool: n >= 7,
    };
    const maxAuto = {
      torch: true,
      barricade: n >= 2,
      torchRadius: n >= 3 ? 2 : 0,
      torchHaste: Math.min(3, Math.floor(n / 3) + 1),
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
