import { loadContainerData, saveContainerData } from './xhs-bridge.js';

const KEY = 'ember_watch_expedition_1';
export const THIRD_SLOT_PRICE = 90;
export const ARMORY_PRICE = 65;
export const ITEM_NAMES = {
  spear:'微光标枪', blast:'范围标枪', lance:'贯甲矛', hook:'拾取钩爪', magnet:'磁吸器',
  torch_thrower:'火把掷手', frost_hunter:'霜晶猎手', arbalest:'重弩手', collector:'余烬采集员', drummer:'战鼓手',
  spike_barricade:'拒马', frost_pool:'霜池', knockback:'震退蓝图',
};

export function availableItems(p) {
  const c = p.cleared;
  return {
    weapons:['spear', ...(c>=5?['blast']:[]), ...(p.armory.includes('lance')?['lance']:[])],
    tools:['hook', ...(c>=6?['magnet']:[])],
    allies:[...(c>=1?['torch_thrower']:[]), ...(c>=4?['frost_hunter']:[]), ...p.armory.filter(id=>id==='arbalest'), ...(c>=8?['collector']:[]), ...(c>=10?['drummer']:[])],
    defenses:[...(c>=2?['spike_barricade']:[]), ...(c>=9?['frost_pool']:[])],
  };
}
export function slotCount(p) { return p.thirdSlot ? 3 : p.cleared>=4 ? 2 : 1; }

function normalize(data = {}) {
  const p = {
    cleared: Math.min(10,Math.max(0,Math.floor(Number(data.cleared)||0))),
    gold: Math.max(0,Math.floor(Number(data.gold)||0)), thirdSlot:Boolean(data.thirdSlot),
    armory:['lance','arbalest'].filter(id=>Array.isArray(data.armory)&&data.armory.includes(id)),
    weapon:data.weapon, tool:data.tool, party:[], updated:Number(data.updated)||0,
    lastDraw:typeof data.lastDraw==='string'?data.lastDraw:'',
  };
  const items = availableItems(p);
  if (!items.weapons.includes(p.weapon)) p.weapon='spear';
  if (!items.tools.includes(p.tool)) p.tool='hook';
  const previous=Array.isArray(data.party)?data.party:[];
  p.party=[...new Set([...previous,...items.allies])].filter(id=>items.allies.includes(id)).slice(0,slotCount(p));
  return p;
}
export async function loadExpedition() {
  let local;
  try { local=JSON.parse(localStorage.getItem(KEY)); } catch {}
  const remote=await loadContainerData(KEY);
  const saved=remote.data;
  return normalize((saved && (!local || saved.updated>=local.updated) ? saved : local)||{});
}
let pending = Promise.resolve();
export function saveExpedition(p) {
  p.updated=Date.now();
  const snapshot=JSON.parse(JSON.stringify(p));
  try { localStorage.setItem(KEY,JSON.stringify(snapshot)); } catch {}
  pending=pending.catch(()=>false).then(()=>saveContainerData(KEY,snapshot));
}
export function settleExpedition(p,post,won,kills,nights,daily) {
  const first=won && !daily && post===p.cleared+1;
  const income=kills+2*nights+(won?5:0)+(first?5:0);
  p.gold+=income;
  if(first) {
    p.cleared=post;
    p.party=normalize(p).party;
  }
  saveExpedition(p);
  return {income,first};
}

export function claimArmory(p,id,price) {
  if(p.cleared<7 || !['lance','arbalest'].includes(id) || p.armory.includes(id) || p.gold<price) return false;
  p.armory.push(id);
  p.gold-=price;
  p.party=normalize(p).party;
  saveExpedition(p);
  return true;
}
