import { loadContainerData, saveContainerData } from './xhs-bridge.js';

const KEY = 'ember_watch_expedition_1';
const RUN_CHECKPOINT_KEY = 'ember_watch_run_checkpoint_1';
export const THIRD_SLOT_PRICE = 90;
export const FOURTH_SLOT_PRICE = 150;
export const BLUEPRINT_SLOT_PRICE = 60;
export const ARMORY_PRICE = 90;
export const SUPPLY_PRICES = { snare_traps: 120, flame_gate: 180 };
export const RECRUIT_POOL = ['crow_scout', 'triple_volley'];
export const RECRUIT_PITY = 30;
export const RECRUIT_BASE_RATE = 0.04;
export const RECRUIT_SINGLE_COST = 40;
export const RECRUIT_TEN_COST = 360;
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

export function availableItems(p) {
  const c = p.cleared;
  const supply = Array.isArray(p.supplyOwned) ? p.supplyOwned : [];
  return {
    weapons:['spear', ...(c>=5?['blast']:[]), ...(p.armory.includes('lance')?['lance']:[])],
    tools:['hook', ...(c>=6?['magnet']:[])],
    allies:[
      ...(c>=1?['torch_thrower']:[]),
      ...(c>=4?['frost_hunter']:[]),
      ...p.armory.filter(id=>id==='arbalest'),
      ...(c>=8?['collector']:[]),
      ...(c>=10?['drummer']:[]),
      ...(supply.includes('crow_scout')?['crow_scout']:[]),
    ],
    defenses:[...(c>=2?['spike_barricade']:[]), ...(c>=9?['frost_pool']:[])],
  };
}
export function slotCount(p) { return p.fourthSlot ? 4 : p.thirdSlot ? 3 : p.cleared>=4 ? 2 : 1; }

export function blueprintCapacity(p) {
  return Number(p.cleared >= 2) + Number(p.cleared >= 9) + Number(p.extraBlueprint);
}
export function knownBlueprints(p) {
  const supply = Array.isArray(p.supplyOwned) ? p.supplyOwned : [];
  return [
    ...availableItems(p).defenses,
    ...(p.cleared >= 3 ? ['knockback'] : []),
    ...(supply.includes('snare_traps') ? ['snare_traps'] : []),
    ...(supply.includes('flame_gate') ? ['flame_gate'] : []),
    ...(supply.includes('triple_volley') ? ['triple_volley'] : []),
  ];
}

function normalize(data = {}) {
  const p = {
    cleared: Math.min(10,Math.max(0,Math.floor(Number(data.cleared)||0))),
    stars: Array.from({ length: 10 }, (_, i) => {
      const v = Array.isArray(data.stars) ? Math.floor(Number(data.stars[i]) || 0) : 0;
      return Math.max(0, Math.min(3, v));
    }),
    gold: Math.max(0,Math.floor(Number(data.gold)||0)), thirdSlot:Boolean(data.thirdSlot),
    armory:['lance','arbalest'].filter(id=>Array.isArray(data.armory)&&data.armory.includes(id)),
    supplyOwned:['crow_scout','triple_volley','snare_traps','flame_gate'].filter(id=>Array.isArray(data.supplyOwned)&&data.supplyOwned.includes(id)),
    fourthSlot:Boolean(data.thirdSlot && data.fourthSlot),
    extraBlueprint:data.extraBlueprint === true || (!Array.isArray(data.blueprints) && data.cleared >= 3),
    blueprints:[], seen:Array.isArray(data.seen) ? [...new Set(data.seen.filter(id=>typeof id==='string'))] : [],
    guide:typeof data.guide === 'string' ? data.guide : '',
    guideQueue:Array.isArray(data.guideQueue) ? data.guideQueue.filter(g=>typeof g==='string') : [],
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
    battleSeconds:Math.max(0,Math.floor(Number(data.battleSeconds)||0)),
  };
  const known = knownBlueprints(p);
  p.blueprints = [...new Set(Array.isArray(data.blueprints) ? data.blueprints : known)]
    .filter(id => known.includes(id)).slice(0,blueprintCapacity(p));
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
let devSandbox = false;
export function setDevSandbox(enabled) { devSandbox = Boolean(enabled); }
export function isDevSandbox() { return devSandbox; }
export function makeDevPreset(kind) {
  if (kind === 'fresh') return normalize({});
  if (kind === 'post7') {
    return normalize({
      cleared: 6,
      stars: [3, 3, 3, 3, 3, 3, 0, 0, 0, 0],
      gold: 800,
      thirdSlot: true,
      fourthSlot: true,
      extraBlueprint: true,
      armory: [],
      supplyOwned: ['snare_traps', 'flame_gate'],
      weapon: 'blast',
      tool: 'magnet',
      party: ['torch_thrower', 'frost_hunter'],
      blueprints: ['spike_barricade', 'knockback'],
      seen: ['elite', 'breaker'],
    });
  }
  return normalize({
    cleared: 10,
    stars: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
    gold: 9999,
    thirdSlot: true,
    fourthSlot: true,
    extraBlueprint: true,
    armory: ['lance', 'arbalest'],
    supplyOwned: ['crow_scout', 'triple_volley', 'snare_traps', 'flame_gate'],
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
  p.updated=Date.now();
  const snapshot=JSON.parse(JSON.stringify(p));
  try { localStorage.setItem(KEY,JSON.stringify(snapshot)); } catch {}
  pending=pending.catch(()=>false).then(()=>saveContainerData(KEY,snapshot));
}
export function settleExpedition(p,post,won,kills,nights,daily,heartsLeft=0) {
  const today = new Date().toLocaleDateString('en-CA');
  if (daily) {
    const firstToday = p.lastEndlessBonusDay !== today;
    const bonus = firstToday ? 15 : 0;
    const income = kills + 3 * nights + bonus;
    p.gold += income;
    if (firstToday) p.lastEndlessBonusDay = today;
    if (nights > p.bestEndlessNight) p.bestEndlessNight = nights;
    saveExpedition(p);
    return { income, first: false, endlessBonus: bonus, earnedStars: 0, firstPerfect: false, perfectBonus: 0 };
  }
  const first=won && post===p.cleared+1;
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
    p.party=normalize(p).party;
    const newlyUnlocked = {2:'spike_barricade',3:'knockback',9:'frost_pool'}[post];
    if (newlyUnlocked && p.blueprints.length < blueprintCapacity(p)) p.blueprints.push(newlyUnlocked);
    const guidesByPost = {
      1: ['leader'],
      2: ['blueprints'],
      3: ['bp_unlock'],
      4: ['reserve', 'supply'],
      5: ['weapon', 'endless'],
    }[post];
    if (guidesByPost && guidesByPost.length) {
      p.guide = guidesByPost[0];
      p.guideQueue = guidesByPost.slice(1);
    }
  }
  saveExpedition(p);
  return { income, first, endlessBonus: 0, earnedStars, firstPerfect, perfectBonus };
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
  if(p.cleared<7 || !['lance','arbalest'].includes(id) || p.armory.includes(id) || p.gold<price) return false;
  p.armory.push(id);
  p.gold-=price;
  if (p.armory.length === 1) p.armorySeen = false;
  p.party=normalize(p).party;
  saveExpedition(p);
  return true;
}

export function buySupplyItem(p, id) {
  const price = SUPPLY_PRICES[id];
  if (!price || p.supplyOwned.includes(id) || p.gold < price) return false;
  p.gold -= price;
  p.supplyOwned.push(id);
  if ((id === 'snare_traps' || id === 'flame_gate' || id === 'triple_volley') && p.blueprints.length < blueprintCapacity(p)) {
    p.blueprints.push(id);
  }
  saveExpedition(p);
  return true;
}

export function buySlot(p, kind) {
  if (kind === 'third') {
    if (p.thirdSlot || p.cleared < 4 || p.gold < THIRD_SLOT_PRICE) return false;
    p.gold -= THIRD_SLOT_PRICE;
    p.thirdSlot = true;
    p.party = [...new Set([...p.party, ...availableItems(p).allies])].slice(0, slotCount(p));
    saveExpedition(p);
    return true;
  }
  if (kind === 'fourth') {
    if (!p.thirdSlot || p.fourthSlot || availableItems(p).allies.length < 4 || p.gold < FOURTH_SLOT_PRICE) return false;
    p.gold -= FOURTH_SLOT_PRICE;
    p.fourthSlot = true;
    p.party = [...new Set([...p.party, ...availableItems(p).allies])].slice(0, 4);
    saveExpedition(p);
    return true;
  }
  if (kind === 'blueprint') {
    if (p.extraBlueprint || p.gold < BLUEPRINT_SLOT_PRICE) return false;
    p.gold -= BLUEPRINT_SLOT_PRICE;
    p.extraBlueprint = true;
    saveExpedition(p);
    return true;
  }
  return false;
}

export function getRecruitPoolStatus(p) {
  const missing = RECRUIT_POOL.filter(id => !p.supplyOwned.includes(id));
  return { items: [...RECRUIT_POOL], missing, allOwned: missing.length === 0 };
}

export function canClaimFollowGift(p) {
  return Boolean(p && p.cleared >= 4 && !p.followGiftClaimed);
}

export function canClaimDailyNoteGift(p) {
  if (!p || p.cleared < 4) return false;
  const today = new Date().toLocaleDateString('en-CA');
  return p.lastNoteGiftDay !== today;
}

export function doRecruit(p, mode = 'daily') {
  const today = new Date().toLocaleDateString('en-CA');
  const poolStatus = getRecruitPoolStatus(p);
  let count = 1;
  if (mode === 'daily') {
    if (p.lastDraw === today) return null;
    p.lastDraw = today;
    count = 1;
  } else if (mode === 'gold1') {
    if (poolStatus.allOwned || p.gold < RECRUIT_SINGLE_COST) return null;
    p.gold -= RECRUIT_SINGLE_COST;
    count = 1;
  } else if (mode === 'gold10') {
    if (poolStatus.allOwned || p.gold < RECRUIT_TEN_COST) return null;
    p.gold -= RECRUIT_TEN_COST;
    count = 10;
  } else if (mode === 'follow10') {
    if (p.followGiftClaimed) return null;
    p.followGiftClaimed = true;
    count = 10;
  } else if (mode === 'note10') {
    if (p.lastNoteGiftDay === today) return null;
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
    const hit = missing.length > 0 && (p.recruitPity + 1 >= RECRUIT_PITY || Math.random() < RECRUIT_BASE_RATE);
    if (hit) {
      const picked = missing[Math.floor(Math.random() * missing.length)];
      p.recruitPity = 0;
      p.supplyOwned.push(picked);
      if (picked === 'crow_scout') {
        p.party = normalize(p).party;
      } else if (picked === 'triple_volley' && p.blueprints.length < blueprintCapacity(p)) {
        p.blueprints.push(picked);
      }
      newItems.push(picked);
      results.push({ type: 'item', id: picked });
    } else {
      if (missing.length > 0) p.recruitPity++;
      const gold = 8 + Math.floor(Math.random() * 8);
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
  } catch {}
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
    return null;
  }
}

export function clearRunCheckpoint() {
  if (devSandbox) return;
  try { localStorage.removeItem(RUN_CHECKPOINT_KEY); } catch {}
}
