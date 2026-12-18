// 敌群按进入战场的秒数、路线和职责编排；夜间保留同一据点的营地构筑。
function wolf(delay, x, type = 'straight', speed = 6.6, extra = {}) {
  return { delay, x, type, speed, ...extra };
}
function pack(time, center, count, speed = 6.6) {
  // A three-wolf pack is one readable threat; other pack sizes can stretch into a chain.
  if(count===3)return [wolf(time,center,'straight',speed),wolf(time+.09,center-.66,'straight',speed),wolf(time+.09,center+.66,'straight',speed)];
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
const armor = (t, extra = {}) => wolf(t, 0, 'armor', 4.5, extra);
const howl = t => wolf(t,2.4,'howler',4.4);
const elite = (t,x=0) => wolf(t,x,'elite',5.6);
const strongPack = t => [...pack(t,0,3), elite(t+1)];

export const OUTPOSTS = [
  ['雪原哨站','火把掷手',[
    night('套住影狼，松手投矛；轻点晶石拾取',tutorial),
    { ...night('守住两拨近狼',[wolf(0.5,-1), ...pack(3,1,2)]),
      piercingPair: {frontX:-0.65, frontZ:-4.0, backZ:-6.5, backSpread:0} },
    night('赤眸影狼可用蓄力或爆头击破',[elite(0.5), ...pack(4,1,2), elite(7)])]],
  ['林缘营地','拒马蓝图',[
    night('火把落在最前的影狼身边',[
      wolf(0.5, 0, 'straight', 5.0, { startZ: -16.4 }),
      wolf(0.54, -0.65, 'straight', 5.0, { startZ: -16.80 }),
      wolf(0.54, 0.65, 'straight', 5.0, { startZ: -16.80 }),
      wolf(3.1, -3), wolf(5.7, 3),
    ]),
    night('两拨狼群相继进入射程',[...pack(0.4,-1,3),...pack(3.1,1,3)]),
    night('留一矛给赤眸',[elite(0.5,-3),wolf(3,3),wolf(5,-2),elite(7,2)]),
    night('守住混合兽潮',[...pack(0.5,-1,3),elite(4),...strongPack(8)])]],
  ['石桥南端','霜晶猎手',[
    night('两路在桥口汇合',[...pack(0.4,-1.6,2),...pack(3.8,1.6,3)]),
    night('拒马阻住中央冲锋',[...pack(0.4,0,4),...runners(6)]),
    night('啃障狼压肩后会撕咬木桩',[breaker(0.5),...pack(4,0,4)]),
    night('守住桥口的木桩',[breaker(0.5),breaker(3),...runners(5)])]],
  ['桥面','震退蓝图 · 首发蓝图位',[
    night('留意桥边的快狼',[...runners(0.5),...pack(4,0,3)]),
    night('后援上阵，拦住桥边快狼',[...runners(0.5),...pack(3,0,3),breaker(6)]),
    night('侧路正绕过木桩',[breaker(0.5),...runners(2),...runners(5),elite(7)]),
    night('守住桥面最后一波',[breaker(0.5),...runners(2.5),...pack(4.5,0,4),elite(8)])]],
  ['北岸桥头堡','范围标枪 · 挑战模式',[
    night('满蓄震退成群的影狼',[...pack(.5,0,3),...runners(4.2)]),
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
    night('认准银色肩甲，横穿时瞄准侧腹',[armor(0.5,{speed:3.6,crosses:2})]),
    night('先守住快狼，再迎击披甲兽',[wolf(0.5,-2,'strafe',7.4),armor(3.5,{speed:4.0,crosses:2}),wolf(11,2)]),
    night('远排嚎叫需满蓄打断，迎击披甲兽',[howl(0.5),armor(6,{speed:4.2,crosses:2}),...pack(11,-1,3,6)]),
    night('矿道双翼突袭',[armor(0.5,{crosses:1}),...runners(2.5),howl(5),elite(8)]),
    night('守住矿道出口',[armor(0.5,{crosses:1}),...pack(2,0,4),howl(5),armor(7.5,{crosses:0}),...runners(9.5)])]],
  ['内谷关隘','晶石采集员',[
    night('甲板掩护后排',[armor(0.5,{speed:3.7,crosses:2}),...pack(3.4,0,4)]),
    night('留意越过前排的快狼',[armor(0.5,{crosses:1}),...runners(2.5),...runners(6.0)]),
    night('守住两翼',[armor(0.4,{crosses:1}),breaker(2.2),howl(3.6),...strongPack(5.6),elite(8.0,-2)]),
    night('重甲冲阵',[armor(0.5,{crosses:1}),armor(3.8,{crosses:0}),...runners(5.2),howl(7.0),...strongPack(8.4),elite(10.4,2)]),
    night('关隘总攻',[armor(0.4,{crosses:1}),breaker(2.2),howl(4.2),...runners(6.0),...strongPack(8.2),armor(10.5,{crosses:0})])]],
  ['山口双塔','霜池蓝图',[
    night('为下一座营地积攒晶石',[...pack(0.5,-2,3),...pack(3.2,2,3)]),
    night('左塔来敌',[breaker(0.5),...runners(2.2),elite(5.2),...pack(6.8,1,3)]),
    night('分兵守住两塔',[howl(0.5),armor(2.2,{crosses:1}),...pack(5.2,1,3),elite(7.6,-2),breaker(9.2)]),
    night('双塔合围',[armor(0.5,{crosses:1}),breaker(2.6),...runners(4.6),howl(6.6),...strongPack(8.6),armor(10.6,{crosses:0})]),
    night('双塔最后一夜',[...runners(0.5),armor(2.2,{crosses:1}),howl(4.2),...strongPack(6.4),armor(8.8,{crosses:0}),breaker(10.4),elite(11.8,-2)])]],
  ['狼王巢口','战鼓手',[
    night('部署防线',[...pack(0.4,0,4),...runners(3.2)]),
    night('巢口守卫',[armor(0.5,{crosses:1}),breaker(2.2),...strongPack(4.2),elite(7.2,2)]),
    night('啸谷前哨',[howl(0.5),armor(2.5,{crosses:1}),...runners(4.6),...strongPack(6.8),breaker(8.8)]),
    night('巢口精锐齐出',[armor(0.5,{crosses:1}),breaker(2.2),howl(4.2),...runners(6.0),...strongPack(8.2),armor(10.2,{crosses:0}),elite(11.8,-2)]),
    night('狼王半血时召来援军',[{...wolf(0.5,0,'boss',3.4),hp:26},...runners(4.5),elite(7.5,-2.2),breaker(9.5),armor(11.2,{crosses:1}),elite(12.6,2.2)],'boss')]],
].map(([name,reward,nights],i)=>({ id:i+1,name,reward,nights:nights.map((n,j)=>({...n,name:name+' · 第 '+(j+1)+' 夜'})) }));

export const CHALLENGE_STAGE_COUNT = 10;
// Keep a permanent beacon even if more challenge stages are added later.
export const CHALLENGE_BEACON_STAGE = 10;
export const CHALLENGE_MODIFIERS = [
  { id: 'tier1', tier: 1, name: '1阶 · 疾风兽潮', desc: '高频快狼与密集群潮齐涌，C-5起狼王压阵，考验群攻清杂与冰霜控场', speedMul: 1.06, bossCount: 1, goldPerNight: 8, firstGold: 150, firstTickets: 2 },
  { id: 'iron_swift', tier: 2, name: '2阶 · 铁甲壁垒', desc: '重甲披甲兽与远排嚎叫狼高频推进，火海刮痧，考验贯甲/重弩破甲与精准打断', speedMul: 1.05, bossCount: 2, goldPerNight: 26, firstGold: 450, firstTickets: 3 },
  { id: 'abyss', tier: 3, name: '3阶 · 狼王狂潮', desc: '中后期成群暗影狼王同屏压境（关底三狼王），考验极限单体爆发、高练度与天胡构筑', speedMul: 1.09, bossCount: 3, goldPerNight: 60, firstGold: 1000, firstTickets: 4 },
];
export const CHALLENGE_MAX_TIER = CHALLENGE_MODIFIERS.length;
export const CHALLENGE_MAX_SCORE = CHALLENGE_MAX_TIER * CHALLENGE_STAGE_COUNT;

export function getChallengeTier(tier = 1) {
  const idx = Math.max(0, Math.min(CHALLENGE_MODIFIERS.length - 1, Math.floor(Number(tier) || 1) - 1));
  return CHALLENGE_MODIFIERS[idx];
}
export function getDailyChallengeMod(tierOrDate = 1) {
  if (typeof tierOrDate === 'number') return getChallengeTier(tierOrDate);
  return CHALLENGE_MODIFIERS[0];
}
export function challengeRankScore(tier, cleared) {
  const c = Math.max(0, Math.min(CHALLENGE_STAGE_COUNT, Math.floor(Number(cleared) || 0)));
  if (c <= 0) return 0;
  const t = Math.max(1, Math.min(CHALLENGE_MAX_TIER, Math.floor(Number(tier) || 1)));
  return (t - 1) * CHALLENGE_STAGE_COUNT + c;
}
export function formatChallengeRank(score) {
  const s = Math.max(0, Math.floor(Number(score) || 0));
  if (s <= 0) return '0 关';
  if (s > CHALLENGE_MAX_SCORE) return `${s} 夜（旧版）`;
  const t = Math.floor((s - 1) / CHALLENGE_STAGE_COUNT) + 1;
  const c = ((s - 1) % CHALLENGE_STAGE_COUNT) + 1;
  return c === CHALLENGE_STAGE_COUNT ? `${t}阶通关` : `${t}阶 · ${c}关`;
}

export function createChallengeStages(mod = getChallengeTier(1)) {
  const resolved = typeof mod === 'number' ? getChallengeTier(mod) : (mod || CHALLENGE_MODIFIERS[0]);
  return Array.from({ length: CHALLENGE_STAGE_COUNT }, (_, index) => createChallengeStage(index + 1, resolved));
}

function createChallengeStage(nightNum, mod) {
  const tier = Math.max(0, nightNum - 1);
  const rank = mod.tier || 1;
  const speedScale = (1 + Math.min(0.24, tier * 0.02)) * (mod.speedMul || 1);
  const isBoss = nightNum >= 10 && nightNum % 5 === 0;
  const spawns = [];
  // 全游戏严格守住同外形固定血量（灰狼1/赤眸2/嚎叫3/啃障4/披甲5/狼王26），靠高阶怪替换与双狼王拉开 3 阶难度
  const scaleWolf = (w) => ({
    ...w,
    speed: Number((w.speed * speedScale).toFixed(2)),
  });

  if (isBoss) {
    if (rank === 1) {
      // 1 阶关底：单狼王 + 高频快狼群潮
      spawns.push({ ...wolf(0.5, 0, 'boss', 3.4), hp: 26 });
      spawns.push(...runners(2.4), ...pack(3.6, -1.5, 3, 7.2), breaker(4.8), ...runners(6.4));
      spawns.push(elite(7.6, -2.2), elite(8.4, 2.2), ...pack(9.6, 1.4, 4, 7.2), howl(10.8));
      spawns.push(...runners(12.2), armor(13.2, { crosses: 1 }), ...pack(14.6, 0, 4, 7.4), breaker(16.0));
      spawns.push(...runners(17.4), elite(18.6, -2.0), elite(19.4, 2.0), ...runners(20.6));
    } else if (rank === 2) {
      // 2 阶关底：双狼王 + 重甲披甲阵列 + 双嚎叫
      spawns.push({ ...wolf(0.5, -1.8, 'boss', 3.4), hp: 26 });
      spawns.push({ ...wolf(4.2, 1.8, 'boss', 3.4), hp: 26 });
      spawns.push(armor(2.2, { crosses: 1 }), howl(3.4), breaker(5.2), armor(6.6, { crosses: 0 }));
      spawns.push(...runners(8.0), armor(9.2, { crosses: 1 }), elite(10.4, -2.2), howl(11.4));
      spawns.push(armor(12.8, { crosses: 0 }), breaker(14.0), armor(15.4, { crosses: 0 }), ...runners(16.8));
      spawns.push(armor(18.0, { crosses: 0 }), elite(19.2, 2.2), howl(20.0));
    } else {
      // 3 阶关底：三暗影狼王成群压境 + 重甲与双嚎叫（极限单体爆发试炼）
      spawns.push({ ...wolf(0.5, -2.2, 'boss', 3.4), hp: 26 });
      spawns.push({ ...wolf(2.8, 0, 'boss', 3.4), hp: 26 });
      spawns.push({ ...wolf(5.2, 2.2, 'boss', 3.4), hp: 26 });
      spawns.push(howl(2.0), breaker(4.2), armor(6.4, { crosses: 0 }), ...runners(7.8));
      spawns.push(howl(9.2), armor(10.8, { crosses: 0 }), breaker(12.2), elite(13.6, -2.2), elite(14.4, 2.2));
      spawns.push(howl(15.8), armor(17.2, { crosses: 0 }), ...runners(18.6), armor(20.0, { crosses: 0 }));
    }
  } else {
    const groups = Math.min(5, 3 + Math.floor(nightNum / 3));
    let t = 0.5;
    // 1 阶 C-5 提前见 1 只狼王；3 阶 C-5/6 见 1 只狼王，C-7/8/9 见 2 只狼王（成群狼王压迫）
    if (rank === 1 && nightNum === 5) {
      spawns.push({ ...wolf(1.2, 0, 'boss', 3.4), hp: 22 });
    } else if (rank === 2 && nightNum === 5) {
      spawns.push({ ...wolf(1.0, 0, 'boss', 3.4), hp: 24 });
    } else if (rank === 3) {
      if (nightNum === 5 || nightNum === 6) {
        spawns.push({ ...wolf(1.0, 0, 'boss', 3.4), hp: 26 });
      } else if (nightNum >= 7) {
        spawns.push({ ...wolf(0.8, -1.8, 'boss', 3.4), hp: 26 });
        spawns.push({ ...wolf(4.5, 1.8, 'boss', 3.4), hp: 26 });
      }
    }

    for (let g = 0; g < groups; g++) {
      const side = g % 2 === 0 ? -1.9 : 1.9;
      if (rank === 1) {
        // 1 阶：疾风兽潮（高密度快狼 + 抱团灰狼/赤眸 + 啃障，群攻清杂占优）
        const count = nightNum >= 7 ? 4 : 3;
        spawns.push(...pack(t, side * 0.55, count, 6.8));
        if (g % 2 === 0 || nightNum >= 4) spawns.push(...runners(t + 1.1));
        if (nightNum >= 3 && (g === 0 || (nightNum >= 6 && g === groups - 1))) spawns.push(breaker(t + 0.7));
        if (nightNum >= 2 && (g % 2 === 1 || nightNum >= 6)) spawns.push(elite(t + 0.9, -side));
        if (nightNum >= 5 && g === groups - 1) spawns.push(howl(t + 1.4));
        if (nightNum >= 7 && g === Math.floor(groups / 2)) spawns.push(armor(t + 0.8, { crosses: 1 }));
      } else if (rank === 2) {
        // 2 阶：铁甲壁垒（全线披甲兽 + 嚎叫 + 啃障，每关总 HP 严格高于 1 阶，破甲单体占优）
        spawns.push(armor(t + 0.5, { crosses: nightNum >= 5 && g > 0 ? 0 : 1 }));
        if (nightNum >= 6 && g % 2 === 0) spawns.push(armor(t + 1.1, { crosses: 0 }));
        if (nightNum >= 2 && (g === groups - 1 || (nightNum >= 5 && g === 1))) spawns.push(howl(t + 1.4));
        if (g % 2 === 1 || nightNum >= 4) spawns.push(elite(t + 0.9, side));
        if (nightNum >= 4 && (g === 0 || (nightNum >= 7 && g === groups - 1))) spawns.push(breaker(t + 0.8));
        if (nightNum >= 7 && g === 1) spawns.push(...runners(t + 1.6));
      } else {
        // 3 阶：狼王狂潮（每关总 HP 严格高于 2 阶，C-1 起重甲+赤眸+嚎叫压迫，C-5~9 成群狼王，C-10 三狼王）
        const count = nightNum >= 6 ? 3 : 2;
        for (let k = 0; k < count; k++) {
          const x = side * 0.65 + (k - (count - 1) / 2) * 0.85;
          spawns.push(elite(t + k * 0.28, x));
        }
        if (g === 0 || (nightNum >= 2 && g === Math.floor(groups / 2)) || (nightNum >= 6 && g === groups - 1)) {
          spawns.push(armor(t + 0.7, { crosses: nightNum >= 4 ? 0 : 1 }));
        }
        if (g === groups - 1 || (nightNum >= 3 && g === 0)) spawns.push(howl(t + 1.2));
        if (nightNum >= 2 && (g === 0 || (nightNum >= 5 && g === groups - 1))) spawns.push(breaker(t + 0.9));
        if (nightNum >= 3 && g % 2 === 1) spawns.push(...runners(t + 1.4));
      }

      t += Math.max(2.5, 3.8 - tier * 0.09 - (rank - 1) * 0.12);
    }
  }
  if (nightNum>=7) {
    const last=Math.max(...spawns.map(spawn=>spawn.delay));
    spawns.push(wolf(last+.55, nightNum%2===0?2.4:-2.4, rank>=2?'elite':'straight', 7.2));
  }
  spawns.sort((a, b) => a.delay - b.delay);
  const crystalBudget = Math.min(26, 15 + nightNum + (rank - 1) * 2);
  return {
    name: `${mod.name} · 第 ${nightNum} 关`,
    subtitle: mod.desc,
    spawns: spawns.map(scaleWolf),
    kind: isBoss ? 'boss' : nightNum % 5 === 0 ? 'elite' : 'normal',
    crystalDrop: buildCrystalDrop(spawns, crystalBudget, isBoss),
  };
}

function buildCrystalDrop(spawns, totalBudget, hasBoss = false) {
  const bossValue = hasBoss ? BOSS_CRYSTAL_COUNT * (STANDARD_CRYSTAL_MEAN + BOSS_CRYSTAL_BONUS) : 0;
  const regularBudget = Math.max(2, totalBudget - bossValue);
  const regularSpawns = spawns.filter((spawn) => spawn.type !== 'boss');
  if (!regularSpawns.length) return null;
  const chances = regularSpawns.map((spawn) => (ENEMY_STATS[spawn.type] || ENEMY_STATS.straight).crystalChance);
  const expectedDrops = chances.reduce((sum, chance) => sum + chance, 0);
  if (expectedDrops <= 0) return null;
  // 稀疏关卡适当提高掉率至 100% 避免脸黑断穷，密集关卡优先降低面值防通胀
  const chanceScale = Math.min(
    1 / Math.max(...chances),
    regularBudget / expectedDrops,
    Math.max(1, regularBudget / (5 * expectedDrops))
  );
  return { chanceScale, meanValue: regularBudget / (expectedDrops * chanceScale) };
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

export const NIGHT_SALARY = 10;
export const INTEREST_STEP = 10;
export const INTEREST_PER_STEP = 2;
export const INTEREST_MAX = 10;
export const CAMP_INTEREST_SUMMARY = `开战时每有 ${INTEREST_STEP} 晶石，过夜多得 ${INTEREST_PER_STEP}，最多 ${INTEREST_MAX}。`;
export const CAMP_INTEREST_RULE = CAMP_INTEREST_SUMMARY + ' 当晚拾取不计，留到下一夜才算。';
export function campInterestForBalance(balance) {
  return Math.min(INTEREST_MAX, Math.floor(balance / INTEREST_STEP) * INTEREST_PER_STEP);
}

// Use the settlement snapshot, since the current balance changes after each purchase.
export function campIncomeText(record, firstInterest = false) {
  const rule=CAMP_INTEREST_SUMMARY;
  if (!Number.isFinite(record?.salary)) {
    return { income: '', interestTip: '每夜固定 +' + NIGHT_SALARY + ' · ' + rule };
  }
  const parts = ['拾取 +' + (record.picked || 0), '固定 +' + record.salary, '利息 +' + (record.interest || 0)];
  if (record.collector > 0) parts.push('采集员 +' + record.collector);
  return { income: parts.join(' · '), interestTip: firstInterest ? rule : '' };
}

export const HEADSHOT_BONUS = 1;
export const AIR_KILL_BONUS = 1;
export const BOSS_SUMMON_COUNT = 4;
export const BOSS_CRYSTAL_COUNT = 3;
export const BOSS_CRYSTAL_BONUS = 1;
const STANDARD_CRYSTAL_MEAN = 3.3;

export const SHOP_REFRESH_BASE = 2;
export const SHOP_REFRESH_STEP = 2;
export const HEAL_PRICE_STEP = 5;

// 取消全场隐性通胀，按清晰固定 3 档定价（8 / 12 / 16）
export function getCardPrice(card) {
  return card.cost;
}
export function getHealPrice(healBuys = 0, defenseLevel = 0) {
  const discount=healBuys===0?(defenseLevel>=4?4:defenseLevel>=2?2:0):0;
  return HEAL_ITEM.cost + Math.max(0, healBuys) * HEAL_PRICE_STEP - discount;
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

// 为主线（除 1-1 教学夜外）统一挂载按夜晶石预算，消除少怪新怪夜脸黑断穷
for (const post of OUTPOSTS) {
  post.nights.forEach((n, nightIdx) => {
    if (post.id>=7 && nightIdx>=3) {
      const last=Math.max(...n.spawns.map(spawn=>spawn.delay));
      n.spawns.push(wolf(last-.7, nightIdx%2===0?2.6:-2.6, 'straight', 7.1));
      if (post.id>=9 && nightIdx===4) n.spawns.push(wolf(last+.7, 2.6, 'strafe', 7.6));
      n.spawns.sort((a,b)=>a.delay-b.delay);
    }
    if (post.id === 1 && nightIdx === 0) return;
    const base = post.id <= 2 ? 13 : post.id <= 5 ? 15 : 17;
    const cap = post.id <= 2 ? 16 : post.id <= 5 ? 19 : 22;
    const budget = Math.min(cap, base + nightIdx);
    const hasBoss = n.kind === 'boss' || n.spawns.some((s) => s.type === 'boss');
    n.crystalDrop = buildCrystalDrop(n.spawns, budget, hasBoss);
  });
}

const THREAT_TAGS = [
  {wolf:'boss',title:'狼王',detail:'耐打，半血会召集狼群。',matches:w=>w.type==='boss'},
  {wolf:'breaker',title:'啃障狼',detail:'停在拒马前啃咬，及时打断。',matches:w=>w.type==='breaker'},
  {wolf:'armor',title:'披甲兽',detail:'正面减伤，露侧身时更容易打伤。',matches:w=>w.type==='armor'},
  {wolf:'howler',title:'嚎叫狼',detail:'停下扬头就要呼援，满蓄可打断。',matches:w=>w.type==='howler'},
  {wolf:'swift',title:'快狼',detail:'移动快，注意两侧来敌。',matches:w=>w.type==='strafe' || (w.type==='straight'&&w.speed>=8.3)},
  {wolf:'elite',title:'赤眸精英',detail:'比普通影狼更耐打。',matches:w=>w.type==='elite'||w.type==='alpha'},
];
export function nextWaveThreats(wave) {
  return wave ? THREAT_TAGS.map(({wolf,title,detail,matches})=>({wolf,title,detail,count:wave.spawns.filter(matches).length}))
    .filter(item=>item.count>0) : [];
}
