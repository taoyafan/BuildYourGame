import {devSaveCase,devSaveKey} from './dev-save-case.js';
import { noteDiagnostic, noteBootSave } from './diagnostics.js';
import { loadContainerData, saveContainerData } from './platform.js';
import { getChallengeTier, CHALLENGE_MAX_TIER } from './campaign.js';
import { TRAINING_IDS, TRAINING_PRICES, legacyRefund, trainingLevel, trainingCostTo } from './item-training.js';

const KEY = devSaveKey('ember_watch_expedition_1');
const RUN_CHECKPOINT_KEY = devSaveKey('ember_watch_run_checkpoint_1');
export const ARMORY_PRICE = 5;
export const SUPPLY_PRICES = {drummer:5,flame_gate:7};
const LEGACY_SNARE_GOLD_PRICE = 5;
export const RECRUIT_POOL = ['crow_scout', 'triple_volley'];
export const RECRUIT_PITY = 50;
export const RECRUIT_BASE_RATE = .002;
export const RECRUIT_SINGLE_COST = 1;
export const RECRUIT_TEN_COST = 9;
const FOCUS_ODDS=.7;
const FIRST_CLEAR_TICKETS=2, STARS_PER_TICKET=6, ACHIEVEMENTS_PER_TICKET=3, CHALLENGE_TICKETS=2;
const CHALLENGE_TICKET_NIGHTS=3;
export function beijingDay(date=new Date()) {
  return new Date(date.getTime()+8*3600000).toISOString().slice(0,10);
}
const nonnegative=value=>Math.max(0,Math.floor(Number(value)||0));
const starTier=stars=>Math.floor((stars || []).reduce((sum,number)=>sum+nonnegative(number),0)/STARS_PER_TICKET);
export function buyTraining(p,id) {
  if (!p || p.cleared<6 || !TRAINING_IDS.includes(id)) return false;
  const owned=availableItems(p);
  if (![...owned.weapons,...owned.allies,...knownBlueprints(p)].includes(id)) return false;
  const level=trainingLevel(p,id), price=TRAINING_PRICES[level];
  if (!price || p.gold<price) return false;
  p.gold-=price;
  p.itemTraining[id]=level+1;
  saveExpedition(p);
  return true;
}
export function resetTraining(p,id) {
  if (!p || !TRAINING_IDS.includes(id)) return 0;
  const level = trainingLevel(p, id);
  if (level <= 0) return 0;
  const refund = trainingCostTo(level);
  p.gold += refund;
  delete p.itemTraining[id];
  saveExpedition(p);
  return refund;
}
export function syncAchievementTickets(p,unlockedCount) {
  if (!p) return 0;
  const earned=Math.floor(nonnegative(unlockedCount)/ACHIEVEMENTS_PER_TICKET);
  const tickets=Math.max(0,earned-p.achievementTicketTier);
  if (tickets) {
    p.achievementTicketTier=earned;
    p.tickets+=tickets;
    saveExpedition(p);
  }
  return tickets;
}
export const recruitFocusInfo = () => '点未拥有的传说设为心愿，出传说时更易命中心愿；保底必中。';
export function setRecruitFocus(p,id) {
  if (!RECRUIT_POOL.includes(id) || p.supplyOwned.includes(id)) return false;
  p.recruitFocus=p.recruitFocus===id?'':id;
  saveExpedition(p);
  return true;
}
export const ITEM_RARITY = {
  spear: 'common', hook: 'common', torch_thrower: 'common', frost_hunter: 'common', spike_barricade: 'common',
  blast: 'rare', lance: 'rare', magnet: 'rare', arbalest: 'rare', collector: 'rare', drummer: 'rare',
  frost_pool: 'rare', knockback: 'rare', snare_traps: 'rare', flame_gate: 'rare',
  crow_scout: 'legendary', triple_volley: 'legendary',
};
export const ITEM_NAMES = {
  spear:'微光标枪', blast:'范围标枪', lance:'贯甲矛', hook:'拾取钩爪', magnet:'磁吸器',
  torch_thrower:'火把掷手', frost_hunter:'霜晶猎手', arbalest:'重弩手', collector:'晶石采集员', drummer:'战鼓手',
  crow_scout:'拾晶鸦',
  spike_barricade:'拒马', frost_pool:'霜池', knockback:'震退蓝图', triple_volley:'三连齐射蓝图',
  snare_traps:'捕兽夹蓝图', flame_gate:'烈焰门蓝图',
};

export function rewardIcon(postId) {
  return ['coin','torch_thrower','spike_barricade','frost_hunter','knockback','blast','magnet',null,'collector','frost_pool','snare_traps'][postId];
}

function markNewGear(p,id) {
  if(id) p.newGear=[id,...(p.newGear||[]).filter(item=>item!==id)];
}

export function availableItems(p) {
  const c = p.cleared;
  const supply = Array.isArray(p.supplyOwned) ? p.supplyOwned : [];
  return {
    weapons:['spear', ...(c>=5?['blast']:[]), ...(p.armory.includes('lance')?['lance']:[])],
    tools:['hook', ...(c>=6?['magnet']:[])],
    allies:[
      ...(c>=1?['torch_thrower']:[]),
      ...(c>=3?['frost_hunter']:[]),
      ...p.armory.filter(id=>id==='arbalest'),
      ...(c>=8?['collector']:[]),
      ...(supply.includes('drummer')?['drummer']:[]),
      ...(supply.includes('crow_scout')?['crow_scout']:[]),
    ],
    defenses:[...(c>=2?['spike_barricade']:[]), ...(c>=9?['frost_pool']:[])],
  };
}
export function slotCount(p) { return p.cleared >= 3 || availableItems(p).allies.length >= 2 ? 4 : 1; }

export function blueprintCapacity(p) {
  return p.cleared >= 2 || p.supplyOwned?.some(id=>['snare_traps','flame_gate','triple_volley'].includes(id)) ? 3 : 0;
}
export function knownBlueprints(p) {
  const supply = Array.isArray(p.supplyOwned) ? p.supplyOwned : [];
  return [
    ...availableItems(p).defenses,
    ...(p.cleared >= 4 || p.legacyKnockback ? ['knockback'] : []),
    ...(supply.includes('snare_traps') ? ['snare_traps'] : []),
    ...(supply.includes('flame_gate') ? ['flame_gate'] : []),
    ...(supply.includes('triple_volley') ? ['triple_volley'] : []),
  ];
}

// Keep holes before occupied slots so moving or removing one item never shifts the others.
function trimSlots(slots) {
  while(slots.length && !slots.at(-1)) slots.pop();
  return slots;
}
function normalizeSlots(raw, allowed, capacity, exclude='') {
  const seen=new Set(exclude?[exclude]:[]);
  return trimSlots(Array.from({length:Math.min(raw.length,capacity)},(_,index)=>{
    const id=raw[index];
    if(!allowed.includes(id)||seen.has(id))return '';
    seen.add(id);
    return id;
  }));
}
function firstFreeSlot(slots, capacity) {
  for(let i=0;i<capacity;i++) if(!slots[i])return i;
  return -1;
}
function putInFreeSlot(slots,id,capacity) {
  if(slots.includes(id))return;
  const index=firstFreeSlot(slots,capacity);
  if(index>=0)slots[index]=id;
}
export function editLoadoutSlots(slots, id, capacity, target=null) {
  const from=slots.indexOf(id);
  const to=target ?? (from>=0?from:firstFreeSlot(slots,capacity));
  if(to<0||to>=capacity)return null;
  const next=Array.from({length:Math.max(slots.length,to+1)},(_,i)=>slots[i]||'');
  if(from===to)next[to]='';
  else{
    if(from>=0)next[from]=next[to];
    next[to]=id;
  }
  return trimSlots(next);
}

function normalize(data = {}) {
  // Retired slot walkthroughs must not swallow the next supply or weapon lesson.
  const guides=[data.guide,...(Array.isArray(data.guideQueue) ? data.guideQueue : [])]
    .filter(id=>['leader','blueprints','reserve','weapon','frontPlan','magnet'].includes(id));
  const p = {
    cleared: Math.min(10,Math.max(0,Math.floor(Number(data.cleared)||0))),
    stars: Array.from({ length: 10 }, (_, i) => {
      const v = Array.isArray(data.stars) ? Math.floor(Number(data.stars[i]) || 0) : 0;
      return Math.max(0, Math.min(3, v));
    }),
    gold: Math.max(0,Math.floor(Number(data.gold)||0)), thirdSlot:Boolean(data.thirdSlot),
    armory:['lance','arbalest'].filter(id=>Array.isArray(data.armory)&&data.armory.includes(id)),
    supplyOwned:['crow_scout','triple_volley','snare_traps','flame_gate','drummer'].filter(id=>Array.isArray(data.supplyOwned)&&data.supplyOwned.includes(id)),
    finalBlueprintV1:data.finalBlueprintV1 === true,
    fourthSlot:Boolean(data.thirdSlot && data.fourthSlot),
    extraBlueprint:data.extraBlueprint === true || (!Array.isArray(data.blueprints) && data.cleared >= 3),
    legacyKnockback: data.cleared===3 && (data.legacyKnockback ?? true),
    frontPlan:'', newGear:[],
    supplyLessonDone: data.supplyLessonDone ?? (data.cleared>=4 && !(Array.isArray(data.guideQueue) && data.guideQueue.includes('supply')) && data.guide!=='supply'),
    magnetHintDone: Boolean(data.magnetHintDone),
    magnetTried: Boolean(data.magnetTried),
    blueprints:[], seen:Array.isArray(data.seen) ? [...new Set(data.seen.filter(id=>typeof id==='string'))] : [],
    guide:guides.shift() || '', guideQueue:guides,
    armorySeen:Boolean(data.armorySeen),
    interestSeen:Boolean(data.interestSeen),
    followGiftClaimed:Boolean(data.followGiftClaimed),
    followHintDismissed:Boolean(data.followHintDismissed),
    lastNoteGiftDay:typeof data.lastNoteGiftDay==='string'?data.lastNoteGiftDay:'',
    weapon:data.weapon, tool:data.tool, party:[], updated:Number(data.updated)||0,
    lastDraw:typeof data.lastDraw==='string'?data.lastDraw:'',
    recruitPity:Math.max(0,Math.floor(Number(data.recruitPity)||0)),
    lastEndlessBonusDay:typeof data.lastEndlessBonusDay==='string'?data.lastEndlessBonusDay:'',
    bestEndlessNight:Math.max(0,Math.floor(Number(data.bestEndlessNight)||0)),
    challengeClearedTier:Math.min(CHALLENGE_MAX_TIER,Math.max(
      Math.floor(Number(data.challengeClearedTier)||0),
      Math.floor(Number(data.bestEndlessNight)||0) >= 10 ? 1 : 0
    )),
    selectedChallengeTier:1,
    battleSeconds:Math.max(0,Math.floor(Number(data.battleSeconds)||0)),
  };
  p.selectedChallengeTier = Math.max(1, Math.min(Math.min(CHALLENGE_MAX_TIER, p.challengeClearedTier + 1), Math.floor(Number(data.selectedChallengeTier) || (p.challengeClearedTier + 1))));
  const tier=starTier(p.stars);
  const hasTickets=typeof data.tickets==='number' && Number.isFinite(data.tickets);
  p.tickets=hasTickets?nonnegative(data.tickets):p.cleared*FIRST_CLEAR_TICKETS+tier;
  p.starTicketTier=hasTickets?Math.min(tier,nonnegative(data.starTicketTier ?? tier)):tier;
  p.achievementTicketTier=nonnegative(data.achievementTicketTier);
  p.lastChallengeTicketDay=typeof data.lastChallengeTicketDay==='string'?data.lastChallengeTicketDay:'';
  p.recruitFocus=RECRUIT_POOL.includes(data.recruitFocus) && !p.supplyOwned.includes(data.recruitFocus) ? data.recruitFocus : '';
  p.evolutionHintSeen=Boolean(data.evolutionHintSeen);
  p.upgradeGuideDone=Boolean(data.upgradeGuideDone);
  const migrated=data.itemTraining && typeof data.itemTraining==='object' && !Array.isArray(data.itemTraining);
  const refund=migrated?0:legacyRefund(data.training);
  p.gold+=refund;
  p.trainingRefundNotice=refund || nonnegative(data.trainingRefundNotice);
  p.itemTraining=Object.fromEntries(TRAINING_IDS.filter(id=>trainingLevel(data,id)>0)
    .map(id=>[id,trainingLevel(data,id)]));
  const known = knownBlueprints(p);
  if(p.cleared>=4 && known.includes(data.frontPlan)) p.frontPlan=data.frontPlan;
  p.blueprints=normalizeSlots(Array.isArray(data.blueprints)?data.blueprints:known,known,blueprintCapacity(p),p.frontPlan);
  const items = availableItems(p);
  const owned=new Set([...items.weapons,...items.tools,...items.allies,...known]);
  if(Array.isArray(data.newGear)) p.newGear=[...new Set(data.newGear)].filter(id=>owned.has(id));
  if (!items.weapons.includes(p.weapon)) p.weapon='spear';
  if (!items.tools.includes(p.tool)) p.tool='hook';
  p.party=Array.isArray(data.party)
    ? normalizeSlots(data.party,items.allies,slotCount(p))
    : items.allies.slice(0,slotCount(p));
  return p;
}
function appendAlly(p, id) {
  if (!id || !availableItems(p).allies.includes(id) || p.party.includes(id)) return;
  putInFreeSlot(p.party,id,slotCount(p));
}
export class ExpeditionReadError extends Error {
  constructor(readOnlyCleared=null) {
    super('存档读取未确认');
    this.readOnlyCleared=readOnlyCleared;
  }
}
const KNOWN=KEY+'_known_progress';
const LEGACY_ACTIVE=KEY+'_active_v2';
const OLD_PAUSE_MARK=KEY+'_backup_paused_v1';
let currentTapKey=null,currentTapBytes=null;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const validTapSave=p=>Number.isInteger(p?.cleared)&&p.cleared>=0&&p.cleared<=10;
function markKnown(p) {
  if(globalThis.__EMBER_TAPTAP__===true&&validTapSave(p)&&(p.cleared>0||p.gold>0||p.tickets>0||
    p.battleSeconds>0||p.armory?.length||p.supplyOwned?.length)){
    try{localStorage.setItem(KNOWN,'1');}catch{}
  }
}
function readLocal(key=KEY) {
  let raw;
  try { raw=localStorage.getItem(key); }
  catch { return {state:'read-error'}; }
  if(raw===null)return {state:'missing',raw};
  try{
    const data=JSON.parse(raw);
    if(validTapSave(data))return {data,raw,state:'valid'};
  }catch{}
  return {state:'invalid',raw};
}
function readTapCurrent(){
  // A private older build may have explicitly selected this record. Keep
  // honoring it as the sole current save instead of rolling its players back.
  const legacy=readLocal(LEGACY_ACTIVE);
  if(legacy.state!=='missing')return {...legacy,key:LEGACY_ACTIVE};
  return {...readLocal(KEY),key:KEY};
}
function openTapCurrent(local,attempt) {
  currentTapKey=local.key;
  currentTapBytes=local.raw;
  noteBootSave('已读到存档',performance.now(),'attempt '+attempt+' · web valid');
  return local.data;
}
function detectTapHistory() {
  if(localStorage.getItem(KNOWN)!==null || localStorage.getItem(OLD_PAUSE_MARK)!==null)return 'marker';
  if(localStorage.getItem(RUN_CHECKPOINT_KEY)!==null)return 'checkpoint';
  const achievementRaw=localStorage.getItem(devSaveKey('ember_watch_profile_v1'));
  if(achievementRaw!==null){
    const a=JSON.parse(achievementRaw);
    // 投矛教学首杀后立即退出可能只留下这一项成就，尚未守完第一夜。
    if(a?.schema===2 && a.bestWave===0 && a.unlocked?.first_kill===true &&
      Object.keys(a.unlocked).length===1)return 'none';
    if(a && (Number(a.bestWave)>0 || Object.values(a.unlocked||{}).some(v=>v===true)))return 'achievements';
  }
  return 'none';
}
export const hasConfirmedTapProfile=()=>currentTapKey!==null&&currentTapBytes!==null;
async function loadTapExpeditionData() {
  currentTapKey=null; currentTapBytes=null;
  let detail='',uncertainDetail='';
  const pauses=[0,160,400,850];
  for(let i=0;i<pauses.length;i++){
    if(pauses[i])await delay(pauses[i]);
    const local=readTapCurrent(), attempt=i+1;
    if(local.state==='valid')return openTapCurrent(local,attempt);
    detail='attempt '+attempt+' · web '+local.state;
    if(local.state!=='missing'){uncertainDetail=detail;continue;}
    let hasHistory;
    try{hasHistory=detectTapHistory();}
    catch{uncertainDetail=detail+' · history unreadable';continue;}
    detail+=' · history '+hasHistory;
    if(hasHistory!=='none'){uncertainDetail=detail;continue;}
    if(uncertainDetail)continue;
    // The authoritative local store reported no record and no trustworthy
    // history signal. Legacy file availability must not gate a new player.
    if(i===pauses.length-1){
      currentTapKey=KEY;currentTapBytes=null;
      noteBootSave('未找到存档',performance.now(),detail);
      return {};
    }
  }
  noteBootSave('启动读档未确认',performance.now(),uncertainDetail||detail);
  throw new ExpeditionReadError();
}
function reportTapWriteFailure(reason){
  noteDiagnostic('存档','当前进度未能保存 · '+reason);
  if(typeof window!=='undefined')window.dispatchEvent(new Event('ember:primary-save-failed'));
}
function saveTapCurrent(p) {
  if(!currentTapKey){reportTapWriteFailure('主档未确认');return false;}
  try {
    if(currentTapKey===KEY && (localStorage.getItem(LEGACY_ACTIVE)!==null||
      (currentTapBytes===null&&detectTapHistory()!=='none'))){
      reportTapWriteFailure('发现已有进度，未覆盖');return false;
    }
    if(localStorage.getItem(currentTapKey)!==currentTapBytes){
      reportTapWriteFailure('主档已变动，未覆盖');return false;
    }
    const updated=Date.now(), raw=JSON.stringify({...p,updated});
    localStorage.setItem(currentTapKey,raw);
    if(localStorage.getItem(currentTapKey)!==raw){
      reportTapWriteFailure('写入后读回不一致');return false;
    }
    currentTapBytes=raw; p.updated=updated; markKnown(p);
    if(typeof window!=='undefined')window.dispatchEvent(new Event('ember:primary-saved'));
    return true;
  } catch {
    reportTapWriteFailure('本地写入或确认失败');return false;
  }
}
export function getCurrentCloudSnapshot(){
  if(PLATFORM_CLOUD_DISABLED()||!currentTapKey||currentTapBytes===null)return null;
  const local=readLocal(currentTapKey);
  if(local.raw!==currentTapBytes||local.state!=='valid')return null;
  return local.data;
}
function PLATFORM_CLOUD_DISABLED(){return globalThis.__EMBER_TAPTAP__!==true||isDevSandbox();}
export function canRestoreCloudToEmpty(){return !PLATFORM_CLOUD_DISABLED()&&currentTapKey===KEY&&currentTapBytes===null;}
export function restoreCloudToEmpty(profile){
  if(!canRestoreCloudToEmpty()||!validTapSave(profile)||(profile.cleared===0&&!profile.gold&&!profile.tickets&&!profile.battleSeconds))return false;
  try { if(localStorage.getItem(RUN_CHECKPOINT_KEY)!==null)return false; } catch { return false; }
  const restored=normalize(profile);
  return saveTapCurrent(restored)?restored:false;
}
export function chooseCloudProgress(cloud,expectedLocal){
  if(PLATFORM_CLOUD_DISABLED()||!currentTapKey||!currentTapBytes||!validTapSave(cloud))return false;
  const old=readLocal(currentTapKey);
  if(old.raw!==currentTapBytes||JSON.stringify(old.data)!==JSON.stringify(expectedLocal))return false;
  const recovered=normalize(cloud), reserve=KEY+'_cloud_conflict_recovery_v1';
  try{
    if(localStorage.getItem(RUN_CHECKPOINT_KEY)!==null)return false;
    // Never quietly replace an earlier undelivered recovery record.
    const prior=localStorage.getItem(reserve);
    if(prior!==null&&prior!==old.raw)return false;
    if(prior===null){
      localStorage.setItem(reserve,old.raw);
      if(localStorage.getItem(reserve)!==old.raw)return false;
    }
  }catch{return false;}
  return saveTapCurrent(recovered)?recovered:false;
}
export async function loadExpedition() {
  let data;
  if(globalThis.__EMBER_TAPTAP__===true) data=await loadTapExpeditionData();
  else {
    const {data:local}=readLocal();
    const saved=(await loadContainerData(KEY)).data;
    data=(saved && (!local || saved.updated>=local.updated) ? saved : local)||{};
  }
  const legacyFinish=Number(data.cleared)>=10 && data.finalBlueprintV1!==true;
  // The old final reward was implicit in the cleared count, not in the owned list.
  const profile=normalize(legacyFinish ? {...data,supplyOwned:[...(Array.isArray(data.supplyOwned)?data.supplyOwned:[]),'drummer']} : data);
  if (legacyFinish && grantFinalBlueprint(profile)) saveExpedition(profile);
  return profile;
}
let devSandbox = false;
export function setDevSandbox(enabled) { devSandbox = Boolean(enabled); }
export function isDevSandbox() { return devSandbox || !!devSaveCase; }
export function makeDevPreset(kind) {
  if (kind !== 'max') return normalize({});
  return normalize({
    cleared: 10,
    stars: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
    gold: 9999, tickets:99, itemTraining:{blast:20,torch_thrower:10,frost_hunter:5,spike_barricade:10},
    armory: ['lance', 'arbalest'],
    supplyOwned: ['crow_scout', 'triple_volley', 'snare_traps', 'flame_gate', 'drummer'], finalBlueprintV1:true,
    weapon: 'blast',
    tool: 'magnet',
    party: ['torch_thrower', 'frost_hunter', 'arbalest', 'drummer'],
    blueprints: ['spike_barricade', 'frost_pool', 'knockback'],
    seen: ['elite', 'breaker', 'howler', 'armor', 'boss'],
  });
}

let pending = Promise.resolve();
export function saveExpedition(p) {
  if (devSandbox) return;
  if(globalThis.__EMBER_TAPTAP__===true)return saveTapCurrent(p);
  p.updated=Date.now();
  const snapshot=JSON.parse(JSON.stringify(p));
  try {localStorage.setItem(KEY,JSON.stringify(snapshot));}
  catch {noteDiagnostic('存档','写入局外存档失败');}
  pending=pending.catch(()=>false).then(()=>saveContainerData(KEY,snapshot));
}
function grantFinalBlueprint(p) {
  if(p.cleared<10 || p.finalBlueprintV1) return false;
  p.finalBlueprintV1=true;
  if(p.supplyOwned.includes('snare_traps')) p.gold+=LEGACY_SNARE_GOLD_PRICE;
  else {
    p.supplyOwned.push('snare_traps');
    markNewGear(p,'snare_traps');
  }
  return true;
}
export function settleExpedition(p,post,won,kills,nights,daily,heartsLeft=0,challengeTier=1) {
  const today = beijingDay();
  if (!won && kills <= 0 && nights <= 0) {
    return { income: 0, tickets: 0, first: false, firstTierClear: false, tierFirstGold: 0, endlessBonus: 0, earnedStars: 0, firstPerfect: false, perfectBonus: 0 };
  }
  if (daily) {
    const tierCfg = getChallengeTier(challengeTier);
    const tier = tierCfg.tier;
    const firstTierClear = won && tier > (p.challengeClearedTier || 0);
    const firstToday = p.lastEndlessBonusDay !== today;
    const bonus = firstToday ? 15 : 0;
    const tierFirstGold = firstTierClear ? tierCfg.firstGold : 0;
    const tierFirstTickets = firstTierClear ? tierCfg.firstTickets : 0;
    const income = kills + (tierCfg.goldPerNight || 4) * nights + bonus + tierFirstGold;
    p.gold += income;
    if (firstToday) p.lastEndlessBonusDay = today;
    const rankScore = nights > 0 ? (tier - 1) * 10 + Math.min(10, nights) : 0;
    if (rankScore > p.bestEndlessNight) p.bestEndlessNight = rankScore;
    if (firstTierClear) {
      p.challengeClearedTier = tier;
      p.selectedChallengeTier = Math.min(CHALLENGE_MAX_TIER, tier + 1);
    }
    const dailyTickets = nights >= CHALLENGE_TICKET_NIGHTS && p.lastChallengeTicketDay !== today ? CHALLENGE_TICKETS : 0;
    if (dailyTickets) p.lastChallengeTicketDay = today;
    const tickets = dailyTickets + tierFirstTickets;
    if (tickets) p.tickets += tickets;
    saveExpedition(p);
    return { income, tickets, first:false, firstTierClear, tierFirstGold, endlessBonus:bonus, earnedStars:0, firstPerfect:false, perfectBonus:0 };
  }
  const first=won && post===p.cleared+1;
  const finalBlueprintRefund=first && post===10 && !p.finalBlueprintV1 && p.supplyOwned.includes('snare_traps') ? LEGACY_SNARE_GOLD_PRICE : 0;
  const earnedStars = won ? Math.max(1, Math.min(3, Math.floor(Number(heartsLeft) || 1))) : 0;
  const prevStars = (Array.isArray(p.stars) && p.stars[post - 1]) || 0;
  const firstPerfect = won && earnedStars === 3 && prevStars < 3;
  const perfectBonus = firstPerfect ? 15 : 0;
  const postBonus = Math.max(0, post - 1) * (won ? 3 : 1);
  const firstBonus = first ? 5 + Math.max(0, post - 1) * 2 : 0;
  const income = kills + 2 * nights + (won ? 5 : 0) + postBonus + firstBonus + perfectBonus;
  p.gold+=income;
  if (won && Array.isArray(p.stars) && earnedStars > prevStars) {
    p.stars[post - 1] = earnedStars;
  }
  if(first) {
    p.cleared=post;
    if(post===10) grantFinalBlueprint(p);
    else markNewGear(p,rewardIcon(post));
    const newlyUnlockedAlly = { 1: 'torch_thrower', 3: 'frost_hunter', 8: 'collector' }[post];
    if (newlyUnlockedAlly) appendAlly(p, newlyUnlockedAlly);
    // First barricade goes in by hand. Later unlocks fill a free wagon space.
    const newlyUnlocked = {9:'frost_pool',10:'snare_traps'}[post];
    if(post===4 && !p.frontPlan) {
      p.frontPlan='knockback';
      p.blueprints=trimSlots(p.blueprints.map(id=>id===p.frontPlan?'':id));
    }
    if (newlyUnlocked && p.frontPlan!==newlyUnlocked) putInFreeSlot(p.blueprints,newlyUnlocked,blueprintCapacity(p));
    const guidesByPost = {
      1: ['leader'],
      2: ['blueprints'],
      3: ['reserve'],
      4: ['frontPlan'],
      5: ['weapon'],
      6: ['magnet'],
    }[post];
    if (guidesByPost && guidesByPost.length) {
      p.guide = guidesByPost[0];
      p.guideQueue = guidesByPost.slice(1);
    }
  }
  const newTier=starTier(p.stars);
  const tickets=(first?FIRST_CLEAR_TICKETS:0)+Math.max(0,newTier-p.starTicketTier);
  p.starTicketTier=Math.max(p.starTicketTier,newTier);
  p.tickets+=tickets;
  saveExpedition(p);
  return { income, tickets, first, finalBlueprintRefund, endlessBonus:0, earnedStars, firstPerfect, perfectBonus };
}

export function advanceGuide(p) {
  if (Array.isArray(p.guideQueue) && p.guideQueue.length) {
    p.guide = p.guideQueue.shift();
  } else {
    p.guide = '';
  }
  saveExpedition(p);
  return p.guide;
}

export function claimArmory(p,id,price) {
  if(p.cleared<7 || !['lance','arbalest'].includes(id) || p.armory.includes(id) || p.tickets<price) return false;
  p.armory.push(id);
  markNewGear(p,id);
  p.tickets-=price;
  if (p.armory.length === 1) p.armorySeen = false;
  if (id === 'arbalest') appendAlly(p, 'arbalest');
  saveExpedition(p);
  return true;
}

export function buySupplyItem(p, id) {
  const price = SUPPLY_PRICES[id];
  if (!price || p.supplyOwned.includes(id) || p.tickets < price) return false;
  p.tickets -= price;
  p.supplyOwned.push(id);
  markNewGear(p,id);
  if (id === 'drummer') appendAlly(p, 'drummer');
  else if (id==='flame_gate' && p.frontPlan!==id) putInFreeSlot(p.blueprints,id,blueprintCapacity(p));
  saveExpedition(p);
  return true;
}

export function getRecruitPoolStatus(p) {
  const missing = RECRUIT_POOL.filter(id => !p.supplyOwned.includes(id));
  return { items: [...RECRUIT_POOL], missing, allOwned: missing.length === 0 };
}

export function canClaimFollowGift(p) {
  return Boolean(p && p.cleared >= 4 && !p.followGiftClaimed);
}

// Each platform uses the same extra draw slot. WeChat has no social prerequisite.
export function freeRecruitMode(p, dailyRecruitBonus = false) {
  if (!p || p.cleared < 4) return null;
  const today = beijingDay();
  if (p.lastDraw !== today) return 'daily';
  return dailyRecruitBonus && p.lastNoteGiftDay !== today ? 'bonus10' : null;
}

export function canClaimDailyShareGift(p) {
  return Boolean(p && p.cleared >= 4 && p.lastNoteGiftDay !== beijingDay());
}

export const canClaimDailyNoteGift = canClaimDailyShareGift;

export function doRecruit(p, mode = 'daily') {
  const today = beijingDay();
  const poolStatus = getRecruitPoolStatus(p);
  let count = 1;
  if (mode === 'daily') {
    if (p.lastDraw === today) return null;
    p.lastDraw = today;
    count = 10;
  } else if (mode === 'ticket1') {
    if (poolStatus.allOwned || p.tickets < RECRUIT_SINGLE_COST) return null;
    p.tickets -= RECRUIT_SINGLE_COST;
    count = 1;
  } else if (mode === 'ticket10') {
    if (poolStatus.allOwned || p.tickets < RECRUIT_TEN_COST) return null;
    p.tickets -= RECRUIT_TEN_COST;
    count = 10;
  } else if (mode === 'follow10') {
    if (p.followGiftClaimed) return null;
    p.followGiftClaimed = true;
    count = 10;
  } else if (mode === 'bonus10') {
    if (freeRecruitMode(p, true) !== 'bonus10') return null;
    p.lastNoteGiftDay = today;
    count = 10;
  } else if (mode === 'note10' || mode === 'share10') {
    if (p.lastNoteGiftDay === today || (mode === 'share10' && !canClaimDailyShareGift(p))) return null;
    p.lastNoteGiftDay = today;
    count = 10;
  } else {
    return null;
  }

  const results = [];
  const newItems = [];
  let totalGold = 0;

  for (let i = 0; i < count; i++) {
    const missing = RECRUIT_POOL.filter(id => !p.supplyOwned.includes(id));
    const guaranteed=p.recruitPity + 1 >= RECRUIT_PITY;
    const hit=missing.length>0 && (guaranteed || Math.random()<Math.min(1,RECRUIT_BASE_RATE+Math.max(0,p.recruitPity+1-40)*.02));
    if (hit) {
      const focus=missing.includes(p.recruitFocus)?p.recruitFocus:'';
      const picked=focus?(guaranteed || Math.random()<FOCUS_ODDS?focus:missing.find(id=>id!==focus)||focus):
        missing[Math.floor(Math.random()*missing.length)];
      p.recruitPity = 0;
      if (picked===focus) p.recruitFocus='';
      p.supplyOwned.push(picked);
      if (picked === 'crow_scout') {
        appendAlly(p, 'crow_scout');
      } else if (picked==='triple_volley' && p.frontPlan!==picked) {
        putInFreeSlot(p.blueprints,picked,blueprintCapacity(p));
      }
      markNewGear(p,picked);
      newItems.push(picked);
      results.push({ type: 'item', id: picked });
    } else {
      if (missing.length > 0) p.recruitPity++;
      const gold = 5 + Math.floor(Math.random() * 6);
      p.gold += gold;
      totalGold += gold;
      results.push({ type: 'gold', amount: gold });
    }
  }

  saveExpedition(p);
  return { mode, count, results, newItems, totalGold, pityAfter: p.recruitPity };
}

export function doDailyRecruit(p) {
  const res = doRecruit(p, 'daily');
  return res ? res.results[0] : null;
}

export function recordBattleTime(p, seconds) {
  const add = Math.max(0, Math.floor(seconds));
  if (add > 0) {
    p.battleSeconds += add;
    saveExpedition(p);
  }
  return p.battleSeconds;
}

export function saveRunCheckpoint(data) {
  if (devSandbox) return;
  try {
    localStorage.setItem(RUN_CHECKPOINT_KEY, JSON.stringify({ ...data, savedAt: Date.now() }));
  } catch { noteDiagnostic('存档','写入本局断点失败'); }
}

export function loadRunCheckpoint() {
  if (devSandbox) return null;
  try {
    const raw = localStorage.getItem(RUN_CHECKPOINT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || typeof data.waveIndex !== 'number') return null;
    return data;
  } catch {
    noteDiagnostic('存档','读取本局断点失败');
    return null;
  }
}

export function clearRunCheckpoint() {
  if (devSandbox) return;
  try { localStorage.removeItem(RUN_CHECKPOINT_KEY); } catch { noteDiagnostic('存档','清除本局断点失败'); }
}
