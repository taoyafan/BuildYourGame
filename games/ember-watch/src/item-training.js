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
  spear:['稳锋','满蓄直击多造成 0.35 伤害。','回矛速度提高。','买到本局进阶后，每夜首矛可直接满蓄。'],
  blast:['稳锋','满蓄直击与爆炸伤害提高。','回矛速度提高。','买到本局进阶后，每夜首矛可直接满蓄。'],
  lance:['稳锋','满蓄直击多造成 0.35 伤害。','回矛速度提高。','买到本局进阶后，每夜首矛可直接满蓄。'],
  torch_thrower:['守火','火把伤害提高 8%。','开场投火更快，出手间隔缩短。','买到本局进阶后，每夜首枚火把对普通狼造成强力击退。'],
  frost_hunter:['寒锋','冰矛伤害提高 8%。','开场投冰矛更快，出手间隔缩短。','买到本局进阶后，每夜首枚冰矛让命中的非狼王敌人长时间冻结。'],
  arbalest:['重矢','重弩伤害提高 8%。','更快射击；对正面重甲额外造成伤害。','买到本局进阶后，每夜首箭可连续贯穿最多 4 只狼。'],
  drummer:['长鸣','每次鼓舞额外延长 0.45 秒。','鼓舞再延长 0.35 秒。','买到本局进阶后，每夜首次擂鼓震退前排普通狼。'],
  collector:['整车','每夜进营地额外带回 2 晶石。','每夜额外运回 1 晶石。','买到本局进阶后，进营时若原有晶石不超过 8，再补 3。'],
  crow_scout:['夜羽','一趟可以多拾 1 颗晶石。','起飞更早，且每趟再多拾 1 颗。','每拾 3 颗晶石，强化下一次普通啄击。本局已选进阶时，满载一趟额外积 1 次啄击进度，不额外发晶石。'],
  spike_barricade:['固桩','普通狼多被拦 0.35 秒。','对普通狼的拦截再延长 0.18 秒。','买到本局进阶后，每夜首次拦住普通狼时将其震退。'],
  frost_pool:['冷境','霜池里普通狼移动更慢。','霜池的减速再增强。','买到本局进阶后，每夜首只踏入的普通狼短暂停步。'],
  flame_gate:['炽焰','烈焰门爆炸伤害提高 8%。','穿门火矛的爆炸伤害额外提高。','买到本局进阶后，每夜第一次满蓄火矛扩大爆炸范围并击退普通狼。'],
  snare_traps:['绊牙','踩中捕兽夹时额外造成少量伤害。','捕兽夹夹住敌人的时间更长。','买到本局进阶后，每夜首只踩中的披甲兽失去正面减伤更久。'],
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
  const milestone = (lv >= 5 ? 1.08 : 1) * (lv >= 10 ? 1.10 : 1) * (lv >= 20 ? 1.12 : 1);
  return trainingDamageMul(lv) * trainingTempoMul(lv) * milestone;
}
export function trainingCostTo(level) {
  const lv = Math.min(TRAINING_PRICES.length, Math.max(0, Math.floor(Number(level) || 0)));
  return TRAINING_PRICES.slice(0, lv).reduce((sum, p) => sum + p, 0);
}
export function trainingRegularSummary(id, level) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  if (lv <= 0) return '每升 1 级均直接提升基础能力（普通升级即生效）';
  if (id === 'drummer') return `当前常规加成：鼓舞时长 +${(lv * 0.05).toFixed(2)}s · 攻速光环 +${Math.round(lv * 0.8)}%`;
  if (id === 'collector') return `当前常规加成：每夜额外晶石 +${Math.floor(lv / 2)}（每 2 级 +1）`;
  if (id === 'spike_barricade') return `当前常规加成：拦截时长 +${(lv * 0.06).toFixed(2)}s · 反伤 +${Math.round(lv * 2.5)}%`;
  if (id === 'frost_pool') return `当前常规加成：额外减速 +${(lv * 0.6).toFixed(1)}% · 寒毒伤 +${Math.round(lv * 2.5)}%`;
  const speedLabel = ['spear','blast','lance'].includes(id) ? '回矛速度' : '出手频率';
  return `当前常规加成：伤害 +${Math.round(lv * 2.5)}% · ${speedLabel} +${Math.round(lv * 1.2)}%`;
}
export function legacyRefund(training) {
  return ['weapon','allies','defense'].reduce((sum,id)=>{
    const level=Math.min(LEGACY_TRAINING_PRICES.length,Math.max(0,Math.floor(Number(training?.[id])||0)));
    return sum+LEGACY_TRAINING_PRICES.slice(0,level).reduce((total,price)=>total+price,0);
  },0);
}
