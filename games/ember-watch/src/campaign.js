// 敌群按进入战场的秒数、路线和职责编排；夜间保留同一据点的营地构筑。
function wolf(delay, x, type = 'straight', speed = 6.6, extra = {}) {
  return { delay, x, type, speed, ...extra };
}
function pack(time, center, count, speed = 6.6) {
  return Array.from({ length: count }, (_, i) => wolf(time + i * 0.24, center + (i - (count - 1) / 2) * 0.72, 'straight', speed));
}
function night(subtitle, spawns, kind = 'normal') {
  return { subtitle, spawns, kind };
}
const tutorial = [
      // 教学段：第 1 只在左侧 16 米原地跑（动画照跑、不靠近、不起跳），准星对准狼身就能中；不会靠近也不会扑击，打掉即毕业
      { delay: 0.8, x: -3.0, type: 'straight', speed: 0, startZ: -9.8 },
      // 钩爪教学一完成（或晶石补完都没抓）立刻刷出；和所有非首狼一样从 NORMAL_SPAWN_Z（约 32 米）出场，别和首狼同一位置
      { delay: 0.0, x: 2.6, type: 'straight', speed: 6.2, pounceZ: -0.8, needKills: 1, needHook: true },
      { delay: 0.0, x: 2.8, type: 'straight', speed: 6.4, needClear: true },
    ];

const runners = t => [wolf(t,-3,'strafe',8.5), wolf(t+1,3,'straight',8.3)];
const breaker = t => wolf(t,0,'breaker',4.8);
const armor = t => wolf(t,0,'armor',4.5);
const howl = t => wolf(t,2.4,'howler',4.4);
const elite = (t,x=0) => wolf(t,x,'elite',5.6);
const strongPack = t => [...pack(t,0,3), elite(t+1)];

export const OUTPOSTS = [
  ['雪原哨站','火把掷手',[
    night('套住影狼，松手投矛；轻点晶石拾取',tutorial),
    { ...night('守住两拨近狼',[wolf(0.5,-1), ...pack(3,1,2)]),
      piercingPair: {frontX:-0.65, frontZ:-4.0, backZ:-6.5, backSpread:0} },
    night('赤眸影狼可用蓄力或爆头击破',[elite(0.5), ...pack(4,1,2), elite(7)])]],
  ['林缘营地','拒马蓝图 · 防线位',[
    night('火把落在最前的影狼身边',[...pack(0.5,0,3,5).map(w=>({...w,startZ:-17})),wolf(4,-3),wolf(6,3)]),
    night('两拨狼群相继进入射程',[...pack(0.4,-1,3),...pack(3.8,1,3)]),
    night('留一矛给赤眸',[elite(0.5,-3),wolf(3,3),wolf(5,-2),elite(7,2)]),
    night('守住混合兽潮',[...pack(0.5,-1,3),elite(4),...strongPack(8)])]],
  ['石桥南端','震退强化蓝图',[
    night('两路在桥口汇合',[...pack(0.4,-1.6,2),...pack(3.8,1.6,3)]),
    night('拒马阻住中央冲锋',[...pack(0.4,0,4),...runners(6)]),
    night('啃障狼压肩后会撕咬木桩',[breaker(0.5),...pack(4,0,4)]),
    night('守住桥口的木桩',[breaker(0.5),breaker(3),...runners(5)])]],
  ['桥面','霜晶猎手 · 第二同伴位',[
    night('留意桥边的快狼',[...runners(0.5),...pack(4,0,3)]),
    night('啃障狼正在逼近',[breaker(0.5),...pack(3,0,3),elite(6)]),
    night('侧路正绕过木桩',[breaker(0.5),...runners(2),...runners(5),elite(7)]),
    night('守住桥面最后一波',[breaker(0.5),...runners(2.5),...pack(4.5,0,4),elite(8)])]],
  ['北岸桥头堡','范围标枪 · 挑战模式',[
    night('招募另一位携带的同伴',[...runners(0.5),...pack(4.2,0,3)]),
    night('借减速留住领头狼',[...pack(0.5,1,4),...runners(5.2),elite(7.6)]),
    night('两路夹击',[...runners(0.5),breaker(2.4),...strongPack(5.8)]),
    night('桥头堡混战',[breaker(0.5),...runners(3.0),...pack(5.8,-1.5,3),elite(9.2)]),
    night('守住北岸防线',[breaker(0.5),...runners(2),...strongPack(4.5),...runners(7.5),elite(9.5)])]],
  ['峡谷入口','磁吸器',[
    night('声圈收拢前打断嚎叫',[howl(0.5),wolf(3,-2)]),
    night('远处呼援，近处冲锋',[howl(0.5),...pack(1,-1,4),elite(5)]),
    night('守住峡口',[howl(0.4),...runners(2),howl(5),...pack(6,0,3)]),
    night('峡谷回声',[howl(0.5),breaker(2),...runners(4),elite(7)]),
    night('压制狼群呼援',[howl(0.4),...pack(1.5,0,4),howl(5),...runners(6.5),...strongPack(9)])]],
  ['旧矿道','贯甲矛 / 重弩手 · 自选',[
    night('认准银色肩甲，侧身时命中有额外伤害',[{...armor(0.5),hp:3}]),
    night('先守住快狼，再迎击披甲兽',[wolf(0.5,-2,'strafe',7.4),{...armor(3.5),hp:4},wolf(11,2)]),
    night('打断嚎叫，迎击矿道披甲兽',[howl(0.5),{...armor(6),hp:4},...pack(11,-1,3,6)]),
    night('矿道双翼突袭',[armor(0.5),...runners(2.5),howl(5),elite(8)]),
    night('守住矿道出口',[armor(0.5),...pack(2,0,4),howl(5),armor(7.5),...runners(9.5)])]],
  ['内谷关隘','晶石采集员',[
    night('甲板掩护后排',[{...armor(0.5),hp:3},...pack(2.2,0,4)]),
    night('留意越过前排的快狼',[armor(0.5),...runners(2),...runners(5)]),
    night('守住两翼',[armor(0.4),breaker(2),howl(3),...strongPack(5),elite(7.5,-2)]),
    night('重甲冲阵',[armor(0.5),armor(3.5),...runners(5),...strongPack(7.5),elite(9.5,2)]),
    night('关隘总攻',[armor(0.4),breaker(2),howl(4),...runners(6),...strongPack(8.5),armor(10.5)])]],
  ['山口双塔','霜池蓝图 · 第二防线位',[
    night('为下一座营地积攒晶石',[...pack(0.5,-2,3),...pack(3,2,3)]),
    night('左塔来敌',[breaker(0.5),...runners(2),elite(5),...pack(6.5,1,3)]),
    night('分兵守住两塔',[howl(0.5),armor(2),...pack(5,1,3),elite(7.5,-2),breaker(9)]),
    night('双塔合围',[armor(0.5),breaker(2.5),...runners(4.5),howl(6.5),...strongPack(8.5),elite(10.5,2)]),
    night('双塔最后一夜',[...runners(0.5),armor(2),howl(4),...strongPack(6),armor(8.5),breaker(10),elite(11.5,-2)])]],
  ['狼王巢口','战鼓手',[
    night('部署防线',[...pack(0.4,0,4),...runners(3)]),
    night('巢口守卫',[armor(0.5),breaker(2),...strongPack(4),elite(7,2)]),
    night('啸谷前哨',[howl(0.5),armor(2.5),...runners(4.5),...strongPack(6.5),breaker(8.5)]),
    night('巢口精锐齐出',[armor(0.5),breaker(2),howl(4),...runners(6),...strongPack(8),armor(10),elite(11.5,-2)]),
    night('狼王半血时召来援军',[{...wolf(0.5,0,'boss',3.4),hp:22},...runners(4.5),elite(7.5,-2.2),breaker(9.5),elite(11.5,2.2)],'boss')]],
].map(([name,reward,nights],i)=>({ id:i+1,name,reward,nights:nights.map((n,j)=>({...n,name:name+' · 第 '+(j+1)+' 夜'})) }));

export const CHALLENGE_STAGE_COUNT = 10;
export const CHALLENGE_MODIFIERS = [
  { id: 'swift', name: '疾风狼潮', desc: '快狼增多、整体移速略升', speedMul: 1.12 },
  { id: 'iron', name: '铁甲冲阵', desc: '披甲兽提前登场，考验破甲', speedMul: 1.0 },
  { id: 'elite', name: '精英狂潮', desc: '赤眸与嚎叫狼更频繁出没', speedMul: 1.0 },
];

export function getDailyChallengeMod(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return CHALLENGE_MODIFIERS[Math.abs(day) % CHALLENGE_MODIFIERS.length];
}

export function createChallengeStages(mod = getDailyChallengeMod()) {
  return Array.from({ length: CHALLENGE_STAGE_COUNT }, (_, index) => createChallengeStage(index + 1, mod));
}

function createChallengeStage(nightNum, mod) {
  const tier = Math.max(0, nightNum - 1);
  const speedScale = (1 + Math.min(0.32, tier * 0.022)) * (mod.speedMul || 1);
  const isBoss = nightNum >= 10 && nightNum % 5 === 0;
  const spawns = [];
  // 锁定常规怪血量契约不变（灰狼1/赤眸2/嚎叫3/啃障4/披甲5），通过高血怪数量平滑拉升难度
  const scaleWolf = (w) => ({
    ...w,
    speed: Number((w.speed * speedScale).toFixed(2)),
  });

  if (isBoss) {
    spawns.push({ ...wolf(0.5, 0, 'boss', 3.4), hp: 24 + Math.max(0, nightNum - 10) * 2 });
    spawns.push(...runners(3.5));
    spawns.push(breaker(5.0), elite(6.5, -2.2), elite(8.0, 2.2));
    spawns.push(armor(9.5), ...pack(11.0, 0, 4), howl(12.5));
    spawns.push(elite(14.0, -2.4), elite(15.2, 2.4));
  } else {
    const groups = Math.min(5, 2 + Math.floor(nightNum / 2));
    let t = 0.5;
    for (let g = 0; g < groups; g++) {
      const side = g % 2 === 0 ? -1.8 : 1.8;
      const count = Math.min(5, 2 + Math.floor((nightNum + g) / 3));
      spawns.push(...pack(t, side * 0.7, count, 6.6));
      if (mod.id === 'swift' || nightNum >= 4) {
        spawns.push(...runners(t + 1.4));
      }
      if (nightNum >= 3 && (g === 0 || (nightNum >= 7 && g === groups - 2))) {
        spawns.push(breaker(t + 0.6));
      }
      if ((nightNum >= 4 || mod.id === 'elite') && (g % 2 === 1 || nightNum >= 8)) {
        spawns.push(elite(t + 1.2, -side));
      }
      if (nightNum >= 6 && g % 2 === 0) {
        spawns.push(elite(t + 1.8, side));
      }
      if ((nightNum >= 5 || mod.id === 'elite') && (g === groups - 1 || (nightNum >= 8 && g === 1))) {
        spawns.push(howl(t + 1.6));
      }
      if ((nightNum >= 7 || (mod.id === 'iron' && nightNum >= 3)) && (g === Math.floor(groups / 2) || (nightNum >= 9 && g === groups - 1))) {
        spawns.push(armor(t + 0.8));
      }
      t += Math.max(2.6, 3.8 - tier * 0.08);
    }
  }
  spawns.sort((a, b) => a.delay - b.delay);
  const crystalBudget = Math.min(20, 8 + 4 * nightNum);
  const bossValue = isBoss ? BOSS_CRYSTAL_COUNT * (STANDARD_CRYSTAL_MEAN + BOSS_CRYSTAL_BONUS) : 0;
  const regularBudget = crystalBudget - bossValue;
  const regularSpawns = spawns.filter((spawn) => spawn.type !== 'boss');
  const chances = regularSpawns.map((spawn) => ENEMY_STATS[spawn.type].crystalChance);
  const expectedDrops = chances.reduce((sum, chance) => sum + chance, 0);
  // 稀疏关卡适当提高掉率，密集关卡优先降低面值。
  const chanceScale = Math.min(1 / Math.max(...chances), regularBudget / expectedDrops,
    Math.max(1, regularBudget / (5 * expectedDrops)));
  return {
    name: `挑战模式 · 第 ${nightNum} 关`,
    subtitle: `${mod.name} · ${mod.desc}`,
    spawns: spawns.map(scaleWolf),
    kind: isBoss ? 'boss' : nightNum % 5 === 0 ? 'elite' : 'normal',
    crystalDrop: { chanceScale, meanValue: regularBudget / (expectedDrops * chanceScale) },
  };
}

// 直接击杀不给晶石（reward: 0），战场晶石 100% 通过地面随机晶石拾取飘字获得
export const ENEMY_STATS = {
  straight: { hp: 1, reward: 0, crystalChance: 0.42, crystalValue: 3, hitScale: 1 },
  strafe: { hp: 1, reward: 0, crystalChance: 0.42, crystalValue: 3, hitScale: 1 },
  elite: { hp: 2, reward: 0, crystalChance: 0.6, crystalValue: 4, hitScale: 1 },
  breaker: { hp: 4, reward: 0, crystalChance: 0.65, crystalValue: 4, hitScale: 1.18 },
  howler: { hp: 3, reward: 0, crystalChance: 0.6, crystalValue: 4, hitScale: 1 },
  armor: { hp: 5, reward: 0, crystalChance: 0.75, crystalValue: 4, hitScale: 1.25 },
  alpha: { hp: 5, reward: 0, crystalChance: 1, crystalValue: 5, hitScale: 1.3 },
  boss: { hp: 18, reward: 0, crystalChance: 1, crystalValue: 5, hitScale: 1.75 },
};

export const NIGHT_SALARY = 8;
export const INTEREST_STEP = 10;
export const INTEREST_PER_STEP = 2;
export const INTEREST_MAX = 6;

export const HEADSHOT_BONUS = 1;
export const AIR_KILL_BONUS = 1;
export const BOSS_SUMMON_COUNT = 4;
export const BOSS_CRYSTAL_COUNT = 3;
export const BOSS_CRYSTAL_BONUS = 1;
const STANDARD_CRYSTAL_MEAN = 3.3;

export const SHOP_OFFER_COUNT = 4;
export const SHOP_REFRESH_BASE = 2;
export const SHOP_REFRESH_STEP = 2;
export const HEAL_PRICE_STEP = 5;

// 取消全场隐性通胀，按清晰固定 3 档定价（8 / 12 / 16）
export function getCardPrice(card) {
  return card.cost;
}
export function getHealPrice(healBuys = 0) {
  return HEAL_ITEM.cost + Math.max(0, healBuys) * HEAL_PRICE_STEP;
}
export function rollCrystalValue(bonus = 0) {
  const r = Math.random();
  return (r < 0.25 ? 2 : r < 0.60 ? 3 : r < 0.85 ? 4 : 5) + bonus;
}

export function rollChallengeCrystalValue(meanValue) {
  const spread = Math.min(1.5, Math.max(0, meanValue - 1));
  const value = Math.max(1, meanValue + (2 * Math.random() - 1) * spread);
  const lower = Math.floor(value);
  return lower + Number(Math.random() < value - lower);
}
export const HEAL_ITEM = { id: 'campfire_heal', icon: '❤️', name: '篝火疗伤', tag: '恢复', cost: 10, desc: '恢复 1 颗心（上限 3）。' };
