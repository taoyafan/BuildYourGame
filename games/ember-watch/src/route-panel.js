import { OUTPOSTS } from './campaign.js';
import { ITEM_NAMES, availableItems, slotCount, saveExpedition, claimArmory, THIRD_SLOT_PRICE, ARMORY_PRICE } from './expedition.js';

const kit = {
  spear: ['➶', '按住拖动瞄准，松手投矛。蓄满后可贯穿。'],
  blast: ['✹', '命中时爆开，击伤落点附近的狼群。'],
  lance: ['➶', '矛尖贯穿正面甲板，直接伤到披甲兽。'],
  hook: ['⚓', '轻点雪地上的晶石，把余烬钩回手边。'],
  magnet: ['⊂', '轻点战场收集一片晶石，代替逐颗甩钩。'],
  torch_thrower: ['♨', '向最前面的狼投火把，灼伤附近的狼群。'],
  frost_hunter: ['❄', '自动投出霜晶，使领头的狼减速。'],
  arbalest: ['➳', '自动发射重弩，优先射击披甲兽。'],
  collector: ['✧', '部署后，每次进入营地额外获得 8 余烬。'],
  drummer: ['♫', '周期性擂鼓，短时间加快同伴攻击。'],
  spike_barricade: ['╳', '阻住中路的狼。啃障狼累计咬中三口可拆毁拒马。'],
  frost_pool: ['❄', '经过池面的敌人会持续减速。'],
  knockback: ['➴', '蓄满命中时，推回命中点附近正在奔跑的普通狼。'],
};
export const rewardGuide = [
  '火把掷手已加入首发。下一据点开战时，他会自动向领头狼投火把。',
  '从石桥南端的第一座营地起，可以用余烬架设拒马，拦住中路。',
  '营地可以刷出震退强化。购买后，蓄满的标枪能把狼推回去。',
  '在背包点选同伴位安排首发和后援。第三同伴位已在军需商店开放购买。',
  '在背包换上范围标枪即可打出爆炸。沙盘也已开放每日挑战。',
  '在背包的副具栏装上磁吸器，下一次出征即可成批拾取晶石。',
  '回沙盘领取贯甲矛或重弩手。另一件可在军需商店取得。',
  '在背包将采集员编入队伍。部署后，他会为每次扎营带回余烬。',
  '霜池蓝图已加入营地。可以和拒马一起部署，减缓敌人推进。',
  '在背包将战鼓手编入队伍，鼓声能加快同伴的攻击节奏。',
];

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
  const groups = { weapons:'主武器', tools:'副具', allies:'同伴', blueprints:'蓝图' };
  let selected = 0, page = 'map', group = 'weapons', partySlot = 0, busy = false, message = '';

  function changePage(next) {
    page = next;
    message = '';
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
    const [icon, desc] = kit[id];
    card.dataset.item = id;
    element(card, 'span', icon, 'gear-sigil');
    const body = element(card, 'span', '', 'gear-copy');
    element(body, 'strong', ITEM_NAMES[id]);
    element(body, 'small', desc);
    element(card, 'b', note, 'gear-state');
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
    button(tabs, '背包 · 配队', () => changePage('pack'));
    button(tabs, '军需商店', () => changePage('store'));
    if (p.cleared >= 5) button(tabs, '每日挑战', () => begin(true), '', !p.armory.length && p.cleared >= 7);
  }
  function packPage() {
    heading('远征行装', '守夜人背包', true);
    const tabs = element(panel, 'div', '', 'kit-tabs');
    for (const [key, label] of Object.entries(groups)) button(tabs, label, () => {group = key; render();}, group === key ? 'chosen' : '');
    const items = availableItems(p);
    const list = group === 'blueprints' ? [...items.defenses, ...(p.cleared >= 3 ? ['knockback'] : [])] : items[group];
    if (group === 'weapons' || group === 'tools') element(panel, 'p', '点选装备，下次出征时直接带入战场。');
    if (group === 'blueprints' && list.length) element(panel, 'p', '已取得的蓝图会进入营地货架，用本局余烬购买后生效。');
    if (group === 'allies') {
      element(panel, 'p', '首发直接参战。后援随队，在营地用余烬部署。');
      const slots = element(panel, 'div', '', 'kit-tabs');
      for (let i = 0; i < slotCount(p); i++) button(slots, (i ? '后援 ' + i : '首发') + ' · ' + (ITEM_NAMES[p.party[i]] || '待招募'), () => {partySlot = i; render();}, i === partySlot ? 'chosen' : '', !p.party[i]);
    }
    if (!list.length) element(panel, 'p', group === 'allies' ? '点亮雪原哨站，火把掷手就会加入队伍。' : '点亮林缘营地，取得第一张拒马蓝图。', 'kit-empty');
    for (const id of list) {
      if (group === 'blueprints') { itemCard(panel, id, '营地可购'); continue; }
      const field = group === 'weapons' ? 'weapon' : 'tool';
      const ally = group === 'allies';
      const active = (ally ? p.party[partySlot] : p[field]) === id;
      itemCard(panel, id, active ? (ally ? '已编入此位' : '已装备') : ally ? '编入此位' : '装备', () => {
        if (ally) {
          const previous = p.party.indexOf(id);
          if (previous >= 0) p.party[previous] = p.party[partySlot];
          p.party[partySlot] = id;
        } else p[field] = id;
        saveExpedition(p);
        render();
      });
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
    const rack = element(panel, 'div', '', 'store-lot');
    element(rack, 'strong', '旧矿道军械');
    if (!p.armory.length) { element(rack, 'small', '点亮旧矿道后在沙盘任选一件。另一件可用金币兑换或每日招募获得。'); return; }
    const missing = ['lance','arbalest'].find(id => !p.armory.includes(id));
    if (!missing) { element(rack, 'small', '贯甲矛和重弩手均已收入背包。'); return; }
    element(rack, 'small', ITEM_NAMES[missing] + ' · ' + kit[missing][1]);
    button(rack, ARMORY_PRICE + ' 金币 · 兑换', () => { if (claimArmory(p, missing, ARMORY_PRICE)) {message = '已收入背包 · ' + ITEM_NAMES[missing]; render();} }, '', p.gold < ARMORY_PRICE);
    const today = new Date().toLocaleDateString('en-CA');
    button(rack, p.lastDraw === today ? '今日已招募' : '每日免费招募', () => {
      if (p.lastDraw === today) return;
      p.lastDraw = today;
      if (Math.random() < 0.35) { claimArmory(p, missing, 0); message = '招募所得 · ' + ITEM_NAMES[missing]; }
      else { p.gold += 8; saveExpedition(p); message = '招募所得 · 8 金币'; }
      render();
    }, '', p.lastDraw === today);
  }
  function render(index = selected) {
    selected = index;
    panel.textContent = '';
    panel.dataset.page = page;
    document.getElementById('atlas-progress').textContent = p.cleared + ' / ' + OUTPOSTS.length + ' 已点亮';
    if (page === 'map') mapPage(OUTPOSTS[selected]);
    else {
      if (page === 'pack') packPage(); else storePage();
      button(panel, '返回沙盘', () => changePage('map'), 'return-map');
    }
    if (message) element(panel, 'p', message, 'kit-message');
  }
  return {
    show(rewardGroup) {
      busy = false;
      page = rewardGroup ? 'pack' : 'map';
      if (rewardGroup) group = rewardGroup;
      message = '';
      panel.hidden = false;
      panel.scrollTop = 0;
    },
    render,
  };
}
