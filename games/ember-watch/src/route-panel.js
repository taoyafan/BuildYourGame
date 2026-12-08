import { OUTPOSTS, getDailyEndlessMod } from './campaign.js';
import {
  ITEM_NAMES, availableItems, slotCount, knownBlueprints, blueprintCapacity,
  BLUEPRINT_SLOT_PRICE, FOURTH_SLOT_PRICE, THIRD_SLOT_PRICE, ARMORY_PRICE,
  SUPPLY_PRICES, RECRUIT_PITY, saveExpedition, claimArmory, buySupplyItem, buySlot, doDailyRecruit,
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
};
// 同一套程序绘制的纹章用于配队、补给与奖励，按品类先用主色与轮廓区分。
function itemKind(id) {
  if (['spear','blast','lance'].includes(id)) return '武器';
  if (['hook','magnet'].includes(id)) return '副具';
  if (['spike_barricade','knockback','frost_pool','triple_volley'].includes(id)) return '蓝图';
  return '同伴';
}
function itemTag(id) {
  if (id === 'spike_barricade' || id === 'frost_pool') return '防线';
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
    // 暖金武器轮廓：斜向长矛 + 武器特征
    polygon([[8,54],[22,58],[72,10],[60,4]],'rgba(255,176,84,0.16)');
    line([[16,56],[54,18]],'#d49752',6);
    if (id === 'blast') {
      ctx.beginPath(); ctx.arc(54,18,14,0,Math.PI*2); ctx.fillStyle='rgba(255,134,56,0.35)'; ctx.fill();
      polygon([[36,28],[49,10],[69,5],[62,25],[46,35]],'#ff9447');
    } else if (id === 'lance') {
      polygon([[38,34],[48,14],[71,4],[60,26],[46,38]],'#9ce0ff');
      line([[46,24],[66,8]],'#ffffff',2.5);
    } else {
      polygon([[41,32],[49,13],[68,4],[59,26],[50,31]],'#ffe5ad');
    }
    line([[38,28],[51,40]],'#f5cf82',4);
  } else if (category==='同伴') {
    // 人物/鸦剪影 + 鲜明职业色
    const colors={torch_thrower:'#e08642',frost_hunter:'#58c4e8',arbalest:'#7eb894',collector:'#e0b852',drummer:'#d96b7c',crow_scout:'#46d8c5'};
    const cloth=colors[id] || '#b5c2c7';
    if (id === 'crow_scout') {
      polygon([[12,34],[32,16],[48,18],[68,14],[54,32],[64,44],[42,40],[24,52],[28,36]],cloth);
      polygon([[44,20],[55,18],[48,26]],'#1b2a34');
      ctx.beginPath(); ctx.arc(46,23,2.5,0,Math.PI*2); ctx.fillStyle='#ffe28a'; ctx.fill();
      polygon([[26,48],[34,42],[38,52]],'#ffd06b');
    } else {
      polygon([[16,58],[22,42],[30,36],[24,25],[31,12],[42,6],[56,16],[58,31],[50,38],[62,45],[67,58]],cloth);
      polygon([[31,26],[46,17],[52,27],[48,37],[36,37]],'#213138');
      line([[37,28],[43,28]],'#ffe4a1',3);
      polygon([[20,57],[33,43],[41,49],[50,41],[61,56]],'#2f3f46');
    }
  } else if (category==='蓝图') {
    // 冰蓝图纸方框 + 高对比图案
    polygon([[14,10],[66,10],[62,54],[14,54]],'#2e6a82');
    ctx.strokeStyle='#8ce3ff'; ctx.lineWidth=2.5; ctx.strokeRect(15,11,49,42);
    if (id==='spike_barricade') {
      line([[22,44],[30,20],[40,44],[50,20],[58,44]],'#fff2c4',3.5);
      line([[20,35],[60,35]],'#ffd380',3);
    } else if (id==='frost_pool') {
      ctx.beginPath(); ctx.ellipse(40,33,18,10,0,0,Math.PI*2); ctx.fillStyle='#8ef0ff'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(40,33,11,5,0,0,Math.PI*2); ctx.strokeStyle='#e8ffff'; ctx.lineWidth=2; ctx.stroke();
    } else if (id==='triple_volley') {
      line([[22,44],[36,20]],'#ffe49e',3);
      line([[34,46],[48,18]],'#fff6d6',3.5);
      line([[46,44],[60,22]],'#ffe49e',3);
    } else {
      line([[22,38],[38,22],[36,33],[56,20]],'#ffd87a',3.5);
      line([[46,38],[58,38]],'#9ef2ff',3);
    }
  } else if (id==='hook') {
    // 翡翠副具轮廓
    ctx.beginPath(); ctx.arc(40,32,24,0,Math.PI*2); ctx.fillStyle='rgba(82,214,168,0.16)'; ctx.fill();
    line([[29,10],[48,23],[48,40],[40,49],[28,50],[20,42],[22,30]],'#9ef5d8',5.5);
    polygon([[17,34],[22,20],[29,33]],'#ffe094');
  } else {
    ctx.beginPath(); ctx.arc(40,32,24,0,Math.PI*2); ctx.fillStyle='rgba(82,214,168,0.16)'; ctx.fill();
    line([[24,14],[24,40],[30,48],[44,50],[54,42],[56,15]],'#8ef0d4',9);
    line([[24,14],[24,24]],'#ff8f6b',9); line([[56,15],[56,25]],'#7ec5ff',9);
  }
  parent.appendChild(canvas);
}
export function paintReward(medal, postId) {
  const rewards=['torch_thrower','spike_barricade','knockback','frost_hunter','blast','magnet','lance','collector','frost_pool','drummer'];
  medal.textContent='';
  if (postId) insignia(medal,rewards[postId-1]);
  else insignia(medal,'coin','金币');
}
const REWARD_INFO = [
  ['新同伴 · 永久解锁', ['火把掷手'], '自动向领头狼投火把，灼伤周围狼群', '已自动加入首发'],
  ['新蓝图 · 永久解锁', ['拒马蓝图', '开放后援蓝图格'], '营地可架设拒马，拦住中路冲锋', '已自动携带'],
  ['新蓝图 · 永久解锁', ['震退蓝图', '开放补给（招募 / 军需）'], '满蓄命中震退附近敌人，打断啃障与嚎叫', '可在配队后援蓝图格携带'],
  ['新同伴 · 永久解锁', ['霜晶猎手', '开放后援同伴格'], '自动投出霜晶，减速领头影狼', '点灰锁格可花金币继续扩容'],
  ['新武器 · 永久解锁', ['范围标枪', '开放无尽守夜'], '命中爆开火焰，灼伤周围狼群', '可在配队页装备'],
  ['新副具 · 永久解锁', ['磁吸器'], '轻点战场，一次吸回落点周围一片晶石', '可在配队页装备'],
  ['永久军备 · 二选一', ['贯甲矛 / 重弩手'], '选择一件立刻收入配队，另一件将上架军需', '直接点选领取'],
  ['新同伴 · 永久解锁', ['晶石采集员'], '部署后每夜进营地额外带回 8 晶石', '可在配队页编入队伍'],
  ['新蓝图 · 永久解锁', ['霜池蓝图', '新增 1 个蓝图格'], '经过池面的敌人持续减速', '可在配队页携带'],
  ['新同伴 · 永久解锁', ['战鼓手'], '周期擂鼓，短时加快同伴攻击', '可在配队页编入队伍'],
];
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
  const GUIDE_FLOW = {
    leader: {
      entry: 'open-pack', entryTip: '点「配队」查看刚加入的火把掷手。',
      page: 'pack', group: 'allies', tabTip: '点「同伴」查看火把掷手。',
      targetSel: '[data-item="torch_thrower"]',
      finalTip: '火把掷手已放入上方首发格，开场就会自动投火把。',
    },
    blueprints: {
      entry: 'open-pack', entryTip: '点「配队」查看新解锁的拒马蓝图与后援格。',
      page: 'pack', group: 'blueprints', tabTip: '点「蓝图」查看拒马蓝图。',
      targetSel: '[data-guide="reserve-bp"]',
      finalTip: '上方是后援蓝图格：携带的蓝图会进入营地商店，花晶石即可架设或生效。',
    },
    supply: {
      entry: 'open-supply', entryTip: '补给已开放！点这里查看每日免费招募与军需。',
      page: 'supply',
      targetSel: '[data-guide="supply-tabs"]',
      finalTip: '每天可免费招募一次（10 次保底出稀有同伴/蓝图），也能在军需里用金币直接兑换「拾晶鸦」和「三连齐射蓝图」。',
    },
    reserve: {
      entry: 'open-pack', entryTip: '点「配队」查看新解锁的霜晶猎手与后援同伴格。',
      page: 'pack', group: 'allies', tabTip: '点「同伴」查看霜晶猎手。',
      targetSel: '[data-guide="reserve-ally"]',
      finalTip: '上方是后援同伴格：首发开场参战，后援在营地花晶石招入。点灰锁格可直接花金币扩容。',
    },
  };
  let selected = 0, page = 'map', group = 'all', supplyTab = 'recruit', busy = false, message = '';
  // slotPopup: { text: string, buyKind?: 'third'|'fourth'|'blueprint', price?: number, canBuy?: boolean } | null
  let slotPopup = null;
  let recruitResult = null;
  // armedSlot: { kind: 'weapon'|'tool'|'ally'|'blueprint', index: number } | null
  let armedSlot = null, pickedAlly = '', guideNodes = [];

  function clearSpotlight() {
    for (const n of guideNodes) n.remove();
    guideNodes = [];
  }
  function showSpotlight(target, text, withDone) {
    clearSpotlight();
    if (!target) {
      if (p.guide) { p.guide = ''; saveExpedition(p); }
      return;
    }
    const r = target.getBoundingClientRect();
    if (!r.width || !r.height) {
      if (p.guide) { p.guide = ''; saveExpedition(p); }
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
    if (withDone) {
      const done = document.createElement('button');
      done.type = 'button';
      done.textContent = '知道了';
      done.onclick = () => { p.guide = ''; saveExpedition(p); clearSpotlight(); render(); };
      tip.appendChild(done);
    }
    document.body.appendChild(tip);
    guideNodes.push(tip);

    const tr = tip.getBoundingClientRect();
    const placeAbove = bottom + tr.height + 34 > vh && top > tr.height + 34;
    const ty = placeAbove ? Math.max(12, top - tr.height - 28) : Math.min(vh - tr.height - 12, bottom + 28);
    const tx = Math.max(12, Math.min(vw - tr.width - 12, (left + right - tr.width) / 2));
    tip.style.top = `${ty}px`;
    tip.style.left = `${tx}px`;

    // 动态指向箭头，明确指向被高亮的目标区域
    const arrow = document.createElement('div');
    arrow.className = 'guide-arrow ' + (placeAbove ? 'point-down' : 'point-up');
    const ax = Math.max(18, Math.min(vw - 18, (left + right) / 2));
    const ay = placeAbove ? Math.max(8, top - 22) : Math.min(vh - 24, bottom + 4);
    arrow.style.left = `${ax}px`;
    arrow.style.top = `${ay}px`;
    document.body.appendChild(arrow);
    guideNodes.push(arrow);
  }
  function syncSpotlight() {
    clearSpotlight();
    if (panel.hidden || !p.guide || !GUIDE_FLOW[p.guide]) return;
    const cfg = GUIDE_FLOW[p.guide];
    requestAnimationFrame(() => {
      if (panel.hidden || !p.guide) return;
      if (page === 'map') {
        const btn = panel.querySelector(`[data-guide="${cfg.entry}"]`);
        showSpotlight(btn, cfg.entryTip, false);
      } else if (page === cfg.page) {
        if (cfg.group && group !== cfg.group) {
          const tab = panel.querySelector(`[data-guide="tab-${cfg.group}"]`);
          showSpotlight(tab, cfg.tabTip, false);
        } else {
          const target = panel.querySelector(cfg.targetSel);
          if (target && target.scrollIntoView) target.scrollIntoView({ block: 'nearest' });
          requestAnimationFrame(() => {
            if (panel.hidden || !p.guide) return;
            showSpotlight(panel.querySelector(cfg.targetSel), cfg.finalTip, true);
          });
        }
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
    render();
    panel.scrollTop = 0;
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
    element(sigil, 'small', itemTag(id));
    const body = element(card, 'span', '', 'gear-copy');
    element(body, 'strong', ITEM_NAMES[id]);
    element(body, 'small', desc);
    if (category === '武器') element(body, 'small', (id === 'blast' ? '爆炸 1 伤 · 半径 3.2 米' : '普通 1 伤 · 满蓄 2 伤') + ' · 间隔 0.6 秒 · 满蓄 1.25 秒', 'gear-values');
    element(card, 'b', note, 'gear-state');
    return card;
  }
  function begin(daily) {
    if (busy || (!daily && selected > p.cleared)) return;
    busy = true;
    clearSpotlight();
    panel.hidden = true;
    launch(selected, daily);
  }
  function hasSupplyHint() {
    const today = new Date().toLocaleDateString('en-CA');
    if (p.cleared >= 3 && p.lastDraw !== today) return true;
    if (p.cleared >= 7 && p.armory.length === 1) return true;
    return false;
  }
  function mapPage(post) {
    const open = selected <= p.cleared;
    heading(panel, ['雪原','石桥','峡谷'][post.id <= 2 ? 0 : post.id <= 5 ? 1 : 2] + ' · 据点 ' + post.id + ' · 共 ' + post.nights.length + ' 夜', post.name, true);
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
    element(panel, 'p', (selected < p.cleared ? '已点亮 · ' : '首通奖励 · ') + post.reward + '（共 ' + post.nights.length + ' 夜）', 'route-reward');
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
      if (p.guide && GUIDE_FLOW[p.guide]?.page === 'pack') group = 'all';
      changePage('pack');
    });
    pack.dataset.guide = 'open-pack';
    if (p.guide && GUIDE_FLOW[p.guide]?.entry === 'open-pack') pack.classList.add('guide-glow');

    if (p.cleared >= 3) {
      const sup = button(tabs, hasSupplyHint() ? '补给 · 新' : '补给', () => {
        supplyTab = 'recruit';
        changePage('supply');
      });
      sup.dataset.guide = 'open-supply';
      if (p.guide === 'supply') sup.classList.add('guide-glow');
    }
    if (p.cleared >= 5) {
      const mod = getDailyEndlessMod();
      const btn = button(tabs, '无尽守夜', () => begin(true), '', !p.armory.length && p.cleared >= 7);
      btn.title = '今日主题：' + mod.name;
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
      if (opts.locked) insignia(b, 'lock', '锁');
      else if (opts.itemId) insignia(b, opts.itemId);
      else insignia(b, opts.emptyKind || 'blueprints', '空');
      return b;
    }

    // 首发区：主武器 + 副具 +（解锁后）首发同伴
    const startSec = element(fixed, 'div', '', 'slot-section');
    element(startSec, 'div', '首发', 'slot-label');
    const startRow = element(startSec, 'div', '', 'slot-row');
    slotBox(startRow, {
      starter: true, itemId: p.weapon, aria: '主武器：' + ITEM_NAMES[p.weapon],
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
        for (let i = 0; i < 3; i++) {
          const locked = i >= bpCap;
          const canBuySlot = !p.extraBlueprint;
          const unlockTip = canBuySlot
            ? `开启新蓝图格，需 ${BLUEPRINT_SLOT_PRICE} 金币（点亮第 9 据点也可免费 +1）`
            : '点亮第 9 据点（山口双塔）免费开启';
          slotBox(bpRow, {
            locked, itemId: locked ? '' : p.blueprints[i], emptyKind: 'blueprints',
            aria: locked ? unlockTip : '后援蓝图 ' + (i + 1),
            chosen: !locked && armedSlot && armedSlot.kind === 'blueprint' && armedSlot.index === i,
            onClick: () => {
              if (locked) {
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
          itemCard(scroll, id, equipped ? '已携带' : '携带', () => {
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
          const card = itemCard(scroll, id, at === 0 ? '首发' : at > 0 ? '后援' : '编入', () => {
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
          itemCard(scroll, id, p[field] === id ? '已装备' : '装备', () => {
            p[field] = id;
            armedSlot = null;
            slotPopup = null;
            saveExpedition(p);
            render();
          });
        }
      }
    }
  }
  function supplyPage() {
    heading(panel, '前线补给站', '补给', true);
    const tabs = element(panel, 'div', '', 'kit-tabs');
    tabs.dataset.guide = 'supply-tabs';
    button(tabs, '每日招募', () => { supplyTab = 'recruit'; message = ''; render(); }, supplyTab === 'recruit' ? 'chosen' : '');
    const missingArmory = p.cleared >= 7 && p.armory.length === 1 ? ['lance', 'arbalest'].find(id => !p.armory.includes(id)) : '';
    button(tabs, missingArmory ? '军需 · 新' : '军需', () => { supplyTab = 'armory'; message = ''; render(); }, supplyTab === 'armory' ? 'chosen' : '');

    if (supplyTab === 'recruit') {
      const today = new Date().toLocaleDateString('en-CA');
      const drawn = p.lastDraw === today;
      const seal = element(panel, 'div', '', 'recruit-seal');
      if (recruitResult) {
        if (recruitResult.type === 'item') {
          insignia(seal, recruitResult.id);
          element(panel, 'h3', '招募获得 · ' + ITEM_NAMES[recruitResult.id], 'pack-caption center-text');
        } else {
          insignia(seal, 'coin', '金币');
          element(panel, 'h3', '招募获得 · ' + recruitResult.amount + ' 金币', 'pack-caption center-text');
        }
      } else {
        insignia(seal, 'coin', '金币');
        element(panel, 'p', '每日免费拆一次征召令：保底 20–40 金币，有机会直接获得「拾晶鸦」或「三连齐射蓝图」。', 'center-text');
      }
      const left = Math.max(1, RECRUIT_PITY - (p.recruitPity || 0));
      const poolLeft = ['crow_scout', 'triple_volley'].filter(id => !p.supplyOwned.includes(id)).length + (missingArmory ? 1 : 0);
      if (poolLeft > 0) {
        element(panel, 'p', `保底进度：再抽 ${left} 次必得未拥有稀有物品`, 'recruit-pity');
      }
      button(panel, drawn ? '今日已招募（明日刷新）' : '拆开今日征召令', () => {
        const res = doDailyRecruit(p);
        if (!res) return;
        recruitResult = res;
        render();
      }, 'march recruit-btn', drawn);
    } else {
      element(panel, 'p', '用守夜积攒的金币直接兑换稀有同伴与蓝图。');
      if (missingArmory) {
        itemCard(panel, missingArmory, ARMORY_PRICE + ' 金币', () => {
          if (claimArmory(p, missingArmory, ARMORY_PRICE)) {
            message = '已兑换 · ' + ITEM_NAMES[missingArmory];
            render();
          }
        }, p.gold < ARMORY_PRICE);
      }
      for (const id of ['crow_scout', 'triple_volley']) {
        const owned = p.supplyOwned.includes(id);
        const price = SUPPLY_PRICES[id];
        itemCard(panel, id, owned ? '已拥有' : price + ' 金币', () => {
          if (owned || p.gold < price) return;
          if (buySupplyItem(p, id)) {
            message = '已兑换 · ' + ITEM_NAMES[id];
            render();
          }
        }, owned || p.gold < price);
      }
    }
  }

  function render(index = selected) {
    selected = index;
    panel.textContent = '';
    panel.dataset.page = page;
    document.getElementById('atlas-progress').textContent = p.cleared + ' / ' + OUTPOSTS.length + ' 已点亮';
    if (page === 'map') mapPage(OUTPOSTS[selected]);
    else {
      if (page === 'pack') packPage(); else supplyPage();
      button(panel, '返回沙盘', () => changePage('map'), 'return-map');
    }
    if (message && !(page === 'supply' && supplyTab === 'recruit')) element(panel, 'p', message, 'kit-message');
    syncSpotlight();
  }
  return {
    show() {
      busy = false;
      page = 'map';
      message = '';
      slotPopup = null;
      recruitResult = null;
      armedSlot = null;
      pickedAlly = '';
      panel.hidden = false;
      panel.scrollTop = 0;
      syncSpotlight();
    },
    render,
  };
}
