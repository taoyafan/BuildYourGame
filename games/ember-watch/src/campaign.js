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
      piercingPair: [wolf(0,-0.48,'straight',0,{startZ:-8.4}), wolf(0,0.32,'straight',0,{startZ:-10.4})] },
    night('赤眸影狼可用蓄力或爆头击破',[elite(0.5), ...pack(4,1,2), elite(7)])]],
  ['林缘营地','拒马蓝图 · 防线位',[
    night('火把落在最前的影狼身边',[...pack(0.5,0,3,5).map(w=>({...w,startZ:-17})),wolf(4,-3),wolf(6,3)]),
    night('两拨狼群相继进入射程',[...pack(0.4,-1,3),...pack(3.8,1,3)]),
    night('留一矛给赤眸',[elite(0.5,-3),wolf(3,3),wolf(5,-2),elite(7,2)]),
    night('守住混合兽潮',[...pack(0.5,-1,3),elite(4),...strongPack(8)])]],
  ['石桥南端','震退强化蓝图',[
    night('两路在桥口汇合',[...pack(0.4,-2,3),...pack(2,2,3)]),
    night('拒马阻住中央冲锋',[...pack(0.4,0,4),...runners(6)]),
    night('啃障狼压肩后会撕咬木桩',[breaker(0.5),...pack(4,0,4)]),
    night('守住桥口的木桩',[breaker(0.5),breaker(3),...runners(5)])]],
  ['桥面','霜晶猎手 · 第二同伴位',[
    night('留意桥边的快狼',[...runners(0.5),...pack(4,0,3)]),
    night('啃障狼正在逼近',[breaker(0.5),...pack(3,0,3),elite(6)]),
    night('侧路正绕过木桩',[breaker(0.5),...runners(2),...runners(5),elite(7)])]],
  ['北岸桥头堡','范围标枪 · 每日挑战',[
    night('招募另一位携带的同伴',[...runners(0.5),...pack(3,0,4)]),
    night('借减速留住领头狼',[...pack(0.5,1,4),...runners(4),elite(6)]),
    night('两路夹击',[...runners(0.5),breaker(2),...strongPack(5)])]],
  ['峡谷入口','磁吸器',[
    night('声圈收拢前打断嚎叫',[howl(0.5),wolf(3,-2)]),
    night('远处呼援，近处冲锋',[howl(0.5),...pack(1,-1,4),elite(5)]),
    night('守住峡口',[howl(0.4),...runners(2),howl(5),...pack(6,0,3)])]],
  ['旧矿道','贯甲矛 / 重弩手 · 自选',[
    night('认准银色肩甲，侧身时命中有额外伤害',[{...armor(0.5),hp:3}]),
    night('先守住快狼，再迎击披甲兽',[wolf(0.5,-2,'strafe',7.4),{...armor(3.5),hp:4},wolf(11,2)]),
    night('打断嚎叫，再守住矿道出口',[howl(0.5),{...armor(7),hp:4,needClear:true},...pack(14,-1,2,6)])]],
  ['内谷关隘','余烬采集员',[
    night('甲板掩护后排',[armor(0.5),...pack(1.8,0,4)]),
    night('留意越过前排的快狼',[armor(0.5),...runners(2),...runners(5)]),
    night('守住两翼',[armor(0.4),breaker(2),howl(3),...strongPack(5)])]],
  ['山口双塔','霜池蓝图 · 第二防线位',[
    night('为下一座营地积攒余烬',[...pack(0.5,-2,3),...pack(3,2,3)]),
    night('左塔来敌',[breaker(0.5),...runners(2),elite(5)]),
    night('分兵守住两塔',[howl(0.5),armor(2),...pack(5,1,3)]),
    night('双塔最后一夜',[...runners(0.5),armor(2),howl(4),...strongPack(6)])]],
  ['狼王巢口','战鼓手',[
    night('部署防线',[...pack(0.4,0,4),...runners(3)]),
    night('巢口守卫',[armor(0.5),breaker(2),...strongPack(4)]),
    night('狼王半血时召来援军',[wolf(0.5,0,'boss',3.4),...runners(6),elite(10)],'boss')]],
].map(([name,reward,nights],i)=>({ id:i+1,name,reward,nights:nights.map((n,j)=>({...n,name:name+' · 第 '+(j+1)+' 夜'})) }));

export function dailyNights(date) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return [0,1,2].map((offset) => {
    const source = OUTPOSTS[1+(day+offset)%4].nights;
    return {...source[(day+offset)%source.length], name:'每日挑战 · 第 '+(offset+1)+' 夜'};
  });
}

// reward：击杀直接获得的余烬；crystalChance/crystalValue：雪地掉落的余烬晶石
export const ENEMY_STATS = {
  straight: { hp: 1, reward: 2, crystalChance: 0.3, crystalValue: 4, hitScale: 1 },
  strafe: { hp: 1, reward: 2, crystalChance: 0.3, crystalValue: 4, hitScale: 1 },
  elite: { hp: 2, reward: 3, crystalChance: 0.5, crystalValue: 6, hitScale: 1 },
  breaker: { hp: 4, reward: 5, crystalChance: 0.6, crystalValue: 5, hitScale: 1.18 },
  howler: { hp: 3, reward: 4, crystalChance: 0.5, crystalValue: 5, hitScale: 1 },
  armor: { hp: 5, reward: 6, crystalChance: 0.7, crystalValue: 5, hitScale: 1.25 },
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
