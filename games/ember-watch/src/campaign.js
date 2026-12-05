// 大关「雪原前哨」：10 个小关、敌人属性与局内余烬经济
// 第 1–5 关沿用 0.2.x 的 5 波内容与难度（排行榜“最高关数”与旧“最高波次”保持可比）

export const LEVELS = [
  {
    name: '第 1 关 · 远雾异动',
    subtitle: '按住屏幕拖动瞄准，松手投掷',
    kind: 'normal',
    tutorial: true,
    spawns: [
      // 教学段：第 1 只从左侧慢速靠近、出场 16 米（实测这个距离「准星对准狼身」恰好能中，是新手最自然的直觉）、起跳点 7 米（比正式狼更晚起跳，扑击更短）；扑空不扣心，补一只继续，直到击杀
      { delay: 0.8, x: -3.0, type: 'straight', speed: 1.5, startZ: -9.8, pounceZ: -0.8, tutorial: true },
      // 钩爪教学一完成（或晶石补完都没抓）立刻刷出；16 米在射程内，起跳点后移到 7 米留出可投时间，速度回到正常
      { delay: 0.0, x: -2.6, type: 'straight', speed: 6.2, startZ: -9.8, pounceZ: -0.8, needKills: 1, needHook: true },
      { delay: 0.0, x: 2.8, type: 'straight', speed: 6.4, needKills: 2 },
    ],
  },
  {
    name: '第 2 关 · 绕行猎群',
    subtitle: '轻点雪地上的余烬晶石，甩钩爪抢回来',
    kind: 'normal',
    spawns: [
      { delay: 0.8, x: -2.6, type: 'strafe', speed: 7.3 },
      { delay: 2.6, x: 2.8, type: 'straight', speed: 7.7 },
      { delay: 4.6, x: 0.3, type: 'strafe', speed: 7.5 },
      { delay: 6.2, x: -3.5, type: 'straight', speed: 8.0 },
      { delay: 7.6, x: 3.2, type: 'straight', speed: 8.2 },
    ],
  },
  {
    name: '第 3 关 · 赤眸突袭',
    subtitle: '赤眸精英狼需 2 矛，爆头或蓄满可一发秒杀',
    kind: 'normal',
    spawns: [
      { delay: 0.7, x: -3.2, type: 'straight', speed: 8.1 },
      { delay: 2.0, x: 3.2, type: 'strafe', speed: 7.9 },
      { delay: 3.6, x: 0.0, type: 'elite', speed: 7.1 },
      { delay: 5.5, x: -2.4, type: 'strafe', speed: 8.3 },
      { delay: 6.8, x: 2.8, type: 'straight', speed: 8.6 },
      { delay: 8.4, x: -0.6, type: 'elite', speed: 7.5 },
    ],
  },
  {
    name: '第 4 关 · 狼群合围',
    subtitle: '多路同时逼近，发挥你的构筑联动！',
    kind: 'normal',
    spawns: [
      { delay: 0.6, x: -3.6, type: 'straight', speed: 8.4 },
      { delay: 1.5, x: 3.6, type: 'straight', speed: 8.4 },
      { delay: 2.8, x: -1.4, type: 'strafe', speed: 8.2 },
      { delay: 3.9, x: 1.6, type: 'elite', speed: 7.4 },
      { delay: 5.4, x: -3.0, type: 'strafe', speed: 8.6 },
      { delay: 6.3, x: 3.0, type: 'straight', speed: 8.9 },
      { delay: 7.6, x: -0.4, type: 'elite', speed: 7.7 },
      { delay: 8.8, x: 2.2, type: 'strafe', speed: 8.8 },
    ],
  },
  {
    name: '第 5 关 · 头狼现身',
    subtitle: '头狼血厚且会佯扑，趁它后撤时爆头！',
    kind: 'elite',
    spawns: [
      { delay: 0.6, x: -3.5, type: 'straight', speed: 8.8 },
      { delay: 1.3, x: 0.0, type: 'straight', speed: 8.9 },
      { delay: 2.0, x: 3.5, type: 'straight', speed: 8.8 },
      { delay: 3.2, x: -2.2, type: 'elite', speed: 7.6 },
      { delay: 4.1, x: 2.2, type: 'elite', speed: 7.6 },
      { delay: 5.4, x: -3.4, type: 'strafe', speed: 9.0 },
      { delay: 6.1, x: 3.4, type: 'strafe', speed: 9.0 },
      { delay: 7.0, x: 0.2, type: 'straight', speed: 9.4 },
      { delay: 8.0, x: -1.6, type: 'strafe', speed: 9.1 },
      { delay: 8.8, x: 1.8, type: 'straight', speed: 9.3 },
      { delay: 9.8, x: 0.0, type: 'elite', speed: 8.0 },
      { delay: 11.2, x: 0.0, type: 'alpha', speed: 6.6 },
    ],
  },
  {
    name: '第 6 关 · 雪丘伏击',
    subtitle: '绕行狼成群出没，留意左右两侧',
    kind: 'normal',
    spawns: [
      { delay: 0.6, x: -3.0, type: 'strafe', speed: 8.8 },
      { delay: 1.4, x: 3.0, type: 'strafe', speed: 8.8 },
      { delay: 2.6, x: 0.0, type: 'straight', speed: 9.2 },
      { delay: 3.6, x: -1.8, type: 'elite', speed: 7.8 },
      { delay: 4.8, x: 2.6, type: 'strafe', speed: 9.0 },
      { delay: 5.8, x: -3.4, type: 'straight', speed: 9.4 },
      { delay: 6.9, x: 1.2, type: 'strafe', speed: 9.1 },
      { delay: 8.0, x: 3.4, type: 'straight', speed: 9.5 },
      { delay: 9.0, x: -0.8, type: 'elite', speed: 8.0 },
      { delay: 10.2, x: 0.6, type: 'strafe', speed: 9.3 },
    ],
  },
  {
    name: '第 7 关 · 双路夹击',
    subtitle: '两侧同时扑来，先处理更近的那只',
    kind: 'normal',
    spawns: [
      { delay: 0.6, x: -3.4, type: 'straight', speed: 9.0 },
      { delay: 0.6, x: 3.4, type: 'straight', speed: 9.0 },
      { delay: 2.4, x: -2.8, type: 'strafe', speed: 9.2 },
      { delay: 2.4, x: 2.8, type: 'strafe', speed: 9.2 },
      { delay: 4.2, x: -1.6, type: 'elite', speed: 8.0 },
      { delay: 4.2, x: 1.6, type: 'elite', speed: 8.0 },
      { delay: 6.2, x: -3.4, type: 'straight', speed: 9.6 },
      { delay: 6.2, x: 3.4, type: 'straight', speed: 9.6 },
      { delay: 8.2, x: 0.0, type: 'strafe', speed: 9.4 },
      { delay: 9.4, x: -2.0, type: 'straight', speed: 9.6 },
      { delay: 9.4, x: 2.0, type: 'straight', speed: 9.6 },
      { delay: 11.0, x: 0.0, type: 'elite', speed: 8.4 },
    ],
  },
  {
    name: '第 8 关 · 头狼再临',
    subtitle: '头狼率群压境，别被它的佯扑骗了',
    kind: 'elite',
    spawns: [
      { delay: 0.6, x: -3.2, type: 'strafe', speed: 9.2 },
      { delay: 1.6, x: 3.2, type: 'straight', speed: 9.4 },
      { delay: 2.6, x: 0.0, type: 'elite', speed: 8.2 },
      { delay: 3.8, x: -2.2, type: 'straight', speed: 9.6 },
      { delay: 4.8, x: 0.0, type: 'alpha', speed: 7.0 },
      { delay: 5.8, x: 2.4, type: 'strafe', speed: 9.4 },
      { delay: 7.0, x: -3.4, type: 'straight', speed: 9.8 },
      { delay: 8.0, x: 1.4, type: 'elite', speed: 8.4 },
      { delay: 9.2, x: -1.2, type: 'strafe', speed: 9.6 },
      { delay: 10.4, x: 3.4, type: 'straight', speed: 9.8 },
      { delay: 11.6, x: -0.4, type: 'elite', speed: 8.6 },
    ],
  },
  {
    name: '第 9 关 · 狂潮前夜',
    subtitle: '狼王降临前的最后一波，稳住！',
    kind: 'normal',
    spawns: [
      { delay: 0.5, x: -3.5, type: 'straight', speed: 9.6 },
      { delay: 1.1, x: 3.5, type: 'straight', speed: 9.6 },
      { delay: 1.9, x: 0.0, type: 'strafe', speed: 9.4 },
      { delay: 2.9, x: -2.0, type: 'elite', speed: 8.4 },
      { delay: 3.7, x: 2.0, type: 'elite', speed: 8.4 },
      { delay: 4.8, x: -3.2, type: 'strafe', speed: 9.8 },
      { delay: 5.6, x: 3.2, type: 'strafe', speed: 9.8 },
      { delay: 6.6, x: 0.0, type: 'alpha', speed: 7.2 },
      { delay: 7.6, x: -1.4, type: 'straight', speed: 10.0 },
      { delay: 8.4, x: 1.4, type: 'straight', speed: 10.0 },
      { delay: 9.4, x: -2.8, type: 'elite', speed: 8.6 },
      { delay: 10.4, x: 2.8, type: 'strafe', speed: 9.8 },
      { delay: 11.4, x: 0.0, type: 'straight', speed: 10.2 },
      { delay: 12.4, x: -0.8, type: 'strafe', speed: 10.0 },
    ],
  },
  {
    name: '第 10 关 · 暗影狼王',
    subtitle: '狼王头部是弱点，半血时会召唤狼群！',
    kind: 'boss',
    spawns: [
      { delay: 1.2, x: 0.0, type: 'boss', speed: 3.4 },
      { delay: 4.0, x: -3.2, type: 'straight', speed: 9.0 },
      { delay: 7.5, x: 3.2, type: 'strafe', speed: 9.2 },
      { delay: 11.0, x: -2.4, type: 'elite', speed: 8.2 },
      { delay: 14.5, x: 2.4, type: 'straight', speed: 9.4 },
      { delay: 18.0, x: -3.0, type: 'strafe', speed: 9.4 },
      { delay: 21.5, x: 3.0, type: 'elite', speed: 8.4 },
    ],
  },
];

// reward：击杀直接获得的余烬；crystalChance/crystalValue：雪地掉落的余烬晶石
export const ENEMY_STATS = {
  straight: { hp: 1, reward: 2, crystalChance: 0.3, crystalValue: 4, hitScale: 1 },
  strafe: { hp: 1, reward: 2, crystalChance: 0.3, crystalValue: 4, hitScale: 1 },
  elite: { hp: 2, reward: 3, crystalChance: 0.5, crystalValue: 6, hitScale: 1 },
  alpha: { hp: 5, reward: 6, crystalChance: 1, crystalValue: 10, hitScale: 1.3 },
  boss: { hp: 18, reward: 15, crystalChance: 1, crystalValue: 15, hitScale: 1.75 },
};

export const HEADSHOT_BONUS = 1;
export const AIR_KILL_BONUS = 2;
export const BOSS_SUMMON_COUNT = 4;

export const SHOP_OFFER_COUNT = 4;
export const SHOP_REFRESH_BASE = 5;
export const SHOP_REFRESH_STEP = 3;
// 每拥有 1 级强化，卡牌价格上涨 25%，保证一局买不齐、需要取舍
export const PRICE_GROWTH = 0.25;

export function getCardPrice(card, ownedCounts) {
  let owned = 0;
  for (const k in ownedCounts) owned += ownedCounts[k];
  return Math.round(card.cost * (1 + PRICE_GROWTH * owned));
}
export const HEAL_ITEM = { id: 'campfire_heal', icon: '❤️', name: '篝火疗伤', tag: '恢复', cost: 10, desc: '恢复 1 颗心（上限 3）。' };
