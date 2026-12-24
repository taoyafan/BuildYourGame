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

// 5 列通道：外侧两列（±3.2）绕过拒马，中间三列（-1.6 / 0 / +1.6）归属拒马拦截区
export const BATTLE_LANES = [-3.2, -1.6, 0, 1.6, 3.2];
const CENTER_LANES = [-1.6, 0, 1.6];
const runners = t => [wolf(t, -3.2, 'strafe', 8.5), wolf(t + 1, 3.2, 'straight', 8.3)];
const breaker = (t, x = 0) => wolf(t, x, 'breaker', 5.6);
const armor = (t, extra = {}) => wolf(t, extra.x ?? 0, 'armor', 4.5, extra);
const howl = (t, x = 3.2) => wolf(t, x, 'howler', 4.4);
const elite = (t, x = 0) => wolf(t, x, 'elite', 5.6);
const strongPack = t => [...pack(t, 0, 3), elite(t + 1, -1.6)];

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
    night('远处呼援，近处冲锋',[howl(0.5,-3.2),...pack(1,-1.6,4),elite(5,1.6)]),
    night('守住峡口',[howl(0.4,3.2),...runners(2),howl(5,-3.2),...pack(6,0,3)]),
    night('峡谷回声',[howl(0.5,3.2),breaker(2,-1.6),...runners(4),elite(7,1.6)]),
    night('压制狼群呼援',[howl(0.4,-3.2),...pack(1.5,0,4),howl(5,3.2),...runners(6.5),...strongPack(9)])]],
  ['旧矿道','贯甲矛 / 重弩手 · 自选',[
    night('认准银色肩甲，横穿时瞄准侧腹',[armor(0.5,{speed:3.6,crosses:2})]),
    night('先守住快狼，再迎击披甲兽',[wolf(0.5,-3.2,'strafe',7.4),armor(3.5,{speed:4.0,crosses:2}),wolf(11,1.6)]),
    night('远排嚎叫需满蓄打断，迎击披甲兽',[howl(0.5,3.2),armor(6,{x:-1.6,speed:4.2,crosses:2}),...pack(11,1.6,3,6)]),
    night('矿道双翼突袭',[armor(0.5,{x:-1.6,crosses:1}),...runners(2.5),howl(5,-3.2),elite(8,1.6)]),
    night('守住矿道出口',[armor(0.5,{x:-1.6,crosses:1}),...pack(2,0,4),howl(5,3.2),armor(7.5,{x:1.6,crosses:0}),...runners(9.5)])]],
  ['内谷关隘','晶石采集员',[
    night('甲板掩护后排',[armor(0.5,{speed:3.7,crosses:2}),...pack(3.4,0,4)]),
    night('留意越过前排的快狼',[armor(0.5,{x:-1.6,crosses:1}),...runners(2.5),...runners(6.0)]),
    night('守住两翼',[armor(0.4,{x:-1.6,crosses:1}),breaker(2.2,1.6),howl(3.6,-3.2),...strongPack(5.6),elite(8.0,-1.6)]),
    night('重甲冲阵',[armor(0.5,{x:-1.6,crosses:1}),armor(3.8,{x:1.6,crosses:0}),...runners(5.2),howl(7.0,3.2),...strongPack(8.4),elite(10.4,1.6)]),
    night('关隘总攻',[armor(0.4,{x:-1.6,crosses:1}),breaker(2.2,0),howl(4.2,-3.2),...runners(6.0),...strongPack(8.2),armor(10.5,{x:1.6,crosses:0})])]],
  ['山口双塔','霜池蓝图',[
    night('为下一座营地积攒晶石',[...pack(0.5,-1.6,3),...pack(3.2,1.6,3)]),
    night('左塔来敌',[breaker(0.5,-1.6),...runners(2.2),elite(5.2,0),...pack(6.8,1.6,3)]),
    night('分兵守住两塔',[howl(0.5,-3.2),armor(2.2,{x:-1.6,crosses:1}),...pack(5.2,1.6,3),elite(7.6,-1.6),breaker(9.2,1.6)]),
    night('双塔合围',[armor(0.5,{x:-1.6,crosses:1}),breaker(2.6,1.6),...runners(4.6),howl(6.6,3.2),...strongPack(8.6),armor(10.6,{x:0,crosses:0})]),
    night('双塔最后一夜',[...runners(0.5),armor(2.2,{x:-1.6,crosses:1}),howl(4.2,-3.2),...strongPack(6.4),armor(8.8,{x:1.6,crosses:0}),breaker(10.4,0),elite(11.8,-1.6)])]],
  ['狼王巢口','战鼓手',[
    night('部署防线',[...pack(0.4,0,4),...runners(3.2)]),
    night('巢口守卫',[armor(0.5,{x:-1.6,crosses:1}),breaker(2.2,1.6),...strongPack(4.2),elite(7.2,1.6)]),
    night('啸谷前哨',[howl(0.5,-3.2),armor(2.5,{x:-1.6,crosses:1}),...runners(4.6),...strongPack(6.8),breaker(8.8,1.6)]),
    night('巢口精锐齐出',[armor(0.5,{x:-1.6,crosses:1}),breaker(2.2,1.6),howl(4.2,3.2),...runners(6.0),...strongPack(8.2),armor(10.2,{x:0,crosses:0}),elite(11.8,-1.6)]),
    night('狼王半血时召来援军',[{...wolf(0.5,0,'boss',3.4),hp:26},...runners(4.5),elite(7.5,-3.2),breaker(9.5,-1.6),armor(11.2,{x:1.6,crosses:1}),elite(12.6,3.2)],'boss')]],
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

// 星辉岛 3 阶 × 10 关精确配怪表：[灰狼数, 快狼对数, 赤眸, 嚎叫, 啃障, 披甲, 狼王]
// 节奏约束：横向全 10 关严格 1阶<2阶<3阶；纵向 C-1~C-4、C-6~C-10 严格递增无平台，1/2 阶 C-5 设中场狼王小高峰 + C-6 回气爽清
const CHALLENGE_WAVE_SPECS = {
  1: [
    [8, 2, 1, 0, 0, 0, 0],   // C-1: 14 HP
    [11, 2, 2, 0, 0, 0, 0],  // C-2: 19 HP
    [13, 3, 1, 0, 1, 0, 0],  // C-3: 25 HP
    [15, 4, 2, 0, 1, 0, 0],  // C-4: 31 HP
    [10, 3, 2, 0, 1, 0, 1],  // C-5: 50 HP (中场小高潮：单狼王突袭 + 快狼护卫)
    [20, 5, 4, 1, 1, 0, 0],  // C-6: 45 HP (战后回气爽清：纯密集群潮)
    [21, 5, 4, 1, 1, 1, 0],  // C-7: 51 HP
    [22, 6, 4, 1, 2, 1, 0],  // C-8: 58 HP
    [24, 6, 5, 2, 2, 1, 0],  // C-9: 65 HP
    [15, 6, 4, 1, 2, 1, 1],  // C-10: 77 HP (终局大高潮：单狼王 + 快狼群潮)
  ],
  2: [
    [0, 0, 2, 1, 0, 2, 0],   // C-1: 17 HP
    [0, 0, 3, 1, 0, 3, 0],   // C-2: 24 HP
    [0, 0, 3, 2, 1, 3, 0],   // C-3: 31 HP
    [0, 0, 4, 2, 1, 4, 0],   // C-4: 38 HP
    [0, 1, 2, 2, 1, 4, 1],   // C-5: 62 HP (中场小高潮：单狼王 + 重甲前锋)
    [0, 1, 5, 3, 2, 6, 0],   // C-6: 59 HP (战后回气：纯披甲阵列)
    [0, 2, 5, 3, 3, 7, 0],   // C-7: 70 HP
    [0, 2, 6, 4, 3, 8, 0],   // C-8: 80 HP
    [0, 2, 4, 3, 2, 7, 1],   // C-9: 90 HP (单狼王 + 重甲)
    [0, 2, 2, 3, 2, 7, 2],   // C-10: 112 HP (终局大高潮：双狼王 + 重甲壁垒)
  ],
  3: [
    [0, 1, 4, 1, 0, 2, 0],   // C-1: 23 HP
    [0, 1, 5, 1, 1, 3, 0],   // C-2: 34 HP
    [0, 2, 6, 2, 1, 4, 0],   // C-3: 46 HP
    [0, 2, 7, 2, 2, 5, 0],   // C-4: 57 HP
    [0, 2, 5, 2, 2, 4, 1],   // C-5: 74 HP (单狼王)
    [0, 2, 7, 3, 2, 5, 1],   // C-6: 86 HP (单狼王 + 重甲)
    [0, 2, 4, 2, 2, 5, 2],   // C-7: 103 HP (双狼王)
    [0, 2, 6, 3, 2, 6, 2],   // C-8: 115 HP (双狼王 + 重甲)
    [0, 3, 7, 3, 3, 6, 2],   // C-9: 123 HP (双狼王 + 全重甲)
    [0, 2, 2, 3, 2, 6, 3],   // C-10: 133 HP (三暗影狼王)
  ],
};

function createChallengeStage(nightNum, mod) {
  const tier = Math.max(0, nightNum - 1);
  const rank = mod.tier || 1;
  const speedScale = (1 + Math.min(0.24, tier * 0.02)) * (mod.speedMul || 1);
  const isFinalBoss = nightNum >= 10 && nightNum % 5 === 0;
  const specTable = CHALLENGE_WAVE_SPECS[rank] || CHALLENGE_WAVE_SPECS[1];
  const [packCount, runPairs, eliteCount, howlCount, breakerCount, armorCount, bossCount] = specTable[Math.min(specTable.length - 1, tier)];
  const spawns = [];
  // 全游戏严格守住同外形固定血量（灰狼1/赤眸2/嚎叫3/啃障4/披甲5/狼王26）
  const scaleWolf = (w) => ({
    ...w,
    speed: Number((w.speed * speedScale).toFixed(2)),
  });

  const duration = 13.5 + tier * 0.85;
  const spread = (count, start, end, fn) => {
    for (let i = 0; i < count; i++) {
      const ratio = count === 1 ? 0.5 : i / (count - 1);
      fn(start + (end - start) * ratio, i);
    }
  };

  // 狼王分路错开入场（1 只居中，2 只左右，3 只左中右）
  const bossLanes = bossCount === 1 ? [0] : bossCount === 2 ? [-1.6, 1.6] : [-3.2, 0, 3.2];
  for (let i = 0; i < bossCount; i++) {
    spawns.push({ ...wolf(0.5 + i * 2.4, bossLanes[i] || 0, 'boss', 3.4), hp: 26 });
  }

  // 灰狼按 3~4 只小群分批压上中间 3 列，凸显 1 阶群攻清杂节奏且避免单线遮挡
  if (packCount > 0) {
    const groups = Math.max(3, Math.ceil(packCount / 4));
    let rem = packCount;
    spread(groups, 0.5, duration - 1.2, (t, i) => {
      const n = Math.ceil(rem / (groups - i));
      rem -= n;
      const lane = CENTER_LANES[i % CENTER_LANES.length];
      spawns.push(...pack(t, lane, n, 6.8 + (nightNum >= 6 ? 0.4 : 0)));
    });
  }

  // 快狼成对外侧通道（±3.2）绕过拒马切入
  spread(runPairs, 1.4, duration - 0.6, (t) => spawns.push(...runners(t)));

  // 赤眸狼在 5 列间交错施压
  spread(eliteCount, 1.0, duration - 0.8, (t, i) => spawns.push(elite(t, BATTLE_LANES[(i * 2) % BATTLE_LANES.length])));

  // 披甲兽沿中间 3 列错开前压，避免前后死叠遮挡
  spread(armorCount, 1.2, duration - 0.5, (t, i) => spawns.push(armor(t, { x: CENTER_LANES[i % CENTER_LANES.length], crosses: nightNum >= 5 && i > 0 ? 0 : 1 })));

  // 嚎叫狼在外侧两列（±3.2）左右轮换呼援
  spread(howlCount, 2.4, duration - 0.4, (t, i) => spawns.push(howl(t, i % 2 === 0 ? 3.2 : -3.2)));

  // 啃障狼沿中间 3 列冲击拒马（2 只及以上时错开列位、节奏紧凑形成拆障威胁）
  spread(breakerCount, 2.2, Math.max(4.6, duration - 2.4), (t, i) => spawns.push(breaker(t, CENTER_LANES[(i + 1) % CENTER_LANES.length])));

  spawns.sort((a, b) => a.delay - b.delay);
  const crystalBudget = Math.min(26, 15 + nightNum + (rank - 1) * 2);
  return {
    name: `${mod.name} · 第 ${nightNum} 关`,
    subtitle: mod.desc,
    spawns: spawns.map(scaleWolf),
    kind: isFinalBoss ? 'boss' : nightNum % 5 === 0 ? 'elite' : 'normal',
    crystalDrop: buildCrystalDrop(spawns, crystalBudget, bossCount > 0),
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
export function campInterestSummary(extraCap = 0) {
  const extra = Math.max(0, Math.floor(Number(extraCap) || 0));
  const cap = INTEREST_MAX + extra;
  const note = extra > 0 ? `（基础 ${INTEREST_MAX} + 采集员 +${extra}）` : '';
  return `开战时每有 ${INTEREST_STEP} 晶石，过夜多得 ${INTEREST_PER_STEP}，最多 ${cap}${note}。`;
}
export function campInterestRule(extraCap = 0) {
  return campInterestSummary(extraCap) + ' 当晚拾取不计，留到下一夜才算。';
}
export const CAMP_INTEREST_SUMMARY = campInterestSummary(0);
export const CAMP_INTEREST_RULE = campInterestRule(0);
export function campInterestForBalance(balance, extraCap = 0) {
  return Math.min(INTEREST_MAX + Math.max(0, extraCap), Math.floor(balance / INTEREST_STEP) * INTEREST_PER_STEP);
}

// Use the settlement snapshot, since the current balance changes after each purchase.
export function campIncomeText(record, firstInterest = false) {
  const rule = campInterestSummary(record?.collectorInterestBonus || 0);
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
export function rollCrystalValue(bonus = 0, random = Math.random) {
  const r = random();
  return (r < 0.25 ? 2 : r < 0.60 ? 3 : r < 0.85 ? 4 : 5) + bonus;
}

export function rollChallengeCrystalValue(meanValue, random = Math.random) {
  const spread = Math.min(1.5, Math.max(0, meanValue - 1));
  const value = Math.max(1, meanValue + (2 * random() - 1) * spread);
  const lower = Math.floor(value);
  return lower + Number(random() < value - lower);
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
