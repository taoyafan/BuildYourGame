// 永久操练按物品保存；机制蓝图本身仍是完整功能，只有实际部署的防线可操练。
export const TRAINING_GROUPS = [
  ['weapons','武器',['spear','blast','lance']],
  ['allies','同伴',['torch_thrower','frost_hunter','arbalest','drummer','collector','crow_scout']],
  ['defenses','防线蓝图',['spike_barricade','frost_pool','flame_gate','snare_traps']],
];
export const TRAINING_PRICES = [20,26,33,41,50,60,68,76,85,94,105,116,128,140,153,168,184,202,222,245];
export const LEGACY_TRAINING_PRICES = [55,90,140,195,255];
export const TRAINING_MILESTONES = [5,10,20];
export const TRAINING_IDS = TRAINING_GROUPS.flatMap(([, , ids])=>ids);
export const TRAINING_EFFECTS = {
  spear:['稳锋','满蓄直击多造成 0.35 伤害。','蓄满速度与回矛速度同步提升。','每投出 3 支标枪，下一支自动免费满蓄。'],
  blast:['稳锋','满蓄直击与爆炸伤害提高。','蓄满速度与回矛速度同步提升。','每投出 3 支标枪，下一支自动免费满蓄。'],
  lance:['稳锋','满蓄直击多造成 0.35 伤害。','蓄满速度与回矛速度同步提升。','每投出 3 支标枪，下一支自动免费满蓄。'],
  torch_thrower:['守火','火把伤害提高 8%。','开场投火更快，出手间隔缩短。','火把伤害再提高 15%，每第 3 枚附带强力击退。'],
  frost_hunter:['寒锋','冰矛伤害提高 8%。','开场投冰矛更快，出手间隔缩短。','每第 3 枚冰矛冻结非狼王敌人（狼王短暂僵直）。'],
  arbalest:['重矢','重弩伤害提高 8%。','更快射击；对重甲与狼王额外造成伤害。','对重甲与狼王伤害再提高 20%，每第 2 箭自带穿甲贯通。'],
  drummer:['长鸣','每次鼓舞额外延长 0.45 秒。','鼓舞再延长 0.35 秒。','鼓舞期间全队攻速再提高 12%，擂鼓震退前排普通狼。'],
  collector:['整车','每夜进营地额外带回 2 晶石。','每夜额外运回 1 晶石。','每夜再多带回 3 晶石，进营普通利息上限额外 +4。'],
  crow_scout:['夜羽','一趟可以多拾 1 颗晶石。','起飞更早，且每趟再多拾 1 颗。','拾晶额外晶石再 +1，每拾 3 颗触发一次范围强力啄击。'],
  spike_barricade:['固桩','普通狼多被拦 0.35 秒。','对普通狼的拦截再延长 0.18 秒。','每 6 秒触发一次强力震退拦截，反伤提高 25%。'],
  frost_pool:['冷境','霜池里普通狼移动更慢。','霜池的减速再增强。','霜池内敌人每 6 秒触发一次冰滑停顿，寒毒伤害提高 25%。'],
  flame_gate:['炽焰','烈焰门爆炸伤害提高 8%。','穿门火矛的爆炸伤害额外提高。','穿门火矛爆炸半径常驻扩大 25%，爆炸伤害再提高 15%。'],
  snare_traps:['绊牙','踩中捕兽夹时额外造成少量伤害。','捕兽夹夹住敌人的时间更长。','捕兽夹复位速度额外加快 25%，破甲与控制效果翻倍延长。'],
};
export function trainingLevel(data,id) {
  return Math.min(TRAINING_PRICES.length, Math.max(0,Math.floor(Number(data?.itemTraining?.[id])||0)));
}
export function trainingDamageMul(level) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  return 1 + 0.025 * lv;
}
export function trainingTempoMul(level) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  return 1 + 0.012 * lv;
}
export function trainingPower(level) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  const milestone = (lv >= 5 ? 1.10 : 1) * (lv >= 10 ? 1.15 : 1) * (lv >= 20 ? 1.25 : 1);
  return trainingDamageMul(lv) * trainingTempoMul(lv) * milestone;
}
export function trainingCostTo(level) {
  const lv = Math.min(TRAINING_PRICES.length, Math.max(0, Math.floor(Number(level) || 0)));
  return TRAINING_PRICES.slice(0, lv).reduce((sum, p) => sum + p, 0);
}
export function trainingRegularSummary(id, level) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  if (lv <= 0) return '每升 1 级均直接提升基础能力（普通升级即生效）';
  if (id === 'drummer') return `当前常规加成：鼓舞时长 +${(lv * 0.06).toFixed(2)}s · 攻速光环 +${(lv * 1.2).toFixed(1)}% · 增伤 +${(lv * 0.6).toFixed(1)}%`;
  if (id === 'collector') return `当前常规加成：每夜额外晶石 +${Math.floor(lv / 2)} · 进营利息上限 +${Math.ceil(lv / 2)}`;
  if (id === 'crow_scout') return `当前常规加成：拾晶飞速 +${(lv * 2.2).toFixed(1)}% · 啄击伤害 +${Math.round(lv * 3)}%`;
  if (id === 'spike_barricade') return `当前常规加成：拦截时长 +${(lv * 0.08).toFixed(2)}s · 反伤 +${(lv * 3.5).toFixed(1)}%`;
  if (id === 'frost_pool') return `当前常规加成：额外减速 +${(lv * 0.8).toFixed(1)}% · 寒毒伤 +${(lv * 3.5).toFixed(1)}%`;
  if (id === 'flame_gate') return `当前常规加成：爆炸伤害 +${(lv * 3.5).toFixed(1)}% · 爆炸半径 +${(lv * 0.04).toFixed(2)}m`;
  if (id === 'snare_traps') return `当前常规加成：夹住时长 +${(lv * 0.08).toFixed(2)}s · 复位速度 +${Math.round(lv * 2)}%`;
  if (['spear','blast','lance'].includes(id)) return `当前常规加成：伤害 +${Math.round(lv * 2.5)}% · 蓄满与回矛 +${(lv * 1.2).toFixed(1)}%`;
  return `当前常规加成：伤害 +${Math.round(lv * 2.5)}% · 出手频率 +${(lv * 1.2).toFixed(1)}%`;
}
export function legacyRefund(training) {
  return ['weapon','allies','defense'].reduce((sum,id)=>{
    const level=Math.min(LEGACY_TRAINING_PRICES.length,Math.max(0,Math.floor(Number(training?.[id])||0)));
    return sum+LEGACY_TRAINING_PRICES.slice(0,level).reduce((total,price)=>total+price,0);
  },0);
}
