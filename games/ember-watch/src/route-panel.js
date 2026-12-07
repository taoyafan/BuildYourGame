import { OUTPOSTS } from './campaign.js';
import { ITEM_NAMES, availableItems, slotCount, knownBlueprints, blueprintCapacity, BLUEPRINT_SLOT_PRICE, FOURTH_SLOT_PRICE, saveExpedition, claimArmory, THIRD_SLOT_PRICE, ARMORY_PRICE } from './expedition.js';

const kit = {
  spear: '按住拖动瞄准，松手投矛。蓄满后可贯穿。',
  blast: '命中时爆开，击伤落点附近的狼群。',
  lance: '矛尖贯穿正面甲板，直接伤到披甲兽。',
  hook: '轻点雪地上的晶石，把余烬钩回手边。',
  magnet: '轻点战场，一次吸回身边 22 米内的晶石。钩爪则可瞄准远处单颗晶石。',
  torch_thrower: '向最前面的狼投火把，灼伤附近的狼群。',
  frost_hunter: '自动投出霜晶，使领头的狼减速。',
  arbalest: '自动发射重弩，优先射击披甲兽。',
  collector: '部署后，每次进入营地额外获得 8 余烬。',
  drummer: '周期性擂鼓，短时间加快同伴攻击。',
  spike_barricade: '阻住中路的狼。啃障狼累计咬中三口可拆毁拒马。',
  frost_pool: '经过池面的敌人会持续减速。',
  knockback: '蓄满命中时，推回命中点附近正在奔跑的普通狼。',
};
// 同一套程序绘制的纹章用于行装与奖励，外形先区分物品类别。
function itemKind(id) {
  if (['spear','blast','lance'].includes(id)) return '武器';
  if (['hook','magnet'].includes(id)) return '副具';
  if (['spike_barricade','knockback','frost_pool'].includes(id)) return '蓝图';
  return '同伴';
}
function insignia(parent, id, category=itemKind(id)) {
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
  if (category==='武器') {
    line([[18,56],[55,18]],'#be8c56',6);
    const broad=id==='blast'?10:0;
    polygon([[41-broad,32],[49,13],[68,4],[59,26],[50,31+broad]],id==='blast'?'#ffa55c':'#c7e6e4');
    polygon([[49,30],[68,4],[54,27]],id==='lance'?'#91c4dc':'#819b9e');
    line([[40,29],[52,39]],'#eccb86',4);
  } else if (category==='同伴') {
    const colors={torch_thrower:'#d19258',frost_hunter:'#85c8d9',arbalest:'#a3b9bf',collector:'#bca865',drummer:'#c78f8b'};
    const cloth=colors[id];
    polygon([[14,58],[20,43],[29,36],[23,26],[30,12],[42,5],[57,17],[60,32],[51,39],[64,46],[70,58]],cloth);
    polygon([[31,27],[46,17],[53,27],[49,38],[36,38]],'#26363c');
    line([[37,29],[42,29]],'#f8dda1',3);
    polygon([[18,57],[32,42],[41,49],[51,40],[63,56]],'#46545a');
  } else if (category==='蓝图') {
    polygon([[18,11],[64,8],[59,53],[13,57]],'#80a9b3');
    line([[18,12],[63,9]],'#e9d9a9',6); line([[13,55],[58,51]],'#d8ca9e',6);
    line(id==='spike_barricade'?[[24,41],[32,21],[43,41],[50,19]]:id==='frost_pool'?[[23,35],[32,28],[44,27],[51,33],[43,40],[28,41],[23,35]]:[[23,38],[39,23],[36,33],[51,22]],'#eff1d8',3);
  } else if (id==='hook') {
    line([[29,8],[48,23],[48,40],[40,49],[28,50],[20,42],[22,30]],'#cfdfd7',6);
    polygon([[17,34],[22,21],[28,33]],'#e7c185');
  } else {
    line([[24,14],[24,40],[30,48],[44,50],[54,42],[56,15]],'#a8cfce',10);
    line([[24,14],[24,23]],'#e79c7c',10); line([[56,15],[56,24]],'#91bfe4',10);
  }
  parent.appendChild(canvas);
}
export function paintReward(medal, postId) {
  const rewards=['torch_thrower','spike_barricade','knockback','frost_hunter','blast','magnet','lance','collector','frost_pool','drummer'];
  medal.textContent=postId ? '' : '◈';
  if (postId) insignia(medal,rewards[postId-1]);
}
const REWARD_INFO = [
  ['新同伴 · 永久解锁', '自动向领头狼投火把，灼伤周围狼群', '已自动加入首发'],
  ['新蓝图 · 永久解锁', '营地可架设拒马，拦住中路冲锋', '已放进蓝图袋 · 开放防线位'],
  ['新蓝图 · 永久解锁', '蓄满命中时推回附近奔跑的普通狼', '可在背包蓝图袋携带'],
  ['新同伴 · 永久解锁', '自动投出霜晶，减速领头的影狼', '开放第二同伴位 · 商店开放第三位'],
  ['新武器 · 永久解锁', '命中落点爆开火焰，灼伤周围狼群', '可在背包装备 · 开放每日挑战'],
  ['新副具 · 永久解锁', '轻点战场，一次吸回 22 米内晶石', '可在背包副具栏装备'],
  ['永久军备 · 二选一', '贯甲矛（破甲）或重弩手（专射披甲兽）', '返回沙盘领取'],
  ['新同伴 · 永久解锁', '部署后每次进营地额外带回 8 余烬', '可在背包编入队伍'],
  ['新蓝图 · 永久解锁', '经过霜池的敌人持续减速', '蓝图位 +1 · 可在背包携带'],
  ['新同伴 · 永久解锁', '周期性擂鼓，短时间加快同伴攻击', '可在背包编入队伍'],
];
export function rewardInfo(postId) {
  const [tag, desc, where] = REWARD_INFO[postId - 1] || ['守夜战利品', '', ''];
  return { tag, desc, where };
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
  let selected = 0, page = 'map', group = 'all', partySlot = 0, busy = false, message = '';
  // 两种顺序都行：先点格子再点同伴，或先点同伴再点格子
  let slotArmed = false, pickedAlly = '';

  function changePage(next) {
    page = next;
    message = '';
    slotArmed = false;
    pickedAlly = '';
    render();
    panel.scrollTop = 0;
  }
  function heading(label, title, balance) {
    const bar = element(panel, 'div', '', 'kit-heading');
    const titles = element(bar, 'div', '');
    element(titles, 'small', label);
    element(titles, 'h2', title);
    if (balance) element(bar, 'b', '◈ ' + p.gold + ' 金币', 'balance');
  }
  function itemCard(parent, id, note, action) {
    const card = action ? button(parent, '', action, 'gear-card') : element(parent, 'div', '', 'gear-card');
    const desc = kit[id];
    card.dataset.item = id;
    const category = itemKind(id);
    const sigil = element(card, 'span', '', 'gear-sigil');
    insignia(sigil,id,category);
    sigil.dataset.kind = category;
    element(sigil, 'small', category);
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
    panel.hidden = true;
    launch(selected, daily);
  }
  function mapPage(post) {
    const open = selected <= p.cleared;
    heading(['雪原','石桥','峡谷'][post.id <= 2 ? 0 : post.id <= 5 ? 1 : 2] + '  /  据点 ' + post.id + '　·　' + post.nights.length + ' 夜', post.name, true);
    const intel = ['独狼近扑，末夜出现赤眸狼。','成群影狼入林，首发同伴可支援中路。','啃障狼会蓄力撕咬拒马，第三口拆毁。','桥边快狼绕开中路，与啃障狼同时推进。','两翼快狼夹击，后援可在营地部署。','蓝鬃狼仰头嚎叫，及时命中可以打断呼援。','披甲兽正面减伤，冲近侧身时暴露弱点。','甲兽护住中路，留意两侧越过它的快狼。','两路连续进攻，携带的防线在营地部署。','狼王半血召援，扑中后会退半步再次蓄扑。'];
    element(panel, 'p', intel[selected], 'post-intel');
    element(panel, 'p', (selected < p.cleared ? '已点亮　' : '首通奖励　') + post.reward, 'route-reward');
    if (p.cleared >= 7 && !p.armory.length) {
      element(panel, 'p', '旧矿道首通 · 点选一件永久军备');
      for (const id of ['lance','arbalest']) itemCard(panel, id, '领取', () => {
        if (claimArmory(p, id, 0)) { message = '已收入背包 · ' + ITEM_NAMES[id]; render(); }
      });
    } else {
      const nav = element(panel, 'div', '', 'route-nav');
      button(nav, '‹', () => select(selected - 1), 'step', selected === 0).setAttribute('aria-label', '上一据点');
      button(nav, open ? '出　征' : '守住前一据点后开放', () => begin(false), 'march', !open);
      button(nav, '›', () => select(selected + 1), 'step', selected === OUTPOSTS.length - 1).setAttribute('aria-label', '下一据点');
    }
    const tabs = element(panel, 'div', '', 'kit-tabs');
    const pack = button(tabs, p.guide ? '背包 · 查看新装备' : '背包 · 配队', () => {
      if (p.guide) group = p.guide === 'blueprints' ? 'blueprints' : 'allies';
      changePage('pack');
    });
    if (p.guide) pack.classList.add('guide-glow');
    if (p.cleared >= 4) button(tabs, '军需商店', () => changePage('store'));
    if (p.armory.length) button(tabs, '招募', () => changePage('recruit'));
    if (p.cleared >= 5) button(tabs, '每日挑战', () => begin(true), '', !p.armory.length && p.cleared >= 7);
  }
  function packPage() {
    heading('远征行装', '守夜人背包', true);
    const items = availableItems(p);
    if (p.guide) {
      const guides = {leader:'火把掷手已经站在首发位，下次开战会自动攻击。',reserve:'首发开场参战。后援随队，在营地花余烬招入战斗。点选位置再选同伴，或先选同伴再点位置。',blueprints:'拒马已放进蓝图袋。只有携带的蓝图才会在营地出售。'};
      const guide = element(panel,'div','','pack-guide');
      element(guide,'span',guides[p.guide]);
      button(guide,'知道了',()=>{p.guide=''; saveExpedition(p); render();});
    }
    function assign(id, slot) {
      const at=p.party.indexOf(id);
      if (slot>=p.party.length && at>=0) {message='该同伴已经在阵中，请选一位尚未上阵的同伴。'; return;}
      if (at>=0) p.party[at]=p.party[slot];
      p.party[Math.min(slot,p.party.length)]=id;
      message=''; saveExpedition(p);
    }
    function partyRow(label, from, to) {
      if (from>=to) return;
      element(panel,'h3',label,'pack-caption');
      const row = element(panel,'div','','formation');
      for (let i=from; i<to; i++) {
        const slot=button(row,'',()=>{
          if (pickedAlly) { assign(pickedAlly,i); pickedAlly=''; slotArmed=false; }
          else { partySlot=i; slotArmed=!(slotArmed && partySlot===i); group='allies'; message=slotArmed?'再从下方背包选一位同伴放入':''; }
          render();
        },slotArmed && i===partySlot?'chosen':'');
        element(slot,'small',i ? '后援 '+i : '首发');
        element(slot,'strong',ITEM_NAMES[p.party[i]] || '待编入');
      }
    }
    partyRow('首发 · 开场参战',0,Math.min(1,slotCount(p)));
    partyRow('后援 · 在营地招入',1,slotCount(p));
    element(panel,'h3','背包','pack-caption');
    const tabs = element(panel, 'div', '', 'kit-tabs');
    for (const [key,label] of Object.entries(groups)) button(tabs,label,()=>{group=key; render();},group===key?'chosen':'');
    const lists = {weapons:items.weapons, tools:items.tools, allies:items.allies, blueprints:knownBlueprints(p)};
    for (const [kind,ids] of Object.entries(lists)) {
      if (group!=='all' && group!==kind) continue;
      if (kind==='blueprints' && ids.length) element(panel,'p','蓝图袋 '+p.blueprints.length+' / '+blueprintCapacity(p)+'　·　只有携带的蓝图会在营地出现。');
      if (!ids.length && group===kind) element(panel,'p',kind==='allies'?'点亮雪原哨站，招募首位同伴。':'点亮林缘营地，领取拒马蓝图。');
      for (const id of ids) {
        if (kind==='blueprints') {
          const equipped=p.blueprints.includes(id);
          itemCard(panel,id,equipped?'收回背包':'携带',()=>{
            if (equipped) p.blueprints=p.blueprints.filter(other=>other!==id);
            else if (p.blueprints.length<blueprintCapacity(p)) p.blueprints.push(id);
            else {message='蓝图袋已满，先收回一张再换入。'; render(); panel.scrollTop=panel.scrollHeight; return;}
            message=''; saveExpedition(p); render();
          });
        } else if (kind==='allies') {
          const at=p.party.indexOf(id);
          const card=itemCard(panel,id,at===0?'首发':at>0?'后援 '+at:'编入',()=>{
            if (slotArmed) { assign(id,partySlot); slotArmed=false; }
            else { pickedAlly=pickedAlly===id?'':id; message=pickedAlly?'已选中 '+ITEM_NAMES[id]+'，点首发或后援格放入':''; }
            render();
          });
          if (pickedAlly===id) card.classList.add('chosen');
        } else {
          const field=kind==='weapons'?'weapon':'tool';
          itemCard(panel,id,p[field]===id?'已装备':'装备',()=>{p[field]=id; saveExpedition(p); render();});
        }
      }
    }
  }
  function storePage() {
    heading('守夜人军需处', '军需商店', true);
    element(panel, 'p', '守住每一夜、击退影狼都能积攒金币。战败也会结算。');
    const slots = element(panel, 'div', '', 'store-lot');
    element(slots, 'strong', '第三同伴位');
    element(slots, 'small', '多携带一名后援，可在营地招入战场。');
    button(slots, p.thirdSlot ? '已开启' : p.cleared < 4 ? '点亮桥面后可购 · ' + THIRD_SLOT_PRICE + ' 金币' : THIRD_SLOT_PRICE + ' 金币 · 开启', () => {
      if (p.thirdSlot || p.cleared < 4 || p.gold < THIRD_SLOT_PRICE) return;
      p.gold -= THIRD_SLOT_PRICE; p.thirdSlot = true;
      p.party = [...new Set([...p.party, ...availableItems(p).allies])].slice(0, slotCount(p));
      saveExpedition(p); message = '第三同伴位已开启'; render();
    }, '', p.thirdSlot || p.cleared < 4 || p.gold < THIRD_SLOT_PRICE);
    function sellSlot(name, detail, price, owned, buy) {
      const lot=element(panel,'div','','store-lot');
      element(lot,'strong',name); element(lot,'small',detail);
      button(lot,owned?'已开启':price+' 金币 · 开启',()=>{
        if (owned || p.gold<price) return;
        p.gold-=price; buy(); saveExpedition(p); message=name+'已开启'; render();
      },'',owned || p.gold<price);
    }
    sellSlot('蓝图袋扩容','永久增加一个可携带位，可以留空。',BLUEPRINT_SLOT_PRICE,p.extraBlueprint,()=>{p.extraBlueprint=true;});
    if (p.thirdSlot && availableItems(p).allies.length>=4) sellSlot('第四同伴位','可再携带一位后援。',FOURTH_SLOT_PRICE,p.fourthSlot,()=>{
      p.fourthSlot=true; p.party=[...new Set([...p.party,...availableItems(p).allies])].slice(0,4);
    });
    const rack = element(panel, 'div', '', 'store-lot');
    element(rack, 'strong', '旧矿道军械');
    if (!p.armory.length) { element(rack, 'small', '点亮旧矿道后在沙盘任选一件。另一件可用金币兑换或每日招募获得。'); return; }
    const missing = ['lance','arbalest'].find(id => !p.armory.includes(id));
    if (!missing) { element(rack, 'small', '贯甲矛和重弩手均已收入背包。'); return; }
    element(rack, 'small', ITEM_NAMES[missing] + ' · ' + kit[missing]);
    button(rack, ARMORY_PRICE + ' 金币 · 兑换', () => { if (claimArmory(p, missing, ARMORY_PRICE)) {message = '已收入背包 · ' + ITEM_NAMES[missing]; render();} }, '', p.gold < ARMORY_PRICE);
  }
  function recruitPage() {
    heading('烽火征召', '每日招募', true);
    const missing=['lance','arbalest'].find(id=>!p.armory.includes(id));
    const day=()=>new Date().toLocaleDateString('en-CA');
    if (message) {
      element(panel,'div','✧','recruit-seal');
      element(panel,'h3',message,'pack-caption');
    } else element(panel,'p',missing ? '今日信使可带回'+ITEM_NAMES[missing]+'或 8 金币。' : '旧矿道军械已收集齐。');
    if (!missing) return;
    button(panel,p.lastDraw===day()?'今日已招募':'拆开今日征召令',()=>{
      if (p.lastDraw===day() || p.armory.includes(missing)) return;
      p.lastDraw=day();
      if (Math.random()<.35) { claimArmory(p,missing,0); message='招募所得 · '+ITEM_NAMES[missing]; }
      else { p.gold+=8; saveExpedition(p); message='招募所得 · 8 金币'; }
      render();
    },'march',p.lastDraw===day());
  }

  function render(index = selected) {
    selected = index;
    panel.textContent = '';
    panel.dataset.page = page;
    document.getElementById('atlas-progress').textContent = p.cleared + ' / ' + OUTPOSTS.length + ' 已点亮';
    if (page === 'map') mapPage(OUTPOSTS[selected]);
    else {
      if (page === 'pack') packPage(); else if (page === 'recruit') recruitPage(); else storePage();
      button(panel, '返回沙盘', () => changePage('map'), 'return-map');
    }
    if (message && page!=='recruit') element(panel, 'p', message, 'kit-message');
  }
  return {
    show() {
      busy = false;
      page = 'map';
      message = '';
      panel.hidden = false;
      panel.scrollTop = 0;
    },
    render,
  };
}
