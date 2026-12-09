import { OUTPOSTS, CHALLENGE_STAGE_COUNT, getDailyChallengeMod } from './campaign.js';
import { sound } from './audio.js';
import { triggerHaptic } from './xhs-bridge.js';
import { unlockAchievement } from './achievements.js';
import { openShareModal, openFollowGuide } from './share-follow.js';
import {
  ITEM_NAMES, ITEM_RARITY, availableItems, slotCount, knownBlueprints, blueprintCapacity,
  BLUEPRINT_SLOT_PRICE, FOURTH_SLOT_PRICE, THIRD_SLOT_PRICE, ARMORY_PRICE,
  SUPPLY_PRICES, RECRUIT_POOL, RECRUIT_PITY, RECRUIT_SINGLE_COST, RECRUIT_TEN_COST,
  getRecruitPoolStatus, canClaimFollowGift, canClaimDailyNoteGift,
  saveExpedition, advanceGuide, claimArmory, buySupplyItem, buySlot, doRecruit,
} from './expedition.js';

const kit = {
  spear: '按住拖动瞄准，松手投矛。蓄满可贯穿。',
  blast: '命中爆开火焰，灼伤周围狼群。',
  lance: '贯穿正面甲板，直伤披甲兽。',
  hook: '轻点雪地晶石，把晶石钩回手边。',
  magnet: '轻点战场，一次吸回落点周围一片晶石。',
  torch_thrower: '向领头狼投火把，灼伤周围狼群。',
  frost_hunter: '自动投出霜晶，减速领头影狼。',
  arbalest: '自动发射重弩，优先射击披甲兽。',
  collector: '部署后，每夜进营地额外获得 8 晶石。',
  drummer: '周期擂鼓，短时加快同伴攻击。',
  crow_scout: '周期飞出自动拾取战场晶石，并啄伤附近小怪。',
  spike_barricade: '阻住中路普通狼；啃障狼咬三口拆毁。',
  frost_pool: '经过池面的敌人持续减速。',
  knockback: '满蓄命中时震退附近敌人，打断啃障与嚎叫。',
  triple_volley: '满蓄松手额外甩出 2 支伴随标枪。',
  snare_traps: '雪道中段埋设 3 枚捕兽夹，定身踩中影狼 2 秒。',
  flame_gate: '雪道立起烈焰门，标枪穿门即点燃爆开火海。',
};
// 同一套程序绘制的纹章用于配队、补给、营地商店与战斗 HUD；品类由外框形状与剪影区分，颜色留给稀有度。
function itemKind(id) {
  if (['spear','blast','lance'].includes(id)) return '武器';
  if (['hook','magnet'].includes(id)) return '副具';
  if (['spike_barricade','knockback','frost_pool','triple_volley','flame_gate','snare_traps'].includes(id)) return '蓝图';
  if (['torch_radius','torch_haste','rapid_pierce','swift_throw','spear_pouch','campfire_heal','sharp_spear','war_rally'].includes(id)) return '营地';
  return '同伴';
}
function itemTag(id) {
  if (id === 'spike_barricade' || id === 'frost_pool' || id === 'flame_gate' || id === 'snare_traps') return '防线';
  if (id === 'knockback' || id === 'triple_volley') return '强化';
  return itemKind(id);
}
export function paintCoinBadge(parent, size = 16) {
  const canvas = document.createElement('canvas');
  canvas.width = 40; canvas.height = 40;
  canvas.style.width = size + 'px';
  canvas.style.height = size + 'px';
  canvas.className = 'coin-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  ctx.beginPath(); ctx.arc(20, 20, 17, 0, Math.PI * 2); ctx.fillStyle = '#e2b458'; ctx.fill();
  ctx.lineWidth = 2.6; ctx.strokeStyle = '#ffe7a6'; ctx.stroke();
  ctx.beginPath(); ctx.arc(20, 20, 12, 0, Math.PI * 2); ctx.strokeStyle = '#9b6f26'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#fff0bd';
  ctx.beginPath(); ctx.moveTo(20, 10); ctx.lineTo(28, 20); ctx.lineTo(20, 30); ctx.lineTo(12, 20); ctx.closePath(); ctx.fill();
  parent.appendChild(canvas);
}
export function insignia(parent, id, category=itemKind(id)) {
  const canvas=document.createElement('canvas');
  canvas.width=80; canvas.height=64;
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  const polygon=(points,color)=>{
    ctx.fillStyle=color; ctx.beginPath(); ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath(); ctx.fill();
  };
  const line=(points,color,width)=>{
    ctx.beginPath(); ctx.strokeStyle=color; ctx.lineWidth=width;
    ctx.lineCap='round'; ctx.lineJoin='round'; ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
  };
  if (category==='金币') {
    ctx.beginPath(); ctx.arc(40,32,22,0,Math.PI*2); ctx.fillStyle='#e2b458'; ctx.fill();
    ctx.lineWidth=3; ctx.strokeStyle='#ffe7a6'; ctx.stroke();
    ctx.beginPath(); ctx.arc(40,32,16,0,Math.PI*2); ctx.strokeStyle='#9b6f26'; ctx.lineWidth=2; ctx.stroke();
    polygon([[40,19],[50,32],[40,45],[30,32]],'#fff0bd');
    polygon([[40,24],[45,32],[40,40],[35,32]],'#c98d32');
  } else if (category==='二选一') {
    // 双军备选择纹章（左长矛 / 右重弩剪影，避免未选前误显示单品矛）
    ctx.strokeStyle='#e8cf8e'; ctx.lineWidth=2.5;
    ctx.strokeRect(12,12,24,40);
    ctx.strokeRect(44,12,24,40);
    line([[18,46],[30,18]],'#9ce0ff',3.5);
    polygon([[25,24],[31,15],[32,26]],'#e6f7ff');
    line([[49,28],[63,28]],'#9ed4b3',3.5);
    line([[56,18],[56,44]],'#d8b982',3);
    ctx.fillStyle='#ffe29c'; ctx.beginPath(); ctx.arc(40,32,6,0,Math.PI*2); ctx.fill();
  } else if (category==='锁') {
    ctx.strokeStyle='#7a8b8b'; ctx.lineWidth=4; ctx.lineCap='round';
    ctx.beginPath(); ctx.arc(40,26,9,Math.PI,0); ctx.stroke();
    polygon([[27,26],[53,26],[53,48],[27,48]],'#546466');
    ctx.strokeStyle='#7a8b8b'; ctx.lineWidth=2; ctx.strokeRect(27,26,26,22);
    ctx.beginPath(); ctx.arc(40,36,3,0,Math.PI*2); ctx.fillStyle='#232e30'; ctx.fill();
  } else if (category==='空') {
    ctx.strokeStyle='#6d817d'; ctx.lineWidth=3; ctx.lineCap='round';
    if (id==='allies') {
      ctx.beginPath(); ctx.arc(40,23,7,0,Math.PI*2); ctx.stroke();
      ctx.beginPath(); ctx.arc(40,46,13,Math.PI,0); ctx.stroke();
    } else {
      ctx.strokeRect(26,18,28,28);
      line([[33,32],[47,32]],'#6d817d',3);
      line([[40,25],[40,39]],'#6d817d',3);
    }
  } else if (category==='武器') {
    line([[15,55],[53,17]],'#b8824c',5.5);
    if (id === 'blast') {
      ctx.beginPath(); ctx.arc(54,18,15,0,Math.PI*2); ctx.fillStyle='rgba(255,126,52,0.34)'; ctx.fill();
      polygon([[38,28],[48,11],[69,5],[61,25],[46,34]],'#ff9a4d');
      polygon([[46,23],[54,13],[64,9],[58,21]],'#fff0b8');
    } else if (id === 'lance') {
      // 贯甲矛：宽护手 + 银蓝破甲长棱尖
      polygon([[36,34],[47,12],[72,4],[60,26],[46,38]],'#9ce0ff');
      line([[44,25],[67,7]],'#ffffff',2.5);
      line([[32,26],[49,43]],'#e5c687',5);
    } else {
      polygon([[41,32],[49,13],[68,4],[59,26],[50,31]],'#ffe6b0');
    }
    line([[38,28],[51,40]],'#f2cc80',3.5);
  } else if (category==='同伴') {
    // 贴合局内 3D 造型的同伴图标（披风 + 对应手持装备）
    if (id === 'crow_scout') {
      polygon([[10,33],[30,15],[48,18],[69,13],[54,31],[64,45],[42,39],[23,51],[27,36]],'#4ad8c4');
      polygon([[44,19],[56,17],[48,26]],'#182730');
      ctx.beginPath(); ctx.arc(46,22,2.5,0,Math.PI*2); ctx.fillStyle='#ffe28a'; ctx.fill();
      polygon([[24,48],[33,41],[37,52],[29,56]],'#ffbe55');
    } else {
      const cloak={torch_thrower:'#9e4c28',frost_hunter:'#2f6394',arbalest:'#34634f',collector:'#9e7434',drummer:'#8f3b54'}[id] || '#5a6b73';
      const trim={torch_thrower:'#ffb35c',frost_hunter:'#8ee8ff',arbalest:'#a6e0c2',collector:'#ffd470',drummer:'#ff9eb2'}[id] || '#d5d8ab';
      polygon([[16,58],[24,36],[46,36],[54,58]],cloak);
      ctx.beginPath(); ctx.arc(35,23,11,0,Math.PI*2); ctx.fillStyle=cloak; ctx.fill();
      polygon([[26,21],[44,21],[41,29],[29,29]],'#1a262c');
      line([[31,24],[39,24]],trim,2.8);
      line([[23,36],[47,36]],trim,3.5);
      // 右手专属武器/道具
      if (id === 'torch_thrower') {
        line([[55,48],[61,24]],'#8c5a32',4.5);
        polygon([[54,25],[62,9],[69,24],[62,28]],'#ff8f36');
        polygon([[58,24],[62,14],[65,24]],'#fff0a8');
      } else if (id === 'frost_hunter') {
        line([[58,54],[62,14]],'#6bc8f0',3.5);
        polygon([[56,20],[62,7],[68,20]],'#d6f8ff');
      } else if (id === 'arbalest') {
        line([[48,38],[70,30]],'#a67c52',4.5);
        line([[54,22],[66,42]],'#d8e8e2',3.5);
      } else if (id === 'collector') {
        polygon([[52,42],[61,26],[70,42],[61,52]],'#ffb84d');
        polygon([[56,41],[61,32],[66,41],[61,47]],'#fff0b5');
      } else if (id === 'drummer') {
        ctx.fillStyle='#b86b42'; ctx.fillRect(50,34,20,16);
        ctx.strokeStyle='#ffe2a8'; ctx.lineWidth=2; ctx.strokeRect(50,34,20,16);
        line([[48,26],[59,34]],'#ffe8b8',2.5);
        line([[72,26],[61,34]],'#ffe8b8',2.5);
      }
    }
  } else if (category==='蓝图') {
    // 统一蓝图风格：深蓝制图网格底 + 对应局内 3D 造型线稿
    ctx.fillStyle='rgba(20,56,78,0.88)'; ctx.fillRect(10,8,60,48);
    ctx.strokeStyle='rgba(124,218,255,0.22)'; ctx.lineWidth=1;
    for (let x=20;x<70;x+=10) { ctx.beginPath(); ctx.moveTo(x,8); ctx.lineTo(x,56); ctx.stroke(); }
    for (let y=18;y<56;y+=10) { ctx.beginPath(); ctx.moveTo(10,y); ctx.lineTo(70,y); ctx.stroke(); }
    ctx.strokeStyle='#8ce3ff'; ctx.lineWidth=2; ctx.strokeRect(10,8,60,48);
    if (id==='spike_barricade') {
      // 3D 交叉尖刺木拒马造型
      line([[18,48],[30,18]],'#fff0c8',3.5);
      line([[30,48],[18,22]],'#d4efff',3);
      line([[38,48],[48,18]],'#fff0c8',3.5);
      line([[48,48],[38,22]],'#d4efff',3);
      line([[56,48],[64,18]],'#fff0c8',3.5);
      line([[15,36],[65,36]],'#ffd584',3.5);
    } else if (id==='frost_pool') {
      // 3D 雪道冰霜水池造型
      ctx.beginPath(); ctx.ellipse(40,33,22,12,0,0,Math.PI*2); ctx.fillStyle='rgba(128,232,255,0.38)'; ctx.fill();
      ctx.strokeStyle='#b8f6ff'; ctx.lineWidth=2.5; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(40,33,12,6,0,0,Math.PI*2); ctx.strokeStyle='#ffffff'; ctx.lineWidth=1.8; ctx.stroke();
      line([[34,33],[46,33]],'#ffffff',1.8); line([[40,28],[40,38]],'#ffffff',1.8);
    } else if (id==='triple_volley') {
      // 扇形三连标枪线稿
      line([[20,46],[34,18]],'#ffe59e',2.8);
      line([[34,48],[46,15]],'#ffffff',3.4);
      line([[48,46],[60,18]],'#ffe59e',2.8);
      polygon([[42,20],[46,12],[50,20]],'#ffffff');
    } else if (id==='flame_gate') {
      line([[20,48],[20,18],[60,18],[60,48]],'#ffb366',4);
      polygon([[32,46],[40,22],[48,46]],'rgba(255,146,64,0.75)');
    } else if (id==='snare_traps') {
      ctx.beginPath(); ctx.ellipse(40,36,20,10,0,0,Math.PI*2); ctx.strokeStyle='#e8f4ff'; ctx.lineWidth=3; ctx.stroke();
      line([[26,30],[32,36],[40,28],[48,36],[54,30]],'#ffd480',2.5);
    } else {
      // 震退：矛尖命中 + 向外震退波纹弧
      line([[16,44],[36,26]],'#ffe49e',3.5);
      ctx.strokeStyle='#a8f0ff'; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.arc(38,28,10,-0.7,1.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(38,28,17,-0.7,1.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(38,28,24,-0.6,1.0); ctx.stroke();
    }
  } else if (category==='营地') {
    if (id === 'torch_radius' || id === 'torch_haste') {
      line([[26,52],[40,26]],'#9c6438',5);
      polygon([[32,27],[41,8],[50,27],[41,31]],'#ff8f36');
      polygon([[36,25],[41,14],[46,25]],'#fff0a8');
      if (id === 'torch_radius') {
        ctx.beginPath(); ctx.arc(41,22,20,0,Math.PI*2); ctx.strokeStyle='rgba(255,180,96,0.75)'; ctx.lineWidth=2; ctx.stroke();
      } else {
        line([[52,18],[66,18]],'#ffd88a',2.5); line([[54,28],[68,28]],'#ffd88a',2.5);
      }
    } else if (id === 'rapid_pierce') {
      polygon([[44,8],[26,34],[40,34],[32,56],[56,28],[42,28]],'#ffe27a');
    } else if (id === 'swift_throw') {
      line([[16,46],[58,18]],'#ffe5ad',4);
      line([[16,24],[34,24]],'#8ee8ff',2.5); line([[12,34],[30,34]],'#8ee8ff',2.5);
    } else if (id === 'spear_pouch') {
      polygon([[28,24],[52,24],[46,54],[34,54]],'#9e6b3f');
      line([[34,24],[30,10]],'#ffe6b0',3); line([[40,24],[40,8]],'#ffe6b0',3); line([[46,24],[50,10]],'#ffe6b0',3);
    } else if (id === 'campfire_heal') {
      polygon([[40,52],[22,34],[22,24],[31,18],[40,26],[49,18],[58,24],[58,34]],'#ff5e6c');
    } else if (id === 'sharp_spear') {
      line([[18,52],[56,14]],'#ffe39c',4.5);
      polygon([[44,24],[54,9],[66,8],[60,22]],'#fff6d1');
      line([[22,22],[34,22]],'#ffad42',2.5); line([[28,16],[28,28]],'#ffad42',2.5);
    } else if (id === 'war_rally') {
      line([[26,54],[26,12]],'#e6c88a',4);
      polygon([[28,14],[60,22],[28,34]],'#ff7b47');
      line([[36,24],[48,24]],'#fff0b8',2.5);
    }
  } else if (id==='hook') {
    line([[29,10],[48,23],[48,40],[40,49],[28,50],[20,42],[22,30]],'#9ef5d8',5.5);
    polygon([[17,34],[22,20],[29,33]],'#ffe094');
  } else {
    line([[24,14],[24,40],[30,48],[44,50],[54,42],[56,15]],'#8ef0d4',9);
    line([[24,14],[24,24]],'#ff8f6b',9); line([[56,15],[56,25]],'#7ec5ff',9);
  }
  parent.appendChild(canvas);
}
export function paintReward(medal, postId) {
  const rewards=['torch_thrower','spike_barricade','knockback','frost_hunter','blast','magnet','armory_choice','collector','frost_pool','drummer'];
  medal.textContent='';
  if (!postId) insignia(medal,'coin','金币');
  else if (postId === 7) insignia(medal,'armory_choice','二选一');
  else insignia(medal,rewards[postId-1]);
}
const REWARD_INFO = [
  ['新同伴 · 永久解锁', ['火把掷手'], '自动向领头狼投火把，灼伤周围狼群', '已自动加入首发'],
  ['新蓝图 · 永久解锁', ['拒马蓝图'], '营地可架设拒马，拦住中路冲锋', '已自动放入后援'],
  ['新蓝图 · 永久解锁', ['震退蓝图'], '满蓄命中震退附近敌人，打断啃障与嚎叫', '可在配队页放入后援'],
  ['新同伴 · 永久解锁', ['霜晶猎手'], '自动投出霜晶，减速领头影狼', '可在配队页放入后援'],
  ['新武器 · 永久解锁', ['范围标枪'], '命中爆开火焰，灼伤周围狼群', '可在配队页切换首发'],
  ['新副具 · 永久解锁', ['磁吸器'], '轻点战场，一次吸回落点周围一片晶石', '可在配队页切换首发'],
  ['永久军备 · 二选一', ['贯甲矛 / 重弩手'], '选择一件立刻收入配队，另一件将上架军需', '直接点选领取'],
  ['新同伴 · 永久解锁', ['晶石采集员'], '部署后每夜进营地额外带回 8 晶石', '可在配队页加入首发或后援'],
  ['新蓝图 · 永久解锁', ['霜池蓝图', '新增 1 个蓝图格'], '经过池面的敌人持续减速', '可在配队页放入后援'],
  ['新同伴 · 永久解锁', ['战鼓手'], '周期擂鼓，短时加快同伴攻击', '可在配队页加入首发或后援'],
];
const REWARD_GROUPS = ['allies','blueprints','blueprints','allies','weapons','tools','all','allies','blueprints','allies'];
export function rewardGroup(postId) {
  return REWARD_GROUPS[postId - 1] || 'all';
}
export function rewardInfo(postId) {
  const [tag, unlocks, desc, where] = REWARD_INFO[postId - 1] || ['守夜战利品', [], '', ''];
  return { tag, unlocks, desc, where };
}

function element(parent, tag, label, cls) {
  const node = document.createElement(tag);
  node.textContent = label;
  if (cls) node.className = cls;
  parent.appendChild(node);
  return node;
}
function button(parent, label, action, cls, disabled = false) {
  const b = element(parent, 'button', label, cls);
  b.type = 'button';
  b.disabled = disabled;
  b.onclick = action;
  return b;
}

export function routePanel(p, select, launch) {
  const panel = document.querySelector('#route-panel');
  const groups = { all:'全部', weapons:'主武器', tools:'副具', allies:'同伴', blueprints:'蓝图' };
  let selected = 0, page = 'map', group = 'all', supplyTab = 'armory', supplyStep = 0, busy = false, message = '';
  // slotPopup: { text: string, buyKind?: 'third'|'fourth'|'blueprint', price?: number, canBuy?: boolean } | null
  let slotPopup = null;
  let recruitResult = null;
  let gachaRaf = null;
  // armedSlot: { kind: 'weapon'|'tool'|'ally'|'blueprint', index: number } | null
  let armedSlot = null, pickedAlly = '', guideNodes = [];

  function stopGachaAnim() {
    if (gachaRaf !== null) {
      cancelAnimationFrame(gachaRaf);
      gachaRaf = null;
    }
  }

  function clearSpotlight() {
    for (const n of guideNodes) n.remove();
    guideNodes = [];
  }
  function finishCurrentGuide() {
    const next = advanceGuide(p);
    supplyStep = 0;
    clearSpotlight();
    // 串联的下一个引导如果入口在沙盘（补给 / 挑战模式），自动切回沙盘立刻衔接
    if (next === 'supply' || next === 'endless') {
      page = 'map';
      armedSlot = null;
      pickedAlly = '';
      slotPopup = null;
    }
    render();
  }
  function showSpotlight(target, text, actionBtn) {
    clearSpotlight();
    if (!target) {
      if (p.guide) { finishCurrentGuide(); }
      return;
    }
    const r = target.getBoundingClientRect();
    if (!r.width || !r.height) {
      if (p.guide) { finishCurrentGuide(); }
      return;
    }
    const pad = 4, vw = window.innerWidth, vh = window.innerHeight;
    const top = Math.max(0, r.top - pad), left = Math.max(0, r.left - pad);
    const right = Math.min(vw, r.right + pad), bottom = Math.min(vh, r.bottom + pad);
    const addShade = (t, l, w, h) => {
      if (w <= 0 || h <= 0) return;
      const d = document.createElement('div');
      d.className = 'guide-shade';
      d.style.cssText = `top:${t}px;left:${l}px;width:${w}px;height:${h}px;`;
      document.body.appendChild(d);
      guideNodes.push(d);
    };
    addShade(0, 0, vw, top);
    addShade(bottom, 0, vw, vh - bottom);
    addShade(top, 0, left, bottom - top);
    addShade(top, right, vw - right, bottom - top);
    const ring = document.createElement('div');
    ring.className = 'guide-ring';
    ring.style.cssText = `top:${top}px;left:${left}px;width:${right - left}px;height:${bottom - top}px;`;
    document.body.appendChild(ring);
    guideNodes.push(ring);

    const tip = document.createElement('div');
    tip.className = 'guide-tip';
    const msg = document.createElement('div');
    msg.textContent = text;
    tip.appendChild(msg);
    if (actionBtn) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = actionBtn.label || '知道了';
      btn.onclick = actionBtn.onClick || finishCurrentGuide;
      tip.appendChild(btn);
    }
    document.body.appendChild(tip);
    guideNodes.push(tip);

    const tr = tip.getBoundingClientRect();
    const placeAbove = bottom + tr.height + 40 > vh && top > tr.height + 40;
    const ty = placeAbove ? Math.max(12, top - tr.height - 34) : Math.min(vh - tr.height - 12, bottom + 34);
    const tx = Math.max(12, Math.min(vw - tr.width - 12, (left + right - tr.width) / 2));
    tip.style.top = `${ty}px`;
    tip.style.left = `${tx}px`;

    // 动态指向箭头，明确指向被高亮的目标区域
    const arrow = document.createElement('div');
    arrow.className = 'guide-arrow ' + (placeAbove ? 'point-down' : 'point-up');
    const ax = Math.max(18, Math.min(vw - 18, (left + right) / 2));
    const ay = placeAbove ? Math.max(8, top - 24) : Math.min(vh - 24, bottom + 6);
    arrow.style.left = `${ax}px`;
    arrow.style.top = `${ay}px`;
    document.body.appendChild(arrow);
    guideNodes.push(arrow);
  }
  function syncSpotlight() {
    clearSpotlight();
    if (panel.hidden || !p.guide) return;
    const g = p.guide;
    requestAnimationFrame(() => {
      if (panel.hidden || !p.guide) return;
      if (g === 'leader') {
        if (page === 'map') {
          showSpotlight(panel.querySelector('[data-guide="open-pack"]'), '点「配队」查看刚加入的首发同伴。');
        } else if (page === 'pack') {
          showSpotlight(panel.querySelector('[data-guide="starter-section"]'), '这是「首发」区：主武器、副具和首发同伴开场就会直接参战。火把掷手已放入首发格。', { label: '知道了' });
        }
      } else if (g === 'blueprints') {
        if (page === 'map') {
          showSpotlight(panel.querySelector('[data-guide="open-pack"]'), '点「配队」查看新解锁的后援蓝图格。');
        } else if (page === 'pack') {
          showSpotlight(panel.querySelector('[data-guide="reserve-section"]'), '这是「后援」区：放入后援的蓝图会进入营地商店，每夜花晶石即可架设或生效。拒马蓝图已自动放入后援。', { label: '知道了' });
        }
      } else if (g === 'bp_unlock') {
        if (page === 'map') {
          showSpotlight(panel.querySelector('[data-guide="open-pack"]'), '解锁了「震退蓝图」！点「配队」查看如何扩容后援槽位。');
        } else if (page === 'pack') {
          const popEl = panel.querySelector('[data-guide="slot-toast"]');
          const lockedEl = panel.querySelector('[data-guide="locked-bp"]');
          if (popEl) {
            showSpotlight(popEl, '点灰锁格可直接花金币开启新槽位，后续后援同伴格同样在此开启。', { label: '知道了' });
          } else if (lockedEl) {
            showSpotlight(lockedEl, '点一下这枚灰锁蓝图格，查看如何扩容后援格子。');
          } else {
            finishCurrentGuide();
          }
        }
      } else if (g === 'reserve') {
        if (page === 'map') {
          showSpotlight(panel.querySelector('[data-guide="open-pack"]'), '点「配队」查看新解锁的霜晶猎手与后援同伴格。');
        } else if (page === 'pack') {
          showSpotlight(panel.querySelector('[data-guide="reserve-ally"]'), '后援区解锁后援同伴，可在营地花晶石招入。', { label: '知道了' });
        }
      } else if (g === 'supply') {
        if (page === 'map') {
          showSpotlight(panel.querySelector('[data-guide="open-supply"]'), '补给已开放！点这里先看看军需蓝图和每日招募。');
        } else if (page === 'supply') {
          if (supplyStep === 0) {
            if (supplyTab !== 'armory') { supplyTab = 'armory'; render(); return; }
            showSpotlight(panel.querySelector('[data-guide="supply-wrap"]'), '「军需」里可用金币直接兑换防线蓝图「捕兽夹」与「烈焰门」，后续还可补全旧矿道军备。', {
              label: '下一步 · 看招募',
              onClick: () => { supplyStep = 1; supplyTab = 'recruit'; render(); },
            });
          } else {
            if (supplyTab !== 'recruit') { supplyTab = 'recruit'; render(); return; }
            showSpotlight(panel.querySelector('[data-guide="supply-wrap"]'), '「每日招募」每天免费 1 抽，也可用金币、关注礼或发战绩笔记十连抽，30 抽必出未拥有的传说物品！', { label: '知道了' });
          }
        }
      } else if (g === 'weapon') {
        if (page === 'map') {
          showSpotlight(panel.querySelector('[data-guide="open-pack"]'), '解锁了新主武器「范围标枪」！点「配队」切换首发。');
        } else if (page === 'pack') {
          if (p.weapon === 'blast') {
            showSpotlight(panel.querySelector('[data-guide="slot-weapon"]'), '已设为首发「范围标枪」，命中落点会爆开火焰灼伤周围狼群！', { label: '知道了' });
          } else if (!(armedSlot && armedSlot.kind === 'weapon')) {
            showSpotlight(panel.querySelector('[data-guide="slot-weapon"]'), '点一下首发区的「主武器」格子，筛选可更换的标枪。');
          } else {
            const card = panel.querySelector('[data-item="blast"]');
            if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest' });
            requestAnimationFrame(() => {
              if (panel.hidden || p.guide !== 'weapon') return;
              showSpotlight(panel.querySelector('[data-item="blast"]'), '点「范围标枪」设为首发，命中可爆开火焰灼伤周围狼群。');
            });
          }
        }
      } else if (g === 'endless') {
        if (page !== 'map') { page = 'map'; render(); return; }
        const mod = getDailyChallengeMod();
        showSpotlight(panel.querySelector('[data-guide="open-endless"]'), `「挑战模式」已开放！共 ${CHALLENGE_STAGE_COUNT} 关，今日主题「${mod.name}」，每日首战额外 +15 金币，成绩计入挑战榜。`, { label: '知道了' });
      }
    });
  }
  window.addEventListener('resize', () => { if (guideNodes.length) syncSpotlight(); });

  function changePage(next) {
    page = next;
    message = '';
    slotPopup = null;
    recruitResult = null;
    armedSlot = null;
    pickedAlly = '';
    if (next === 'supply' && p.guide === 'supply') {
      supplyStep = 0;
      supplyTab = 'armory';
    }
    render();
    panel.scrollTop = 0;
  }
  function syncGlobalGold() {
    const el = document.getElementById('atlas-gold');
    if (!el) return;
    el.textContent = '';
    paintCoinBadge(el, 15);
    element(el, 'span', String(p.gold));
  }
  function heading(parent, label, title, balance) {
    const bar = element(parent, 'div', '', 'kit-heading');
    const titles = element(bar, 'div', '');
    element(titles, 'small', label);
    element(titles, 'h2', title);
    if (balance) {
      const bal = element(bar, 'b', '', 'balance');
      paintCoinBadge(bal, 15);
      element(bal, 'span', p.gold + ' 金币');
    }
  }
  function itemCard(parent, id, note, action, disabled = false) {
    const card = action ? button(parent, '', action, 'gear-card', disabled) : element(parent, 'div', '', 'gear-card');
    const desc = kit[id];
    card.dataset.item = id;
    const category = itemKind(id);
    const sigil = element(card, 'span', '', 'gear-sigil');
    insignia(sigil,id,category);
    sigil.dataset.kind = category;
    sigil.dataset.rarity = ITEM_RARITY[id] || 'common';
    element(sigil, 'small', itemTag(id));
    const body = element(card, 'span', '', 'gear-copy');
    element(body, 'strong', ITEM_NAMES[id]);
    element(body, 'small', desc);
    if (category === '武器') element(body, 'small', (id === 'blast' ? '爆炸 1 伤 · 半径 3.2 米' : '普通 1 伤 · 满蓄 2 伤') + ' · 间隔 0.6 秒 · 满蓄 1.25 秒', 'gear-values');
    if (note) element(card, 'b', note, 'gear-state');
    return card;
  }
  function begin(daily) {
    if (busy || (!daily && selected > p.cleared)) return;
    busy = true;
    document.body.classList.remove('subpage-open');
    clearSpotlight();
    panel.hidden = true;
    launch(selected, daily);
  }
  function hasSupplyHint() {
    const today = new Date().toLocaleDateString('en-CA');
    if (p.cleared >= 4 && p.lastDraw !== today) return true;
    if (p.cleared >= 7 && p.armory.length === 1 && !p.armorySeen) return true;
    return false;
  }
  function mapPage(post) {
    const open = selected <= p.cleared;
    heading(panel, ['雪原','石桥','峡谷'][post.id <= 2 ? 0 : post.id <= 5 ? 1 : 2] + ' · 据点 ' + post.id + ' · 共 ' + post.nights.length + ' 夜', post.name, false);
    const intel = [
      '独狼近扑，末夜出现赤眸狼。',
      '成群影狼入林，首发同伴支援中路。',
      '啃障狼蓄力撕咬拒马，三口拆毁。',
      '桥边快狼绕开中路，与啃障狼同进。',
      '两翼快狼夹击，后援可在营地部署。',
      '蓝鬃狼仰头嚎叫，命中可打断呼援。',
      '披甲兽正面减伤，侧身暴露弱点。',
      '甲兽护中路，留意两翼快狼。',
      '两路连攻，防线在营地部署。',
      '狼王半血召唤狼群。',
    ];
    element(panel, 'p', intel[selected], 'post-intel');
    const postStars = (Array.isArray(p.stars) && p.stars[selected]) || 0;
    if (selected < p.cleared) {
      const starStr = postStars > 0 ? '★'.repeat(postStars) + '☆'.repeat(3 - postStars) : '☆☆☆';
      const starHint = postStars >= 3 ? '已满星' : '首次满星（3 心通关）+15 金币';
      element(panel, 'p', `最佳评价 · ${starStr} · ${starHint}`, 'route-reward');
    } else {
      element(panel, 'p', '首通奖励 · ' + post.reward, 'route-reward');
    }
    if (p.cleared >= 7 && !p.armory.length) {
      element(panel, 'p', '旧矿道首通 · 任选一件永久军备');
      for (const id of ['lance','arbalest']) itemCard(panel, id, '领取', () => {
        if (claimArmory(p, id, 0)) { message = '已收入配队 · ' + ITEM_NAMES[id]; render(); }
      });
    } else {
      const nav = element(panel, 'div', '', 'route-nav');
      button(nav, '‹', () => select(selected - 1), 'step', selected === 0).setAttribute('aria-label', '上一据点');
      button(nav, open ? '出　征' : '守住前一据点后开放', () => begin(false), 'march', !open);
      button(nav, '›', () => select(selected + 1), 'step', selected === OUTPOSTS.length - 1).setAttribute('aria-label', '下一据点');
    }
    const tabs = element(panel, 'div', '', 'kit-tabs');
    const pack = button(tabs, '配队', () => {
      if (p.guide && ['leader','blueprints','bp_unlock','reserve','weapon'].includes(p.guide)) group = p.guide === 'bp_unlock' ? 'blueprints' : 'all';
      changePage('pack');
    });
    pack.dataset.guide = 'open-pack';
    if (['leader','blueprints','bp_unlock','reserve','weapon'].includes(p.guide)) pack.classList.add('guide-glow');

    if (p.cleared >= 4) {
      const sup = button(tabs, hasSupplyHint() ? '补给 · 新' : '补给', () => {
        const hasNewArmory = p.cleared >= 7 && p.armory.length === 1 && !p.armorySeen;
        supplyTab = (p.guide === 'supply' || hasNewArmory) ? 'armory' : 'recruit';
        if (hasNewArmory) { p.armorySeen = true; saveExpedition(p); }
        changePage('supply');
      });
      sup.dataset.guide = 'open-supply';
      if (p.guide === 'supply') sup.classList.add('guide-glow');
    }
    if (p.cleared >= 5) {
      const mod = getDailyChallengeMod();
      const btn = button(tabs, '挑战模式', () => begin(true), '', !p.armory.length && p.cleared >= 7);
      btn.dataset.guide = 'open-endless';
      btn.title = '今日主题：' + mod.name;
      if (p.guide === 'endless') btn.classList.add('guide-glow');
    }
  }
  function packPage() {
    const fixed = element(panel, 'div', '', 'pack-fixed');
    heading(fixed, '远征阵容', '守夜人配队', true);
    const items = availableItems(p);
    const knownBp = knownBlueprints(p);
    const allyCap = slotCount(p);
    const bpCap = blueprintCapacity(p);

    function assignAlly(id, slot) {
      const at = p.party.indexOf(id);
      if (slot >= p.party.length && at >= 0) { slotPopup = { text: '该同伴已在阵中，请选其他同伴' }; return; }
      if (at >= 0) p.party[at] = p.party[slot];
      p.party[Math.min(slot, p.party.length)] = id;
      slotPopup = null; saveExpedition(p);
    }
    function armSlot(kind, index, targetGroup) {
      const same = armedSlot && armedSlot.kind === kind && armedSlot.index === index;
      armedSlot = same ? null : { kind, index };
      pickedAlly = '';
      if (armedSlot) group = targetGroup;
      slotPopup = null;
      render();
    }
    function slotBox(parent, opts) {
      const cls = ['slot-box'];
      if (opts.starter) cls.push('starter');
      if (opts.locked) cls.push('locked');
      else if (!opts.itemId) cls.push('empty');
      if (opts.chosen) cls.push('chosen');
      const b = button(parent, '', opts.onClick, cls.join(' '));
      b.setAttribute('aria-label', opts.aria);
      if (opts.guideId) b.dataset.guide = opts.guideId;
      if (opts.locked) insignia(b, 'lock', '锁');
      else if (opts.itemId) {
        b.dataset.rarity = ITEM_RARITY[opts.itemId] || 'common';
        insignia(b, opts.itemId);
      } else insignia(b, opts.emptyKind || 'blueprints', '空');
      return b;
    }

    // 首发区：主武器 + 副具 +（解锁后）首发同伴
    const startSec = element(fixed, 'div', '', 'slot-section');
    startSec.dataset.guide = 'starter-section';
    element(startSec, 'div', '首发', 'slot-label');
    const startRow = element(startSec, 'div', '', 'slot-row');
    slotBox(startRow, {
      starter: true, itemId: p.weapon, aria: '主武器：' + ITEM_NAMES[p.weapon],
      guideId: 'slot-weapon',
      chosen: armedSlot && armedSlot.kind === 'weapon',
      onClick: () => armSlot('weapon', 0, 'weapons'),
    });
    slotBox(startRow, {
      starter: true, itemId: p.tool, aria: '副具：' + ITEM_NAMES[p.tool],
      chosen: armedSlot && armedSlot.kind === 'tool',
      onClick: () => armSlot('tool', 0, 'tools'),
    });
    if (items.allies.length > 0) {
      slotBox(startRow, {
        starter: true, itemId: p.party[0], emptyKind: 'allies',
        aria: '首发同伴：' + (ITEM_NAMES[p.party[0]] || '空'),
        chosen: armedSlot && armedSlot.kind === 'ally' && armedSlot.index === 0,
        onClick: () => {
          if (pickedAlly) { assignAlly(pickedAlly, 0); pickedAlly = ''; armedSlot = null; render(); }
          else armSlot('ally', 0, 'allies');
        },
      });
    }

    // 后援区：同伴行与蓝图行分开成两行并拉开间距（无多余竖线）；灰锁格点按直接提供花金币解锁
    const hasReserveAlly = allyCap > 1;
    const hasReserveBp = knownBp.length > 0;
    if (hasReserveAlly || hasReserveBp) {
      const resSec = element(fixed, 'div', '', 'slot-section');
      resSec.dataset.guide = 'reserve-section';
      element(resSec, 'div', '后援', 'slot-label');
      const groupsWrap = element(resSec, 'div', '', 'slot-groups-stack');
      if (hasReserveAlly) {
        const allyRow = element(groupsWrap, 'div', '', 'slot-row');
        allyRow.dataset.guide = 'reserve-ally';
        for (let i = 1; i <= 3; i++) {
          const locked = i >= allyCap;
          const isThird = i === 2;
          const canBuy = isThird
            ? (!p.thirdSlot && p.cleared >= 4 && p.gold >= THIRD_SLOT_PRICE)
            : (p.thirdSlot && !p.fourthSlot && items.allies.length >= 4 && p.gold >= FOURTH_SLOT_PRICE);
          const price = isThird ? THIRD_SLOT_PRICE : FOURTH_SLOT_PRICE;
          const unlockTip = isThird
            ? `开启第 2 个后援同伴格，需 ${THIRD_SLOT_PRICE} 金币`
            : (p.thirdSlot && items.allies.length >= 4
              ? `开启第 3 个后援同伴格，需 ${FOURTH_SLOT_PRICE} 金币`
              : `开启上一格且拥有 4 名同伴后，可花 ${FOURTH_SLOT_PRICE} 金币开启`);
          slotBox(allyRow, {
            locked, itemId: locked ? '' : p.party[i], emptyKind: 'allies',
            aria: locked ? unlockTip : '后援同伴 ' + i,
            chosen: !locked && armedSlot && armedSlot.kind === 'ally' && armedSlot.index === i,
            onClick: () => {
              if (locked) {
                const showBuy = isThird ? (!p.thirdSlot && p.cleared >= 4) : (p.thirdSlot && !p.fourthSlot && items.allies.length >= 4);
                group = 'allies';
                armedSlot = null;
                slotPopup = { text: unlockTip, buyKind: showBuy ? (isThird ? 'third' : 'fourth') : '', price, canBuy };
                render();
                return;
              }
              if (pickedAlly) { assignAlly(pickedAlly, i); pickedAlly = ''; armedSlot = null; render(); }
              else armSlot('ally', i, 'allies');
            },
          });
        }
      }
      if (hasReserveBp) {
        const bpRow = element(groupsWrap, 'div', '', 'slot-row');
        bpRow.dataset.guide = 'reserve-bp';
        // 仅有第 1 张蓝图时（第 2 关刚解锁）不显示灰锁蓝图格，等第 3 关拿到第 2 张蓝图时再显示并引导扩容
        const bpTotalSlots = knownBp.length >= 2 || bpCap > 1 ? 3 : bpCap;
        let firstLockedTagged = false;
        for (let i = 0; i < bpTotalSlots; i++) {
          const locked = i >= bpCap;
          const canBuySlot = !p.extraBlueprint;
          const unlockTip = canBuySlot
            ? `开启新蓝图格，需 ${BLUEPRINT_SLOT_PRICE} 金币（点亮第 9 据点也可免费 +1）`
            : '点亮第 9 据点（山口双塔）免费开启';
          const guideId = locked && !firstLockedTagged ? (firstLockedTagged = true, 'locked-bp') : '';
          slotBox(bpRow, {
            locked, itemId: locked ? '' : p.blueprints[i], emptyKind: 'blueprints',
            guideId,
            aria: locked ? unlockTip : '后援蓝图 ' + (i + 1),
            chosen: !locked && armedSlot && armedSlot.kind === 'blueprint' && armedSlot.index === i,
            onClick: () => {
              if (locked) {
                group = 'blueprints';
                armedSlot = null;
                slotPopup = { text: unlockTip, buyKind: canBuySlot ? 'blueprint' : '', price: BLUEPRINT_SLOT_PRICE, canBuy: canBuySlot && p.gold >= BLUEPRINT_SLOT_PRICE };
                render();
                return;
              }
              armSlot('blueprint', i, 'blueprints');
            },
          });
        }
      }
    }

    if (slotPopup) {
      const pop = element(fixed, 'div', '', 'slot-toast');
      pop.dataset.guide = 'slot-toast';
      element(pop, 'span', slotPopup.text);
      if (slotPopup.buyKind) {
        const buyBtn = button(pop, `${slotPopup.price} 金币解锁`, () => {
          if (buySlot(p, slotPopup.buyKind)) {
            slotPopup = { text: '已开启新格子！' };
            render();
          }
        }, 'slot-buy-btn', !slotPopup.canBuy);
        if (!slotPopup.canBuy) buyBtn.textContent = `金币不足 (${p.gold}/${slotPopup.price})`;
      }
    }

    const tabs = element(fixed, 'div', '', 'kit-tabs');
    for (const [key, label] of Object.entries(groups)) {
      const tb = button(tabs, label, () => { group = key; slotPopup = null; render(); }, group === key ? 'chosen' : '');
      tb.dataset.guide = 'tab-' + key;
    }

    // 背包物品列表：仅此处内部滚动
    const scroll = element(panel, 'div', '', 'pack-scroll');
    const lists = { weapons: items.weapons, tools: items.tools, allies: items.allies, blueprints: knownBp };
    for (const [kind, ids] of Object.entries(lists)) {
      if (group !== 'all' && group !== kind) continue;
      if (!ids.length && group === kind) {
        element(scroll, 'p', kind === 'allies' ? '点亮雪原哨站，招募首位同伴。' : '点亮林缘营地，领取拒马蓝图。');
      }
      for (const id of ids) {
        if (kind === 'blueprints') {
          const equipped = p.blueprints.includes(id);
          itemCard(scroll, id, equipped ? '后援' : '', () => {
            if (equipped) {
              p.blueprints = p.blueprints.filter(other => other !== id);
            } else if (armedSlot && armedSlot.kind === 'blueprint' && armedSlot.index < p.blueprints.length) {
              p.blueprints[armedSlot.index] = id;
              armedSlot = null;
            } else if (p.blueprints.length < bpCap) {
              p.blueprints.push(id);
              armedSlot = null;
            } else {
              slotPopup = { text: '蓝图格已满，先点上方蓝图格替换，或点灰锁格扩容' };
              render();
              return;
            }
            slotPopup = null; saveExpedition(p); render();
          });
        } else if (kind === 'allies') {
          const at = p.party.indexOf(id);
          const card = itemCard(scroll, id, at === 0 ? '首发' : at > 0 ? '后援' : '', () => {
            if (armedSlot && armedSlot.kind === 'ally') {
              assignAlly(id, armedSlot.index);
              armedSlot = null;
            } else {
              pickedAlly = pickedAlly === id ? '' : id;
              slotPopup = pickedAlly ? { text: '已选中 ' + ITEM_NAMES[id] + '，点上方首发或后援格放入' } : null;
            }
            render();
          });
          if (pickedAlly === id) card.classList.add('chosen');
        } else {
          const field = kind === 'weapons' ? 'weapon' : 'tool';
          itemCard(scroll, id, p[field] === id ? '首发' : '', () => {
            p[field] = id;
            armedSlot = null;
            slotPopup = null;
            saveExpedition(p);
            if (p.guide === 'weapon' && id === 'blast') {
              finishCurrentGuide();
              return;
            }
            render();
          });
        }
      }
    }
  }
  let pendingAutoRecruit = '';

  function supplyPage() {
    heading(panel, '前线补给站', '补给', true);
    const wrap = element(panel, 'div', '', 'supply-wrap');
    wrap.dataset.guide = 'supply-wrap';
    const tabs = element(wrap, 'div', '', 'kit-tabs');
    tabs.dataset.guide = 'supply-tabs';
    const today = new Date().toLocaleDateString('en-CA');
    const missingArmory = p.cleared >= 7 && p.armory.length === 1 ? ['lance', 'arbalest'].find(id => !p.armory.includes(id)) : '';
    const showArmoryNew = Boolean(missingArmory && !p.armorySeen);
    const showRecruitNew = p.lastDraw !== today || canClaimFollowGift(p);
    button(tabs, showArmoryNew ? '军需 · 新' : '军需', () => {
      supplyTab = 'armory';
      message = '';
      if (missingArmory && !p.armorySeen) { p.armorySeen = true; saveExpedition(p); }
      render();
    }, supplyTab === 'armory' ? 'chosen' : '');
    button(tabs, showRecruitNew ? '每日招募 · 新' : '每日招募', () => { supplyTab = 'recruit'; message = ''; render(); }, supplyTab === 'recruit' ? 'chosen' : '');

    if (supplyTab === 'recruit') {
      const recBox = element(wrap, 'div', '', 'supply-box');
      recBox.dataset.guide = 'supply-recruit';
      const drawn = p.lastDraw === today;
      const poolStatus = getRecruitPoolStatus(p);

      // 传说奖池预览
      const poolWrap = element(recBox, 'div', '', 'gacha-pool-wrap');
      element(poolWrap, 'div', '传说奖池', 'gacha-pool-head');
      const poolRow = element(poolWrap, 'div', '', 'gacha-pool-row');
      for (const id of RECRUIT_POOL) {
        const owned = p.supplyOwned.includes(id);
        const card = element(poolRow, 'div', '', 'pool-card' + (owned ? ' owned' : ''));
        const iconBox = element(card, 'span', '', 'pool-icon');
        iconBox.dataset.rarity = 'legendary';
        insignia(iconBox, id);
        const copy = element(card, 'div', '', 'pool-copy');
        element(copy, 'strong', ITEM_NAMES[id]);
        element(copy, 'small', id === 'crow_scout' ? '自动拾晶并啄伤小怪' : '满蓄额外甩出 2 支标枪');
        if (owned) element(card, 'em', '已拥有', 'pool-owned');
      }

      const stage = element(recBox, 'div', '', 'gacha-stage');
      const fxCanvas = document.createElement('canvas');
      fxCanvas.width = 240; fxCanvas.height = 96;
      fxCanvas.className = 'gacha-fx';
      fxCanvas.setAttribute('aria-hidden', 'true');
      stage.appendChild(fxCanvas);
      const seal = element(stage, 'div', '', 'recruit-seal');
      const tenGrid = element(recBox, 'div', '', 'gacha-ten-grid hidden');
      const caption = element(recBox, 'h3', '', 'pack-caption center-text');
      const subText = element(recBox, 'p', '', 'center-text');
      const shareSlot = element(recBox, 'div', '', 'gacha-share-slot');

      function paintRecruitState(res) {
        seal.textContent = '';
        tenGrid.textContent = '';
        shareSlot.textContent = '';
        seal.classList.remove('gacha-charge', 'gacha-reveal', 'gacha-legendary');
        tenGrid.classList.add('hidden');
        stage.classList.remove('compact');
        if (res) {
          const hasLegend = res.newItems && res.newItems.length > 0;
          if (res.count === 10) {
            stage.classList.add('compact');
            tenGrid.classList.remove('hidden');
            for (const item of res.results) {
              const cell = element(tenGrid, 'div', '', 'ten-cell' + (item.type === 'item' ? ' legendary' : ''));
              const ic = element(cell, 'span', '', 'ten-ic');
              if (item.type === 'item') {
                insignia(ic, item.id);
                element(cell, 'small', ITEM_NAMES[item.id].replace('蓝图', ''));
              } else {
                insignia(ic, 'coin', '金币');
                element(cell, 'small', '+' + item.amount);
              }
            }
            if (hasLegend) {
              const names = res.newItems.map(id => ITEM_NAMES[id]).join('、');
              caption.textContent = `★ 十连出货 · ${names} ★`;
              subText.textContent = `同时获得 +${res.totalGold} 金币，传说物品已自动收入配队！`;
            } else {
              caption.textContent = `十连招募完成 · 共获 +${res.totalGold} 金币`;
              subText.textContent = poolStatus.allOwned ? '传说奖池已全部集齐' : `距保底还差 ${Math.max(1, RECRUIT_PITY - (p.recruitPity || 0))} 抽`;
            }
          } else {
            const first = res.results[0];
            if (first && first.type === 'item') {
              insignia(seal, first.id);
              seal.classList.add('gacha-reveal', 'gacha-legendary');
              caption.textContent = '★ 传说出货 · ' + ITEM_NAMES[first.id] + ' ★';
              subText.textContent = '已收入配队，可直接上阵！';
            } else if (first) {
              insignia(seal, 'coin', '金币');
              seal.classList.add('gacha-reveal');
              caption.textContent = '招募获得 · +' + first.amount + ' 金币';
              subText.textContent = '';
            }
          }
          if (hasLegend) {
            const pickedId = res.newItems[0];
            const pickedName = ITEM_NAMES[pickedId];
            button(shareSlot, '📤 炫耀欧气', () => {
              openShareModal({
                modalTitle: '炫耀传说出货',
                accent: 'legendary',
                badge: '传说降临',
                headline: pickedName,
                subline: res.count === 10 ? '十连招募一发入魂！' : '单抽奇迹降临！',
                stats: [
                  { label: '稀有度', value: '传说' },
                  { label: '已点亮据点', value: `${p.cleared}/10` },
                  { label: '累计星数', value: `★${(p.stars || []).reduce((a, b) => a + (b || 0), 0)}` },
                ],
                tagline: `我在微光守望抽到了传说「${pickedName}」！`,
                noteTitle: `欧气爆棚！抽到传说${pickedName}`,
                noteContent: `刚在微光守望招募出传说「${pickedName}」，快来试试你的手气！ #微光守望`,
                commentText: `哈哈我刚在微光守望抽到了传说「${pickedName}」，吸一口欧气！`,
              }, {
                profile: p,
                onNoteReward: () => {
                  pendingAutoRecruit = 'note10';
                  render();
                },
              });
            }, 'gacha-share-btn');
          }
        } else {
          insignia(seal, 'coin', '金币');
          caption.textContent = '';
          subText.textContent = '';
        }
      }
      paintRecruitState(recruitResult);

      function playGachaAnimation(res, onDone) {
        stopGachaAnim();
        const isRare = res.newItems && res.newItems.length > 0;
        const isTen = res.count === 10;
        const ctx = fxCanvas.getContext('2d');
        const cx = 120, cy = 48;
        const particles = Array.from({ length: isRare ? 52 : isTen ? 38 : 26 }, () => {
          const ang = Math.random() * Math.PI * 2;
          const dist = 48 + Math.random() * 64;
          return {
            ang, dist,
            speed: 0.9 + Math.random() * 1.4,
            size: 2 + Math.random() * 2.6,
            color: isRare ? (Math.random() < 0.55 ? '#ffaa38' : '#fff0b3') : (Math.random() < 0.6 ? '#ffd87a' : '#fff4cc'),
          };
        });
        let revealed = false;
        let finished = false;
        const start = performance.now();
        tenGrid.classList.add('hidden');
        stage.classList.remove('compact');
        seal.classList.add('gacha-charge');
        caption.textContent = isTen ? '十连征召令开启中…' : '正在开启征召令…';
        subText.textContent = '轻点可跳过动画';
        sound.unlock();
        sound.playGachaCharge();
        triggerHaptic('light');

        const finishNow = () => {
          if (finished) return;
          finished = true;
          stopGachaAnim();
          stage.onclick = null;
          ctx.clearRect(0, 0, 240, 96);
          recruitResult = res;
          if (!revealed) {
            sound.playGachaReveal(isRare);
            triggerHaptic(isRare ? 'heavy' : 'medium');
          }
          onDone();
        };
        stage.onclick = finishNow;

        const tick = (now) => {
          if (finished) return;
          const t = (now - start) / 1000;
          ctx.clearRect(0, 0, 240, 96);
          if (t < 0.65) {
            const k = t / 0.65;
            for (const pt of particles) {
              const r = pt.dist * (1 - k * 0.82);
              const a = pt.ang + k * 2.6 * pt.speed;
              ctx.globalAlpha = 0.25 + k * 0.75;
              ctx.fillStyle = pt.color;
              ctx.beginPath();
              ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, pt.size * (0.7 + k * 0.5), 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 0.2 + k * 0.5;
            ctx.strokeStyle = isRare ? '#ff9d2e' : '#ffd87a';
            ctx.lineWidth = 2 + k * 3;
            ctx.beginPath();
            ctx.arc(cx, cy, 44 - k * 8, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            if (!revealed) {
              revealed = true;
              sound.playGachaReveal(isRare);
              triggerHaptic(isRare ? 'heavy' : 'medium');
              paintRecruitState(res);
            }
            const b = Math.min(1, (t - 0.65) / 0.75);
            if ((isRare || isTen) && b < 0.85) {
              ctx.save();
              ctx.translate(cx, cy);
              ctx.rotate(b * 0.7);
              ctx.globalAlpha = (1 - b / 0.85) * (isRare ? 0.58 : 0.34);
              ctx.fillStyle = isRare ? '#ffaa38' : '#ffd87a';
              const rays = isTen ? 10 : 8;
              for (let i = 0; i < rays; i++) {
                ctx.rotate((Math.PI * 2) / rays);
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(-7, -116);
                ctx.lineTo(7, -116);
                ctx.closePath();
                ctx.fill();
              }
              ctx.restore();
            }
            ctx.globalAlpha = Math.max(0, 1 - b);
            ctx.strokeStyle = isRare ? '#ffae42' : '#ffe29c';
            ctx.lineWidth = 4 * (1 - b) + 1;
            ctx.beginPath();
            ctx.arc(cx, cy, 36 + b * 74, 0, Math.PI * 2);
            ctx.stroke();
            for (const pt of particles) {
              const r = 18 + b * pt.dist * 1.45 * pt.speed;
              ctx.fillStyle = pt.color;
              ctx.beginPath();
              ctx.arc(cx + Math.cos(pt.ang) * r, cy + Math.sin(pt.ang) * r, pt.size * (1 - b * 0.6), 0, Math.PI * 2);
              ctx.fill();
            }
            if (b >= 1) { finishNow(); return; }
          }
          ctx.globalAlpha = 1;
          gachaRaf = requestAnimationFrame(tick);
        };
        gachaRaf = requestAnimationFrame(tick);
      }

      const runRecruit = (mode) => {
        const res = doRecruit(p, mode);
        if (!res) return;
        unlockAchievement('first_recruit');
        syncGlobalGold();
        playGachaAnimation(res, () => render());
      };

      const left = Math.max(1, RECRUIT_PITY - (p.recruitPity || 0));
      if (!poolStatus.allOwned) {
        element(recBox, 'p', `${p.recruitPity || 0} / ${RECRUIT_PITY}（再抽 ${left} 次必出）`, 'recruit-pity');
      } else {
        element(recBox, 'p', '★ 传说已集齐', 'recruit-pity');
      }

      // 主操作区：今日免费 + 金币单抽 / 十连
      button(recBox, drawn ? '今日免费招募已领（明日刷新）' : '今日免费招募 · 1 次', () => runRecruit('daily'), 'march recruit-btn', drawn);

      const goldRow = element(recBox, 'div', '', 'gacha-gold-row');
      button(
        goldRow,
        poolStatus.allOwned ? '已集齐' : `招募 1 次 · ${RECRUIT_SINGLE_COST} 金币`,
        () => runRecruit('gold1'),
        'gacha-gold-btn',
        poolStatus.allOwned || p.gold < RECRUIT_SINGLE_COST
      );
      button(
        goldRow,
        poolStatus.allOwned ? '已集齐' : `10 连招募 · ${RECRUIT_TEN_COST} 金币`,
        () => runRecruit('gold10'),
        'gacha-gold-btn highlight',
        poolStatus.allOwned || p.gold < RECRUIT_TEN_COST
      );

      // 福利 10 连快捷入口（关注粉丝礼 / 每日首帖）
      const bonusRow = element(recBox, 'div', '', 'gacha-bonus-row');
      if (canClaimFollowGift(p)) {
        button(bonusRow, '🎁 关注作者领 10 连', () => {
          openFollowGuide({
            profile: p,
            onClaimGift: () => runRecruit('follow10'),
          });
        }, 'gacha-bonus-btn');
      }
      if (canClaimDailyNoteGift(p)) {
        button(bonusRow, '📝 发笔记晒战绩领 10 连', () => {
          const totalStars = (p.stars || []).reduce((a, b) => a + (b || 0), 0);
          openShareModal({
            modalTitle: '发笔记领今日 10 连抽',
            badge: '守夜人招募',
            headline: `已点亮 ${p.cleared} 座据点`,
            subline: totalStars > 0 ? `累计斩获 ★ ${totalStars} 星` : '雪原前线持续守夜中',
            stats: [
              { label: '主线进度', value: `${p.cleared}/10` },
              { label: '累计星数', value: `★${totalStars}` },
              { label: '挑战最高', value: `第${p.bestEndlessNight || 0}关` },
            ],
            tagline: '抛物线投矛守雪夜，你能守住几关？',
            noteTitle: `微光守望守夜记录 · 已过${p.cleared}关`,
            noteContent: `我在微光守望已经点亮 ${p.cleared} 座据点、斩获 ${totalStars} 星！你也来试试抛物线投矛守雪夜～ #微光守望`,
            commentText: `我已经点亮微光守望 ${p.cleared} 座据点、斩获 ${totalStars} 星，来 PK！`,
          }, {
            profile: p,
            onNoteReward: () => runRecruit('note10'),
          });
        }, 'gacha-bonus-btn');
      }
      if (!bonusRow.children.length) bonusRow.remove();

      if (drawn && !canClaimFollowGift(p) && !p.followGiftClaimed) {
        button(recBox, '关注作者 · 获取新同伴与新蓝图更新', () => {
          openFollowGuide({ profile: p });
        }, 'follow-subtle-btn');
      }

      if (pendingAutoRecruit) {
        const mode = pendingAutoRecruit;
        pendingAutoRecruit = '';
        requestAnimationFrame(() => runRecruit(mode));
      }
    } else {
      const listBox = element(wrap, 'div', '', 'supply-box');
      listBox.dataset.guide = 'supply-list';
      element(listBox, 'p', '用守夜积攒的金币兑换防线蓝图与军备；传说物品请在「每日招募」获取。');
      if (missingArmory) {
        itemCard(listBox, missingArmory, ARMORY_PRICE + ' 金币', () => {
          if (claimArmory(p, missingArmory, ARMORY_PRICE)) {
            message = '已兑换 · ' + ITEM_NAMES[missingArmory];
            render();
          }
        }, p.gold < ARMORY_PRICE);
      }
      for (const id of ['snare_traps', 'flame_gate']) {
        const owned = p.supplyOwned.includes(id);
        const price = SUPPLY_PRICES[id];
        itemCard(listBox, id, owned ? '已拥有' : price + ' 金币', () => {
          if (owned || p.gold < price) return;
          if (buySupplyItem(p, id)) {
            message = '已兑换 · ' + ITEM_NAMES[id];
            render();
          }
        }, owned || p.gold < price);
      }
      if (canClaimFollowGift(p)) {
        button(listBox, '🎁 关注作者 · 领 10 连抽', () => {
          openFollowGuide({
            profile: p,
            onClaimGift: () => {
              supplyTab = 'recruit';
              pendingAutoRecruit = 'follow10';
              render();
            },
          });
        }, 'follow-subtle-btn');
      }
    }
  }

  function render(index = selected) {
    stopGachaAnim();
    selected = index;
    panel.textContent = '';
    panel.dataset.page = page;
    document.body.classList.toggle('subpage-open', !panel.hidden && page !== 'map');
    const totalStars = Array.isArray(p.stars) ? p.stars.reduce((s, n) => s + (n || 0), 0) : 0;
    document.getElementById('atlas-progress').textContent = totalStars > 0
      ? `${p.cleared} / ${OUTPOSTS.length} 已点亮 · ★ ${totalStars} / ${OUTPOSTS.length * 3}`
      : `${p.cleared} / ${OUTPOSTS.length} 已点亮`;
    syncGlobalGold();
    if (page === 'map') mapPage(OUTPOSTS[selected]);
    else {
      if (page === 'pack') packPage(); else supplyPage();
      button(panel, '返回沙盘', () => changePage('map'), 'return-map');
    }
    if (message && !(page === 'supply' && supplyTab === 'recruit')) element(panel, 'p', message, 'kit-message');
    syncSpotlight();
  }
  return {
    show(initialPage = 'map', initialGroup = 'all', initialSupplyTab = '') {
      busy = false;
      page = initialPage;
      group = initialGroup || 'all';
      if (initialSupplyTab) supplyTab = initialSupplyTab;
      supplyStep = 0;
      message = '';
      slotPopup = null;
      recruitResult = null;
      armedSlot = null;
      pickedAlly = '';
      panel.hidden = false;
      render(selected);
      panel.scrollTop = 0;
    },
    triggerBonusTenPull(mode) {
      busy = false;
      page = 'supply';
      supplyTab = 'recruit';
      pendingAutoRecruit = mode;
      message = '';
      slotPopup = null;
      recruitResult = null;
      panel.hidden = false;
      render(selected);
      panel.scrollTop = 0;
    },
    render,
  };
}
