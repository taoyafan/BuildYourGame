import { itemKind } from './item-icons.js';
import { OUTPOSTS, CHALLENGE_STAGE_COUNT, CHALLENGE_MAX_TIER, getChallengeTier, formatChallengeRank } from './campaign.js';
import { hasFollowFeature } from './platform.js';
import { startRecruitReveal } from './recruit-effects.js';
import { unlockAchievement } from './achievements.js';
import { openFollowGuide } from './share-follow.js';
import { BUILD, getBuildInfo, availableSynergies, SYNERGIES } from './roguelike.js';
import { branchCaption, buildCombos } from './build-visuals.js';
import { TRAINING_GROUPS, TRAINING_PRICES, TRAINING_EFFECTS, TRAINING_MILESTONES, trainingLevel, trainingRegularSummary, trainingCostTo } from './item-training.js';
import {
  ITEM_NAMES, ITEM_RARITY, availableItems, slotCount, knownBlueprints, blueprintCapacity,
  ARMORY_PRICE,
  SUPPLY_PRICES, RECRUIT_POOL, RECRUIT_PITY, RECRUIT_SINGLE_COST, RECRUIT_TEN_COST,
  getRecruitPoolStatus, canClaimFollowGift, beijingDay, setRecruitFocus, recruitFocusInfo,
  buyTraining, resetTraining,
  saveExpedition, advanceGuide, claimArmory, buySupplyItem, doRecruit,
} from './expedition.js';

const kit = {
  spear: '拖动瞄准，松手投矛，满蓄可贯穿。',
  blast: '命中爆开火焰，灼伤周围狼群。',
  lance: '贯穿正面甲板，直伤披甲兽。',
  hook: '轻点雪地晶石，把晶石钩回手边。',
  magnet: '轻点晶石，吸回周围 5 米内最多 4 颗。',
  torch_thrower: '向领头狼投火把，灼伤周围狼群。',
  frost_hunter: '自动投出霜晶，减速领头影狼。',
  arbalest: '自动发射重弩，优先射击披甲兽。',
  collector: `部署后，每夜进营地额外获得 ${BUILD.collector.income} 晶石。`,
  drummer: '周期擂鼓，短时加快同伴攻击。',
  crow_scout: '自动拾晶并独立啄击。每拾 3 颗晶石，强化下一次普通啄击。',
  spike_barricade: '阻住中路普通狼；啃障狼咬三口拆毁。',
  frost_pool: '经过池面的敌人持续减速。',
  knockback: '满蓄命中震退狼群，使其失衡，可打断扑击、啃障与呼援。',
  triple_volley: '满蓄松手额外甩出 2 支伴随标枪。',
  snare_traps: '雪道中段埋设 3 枚捕兽夹，定身踩中影狼 2 秒。',
  flame_gate: '雪道立起烈焰门，标枪穿门即点燃爆开火海。',
};
// 同一套程序绘制的纹章用于配队、补给、营地商店与战斗 HUD；品类由外框形状与剪影区分，颜色留给稀有度。
function itemTag(id) {
  if (id === 'spike_barricade' || id === 'frost_pool' || id === 'flame_gate' || id === 'snare_traps') return '防线';
  if (id === 'knockback' || id === 'triple_volley') return '强化';
  return itemKind(id);
}
export function insignia(parent, id, category = itemKind(id)) {
  const marker = document.createElement('span');
  marker.dataset.icon = id;
  marker.dataset.category = category;
  parent.appendChild(marker);
}
export { rewardIcon } from './expedition.js';
const REWARD_INFO = [
  ['新同伴 · 永久解锁', ['火把掷手'], '自动向领头狼投火把，灼伤周围狼群', '已自动加入首发'],
  ['新蓝图 · 永久解锁', ['拒马蓝图'], '营地可架设拒马，拦住中路冲锋', '前往配队，装入后援马车'],
  ['新同伴 · 永久解锁', ['霜晶猎手'], '自动投出霜晶，减速领头影狼', '已加入后援，可换到首发'],
  ['新蓝图 · 开放首发蓝图位', ['震退蓝图'], '满蓄命中震退狼群，打断扑击与呼援', '已装入首发，第一夜生效'],
  ['新武器 · 永久解锁', ['范围标枪'], '命中爆开火焰，灼伤周围狼群', '可在配队页切换首发'],
  ['新副具 · 永久解锁', ['磁吸器'], '轻点晶石，吸回周围 5 米内最多 4 颗', '可在配队页切换首发'],
  ['永久军备 · 二选一', ['贯甲矛 / 重弩手'], '选择一件立刻收入配队，另一件将上架军需', '直接点选领取'],
  ['新同伴 · 永久解锁', ['晶石采集员'], `部署后每夜进营地额外带回 ${BUILD.collector.income} 晶石`, '可在配队页加入首发或后援'],
  ['新蓝图 · 永久解锁', ['霜池蓝图'], '经过池面的敌人持续减速', '可在配队页放入后援'],
  ['新蓝图 · 永久解锁', ['捕兽夹蓝图'], '夹住经过的影狼，松开后自动复位', '在配队页装入后援蓝图位'],
];
const REWARD_GROUPS = ['allies','blueprints','allies','blueprints','weapons','tools','all','allies','blueprints','blueprints'];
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

export function routePanel(p, select, launch, sharing, launchBonusTenPull) {
  const panel = document.querySelector('#route-panel');
  const groups = { all:'全部', weapons:'主武器', tools:'副具', allies:'同伴', blueprints:'蓝图' };
  let selected = 0, page = 'map', group = 'all', supplyTab = 'armory', supplyStep = 0, busy = false, message = '';
  let highlighted=[], locatedItem='', trainingGroup='allies', featuredArmory='', trainingRefundHint=0;
  let delayGuide = false, guideFrame = 0;
  const lessons = {
    leader: ['starter-section','点「配队」查看刚加入的首发同伴。','火把掷手已加入首发。首发的主武器、副具和同伴一开战就能上场。'],
    blueprints: ['reserve-bp','点「配队」查看刚获得的拒马蓝图。','马车已装上拒马蓝图。守过第一夜，去营地花晶石建造。'],
    frontPlan: ['front-plan','首发蓝图位开放了，去配队看看震退。','首发蓝图开场免费生效。点此格可更换，后援马车里的蓝图仍需在营地部署。'],
    magnet: ['slot-tool','获得稀有副具「磁吸器」，点配队换上它。','磁吸器已装备。轻点一颗晶石，同时吸回附近最多 4 颗。'],
    reserve: ['reserve-ally','点「配队」查看后援同伴霜晶猎手。','霜晶猎手已加入后援。可在营地花晶石招入，也可以在出征前换到首发。'],
  };
  const packGuide = () => Boolean(lessons[p.guide]) || p.guide === 'weapon';
  let slotPopup = null;
  let recruitResult = null;
  let recruitment = null;
  // armedSlot: { kind: 'weapon'|'tool'|'ally'|'blueprint', index: number } | null
  let armedSlot = null, pickedAlly = '', guideNodes = [];

  function clearSpotlight() {
    if (guideFrame) cancelAnimationFrame(guideFrame);
    guideFrame = 0;
    for (const n of guideNodes) n.remove();
    for (const node of panel.querySelectorAll('[data-focus-guide]')) {
      node.removeAttribute('data-focus-guide');
      node.removeAttribute('data-focus-detail');
    }
    guideNodes = [];
  }
  function finishCurrentGuide() {
    if(p.guide==='magnet') p.magnetHintDone=true;
    if(p.guide==='supply') p.supplyLessonDone=true;
    const returnToFork=p.guide==='weapon' && p.cleared===5;
    advanceGuide(p);
    supplyStep = 0;
    clearSpotlight();
    if (returnToFork) {
      highlighted=[];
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
    const tip = element(panel, 'section', '');
    tip.dataset.canvasGuide = 'true';
    element(tip, 'p', text);
    if(actionBtn?.optional) tip.dataset.optional='1';
    if (actionBtn) button(tip, actionBtn.label || '知道了', actionBtn.onClick || finishCurrentGuide);
    target.dataset.focusGuide = 'true';
    guideNodes.push(tip);
  }
  function syncSpotlight() {
    clearSpotlight();
    if (panel.hidden || (!p.guide && (p.cleared<6||p.upgradeGuideDone)) || (delayGuide && page === 'map')) return;
    const g = p.guide;
    guideFrame = requestAnimationFrame(() => {
      guideFrame = 0;
      if (panel.hidden || (delayGuide && page === 'map')) return;
      if (!p.guide) {
        if (p.cleared >= 6 && !p.upgradeGuideDone) {
          if (page === 'map') {
            showSpotlight(panel.querySelector('[data-guide="open-pack"]'), '装备永久升级已开放。点「配队」查看。');
            return;
          }
          if (page === 'pack') {
            if (group !== 'all' && group !== 'weapons') {
              group = 'weapons';
              render();
              return;
            }
            const targetCard = panel.querySelector('[data-item="' + (p.weapon || 'spear') + '"]');
            if (targetCard?.openBuildDetail) {
              showSpotlight(targetCard, '点高亮的「详情」，看看如何永久升级。');
              targetCard.dataset.focusDetail='true';
            }
          }
        }
        return;
      }
      if (p.guide !== g) return;
      if (lessons[g]) {
        const [target, prompt, detail] = lessons[g];
        if (page === 'map') {
          showSpotlight(panel.querySelector('[data-guide="open-pack"]'), prompt,
            g==='magnet' && p.magnetHintDone ? {label:'稍后再换',optional:true} : undefined);
        } else if (page === 'pack') {
          if(g==='blueprints' && !p.blueprints.includes('spike_barricade')) {
            if(group!=='blueprints'){group='blueprints'; render(); return;}
            showSpotlight(panel.querySelector('[data-item="spike_barricade"]'),'点拒马蓝图，把它装上后援马车。马车会把它带到营地。');
            return;
          }
          if(g==='magnet' && p.tool!=='magnet'){
            if(armedSlot?.kind==='tool') showSpotlight(panel.querySelector('[data-item="magnet"]'),'选择磁吸器，一次收回多颗晶石。');
            else showSpotlight(panel.querySelector('[data-guide="slot-tool"]'),'点首发副具格，换下拾取钩爪。');
            return;
          }
          showSpotlight(panel.querySelector('[data-guide="' + target + '"]'), detail, { label: '知道了' });
        }
      } else if (g === 'supply') {
        if (page === 'supply') {
          if (supplyStep === 0) {
            if (supplyTab !== 'armory') { supplyTab = 'armory'; render(); return; }
            showSpotlight(panel.querySelector('[data-guide="supply-wrap"]'), '「军需」里可用招募券直接兑换防线蓝图「捕兽夹」与「烈焰门」，后续还可补全旧矿道军备。', {
              label: '下一步 · 看招募',
              onClick: () => { supplyStep = 1; supplyTab = 'recruit'; render(); },
            });
          } else {
            if (supplyTab !== 'recruit') { supplyTab = 'recruit'; render(); return; }
            showSpotlight(panel.querySelector('[data-guide="recruit-pulls"]'), '「补给」每天免费招募 1 次，也可用招募券抽卡；点击奖池中的传说可设为心愿。', { label: '知道了' });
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
            requestAnimationFrame(() => {
              if (panel.hidden || p.guide !== 'weapon') return;
              showSpotlight(panel.querySelector('[data-item="blast"]'), '点「范围标枪」设为首发，命中可爆开火焰灼伤周围狼群。');
            });
          }
        }
      }
    });
  }
  window.addEventListener('resize', () => { if (guideNodes.length) syncSpotlight(); });

  function changePage(next) {
    if(next==='pack') {
      group=p.guide==='blueprints'?'blueprints':p.guide==='weapon'?'weapons':p.guide==='magnet'?'tools':'all';
    } else highlighted=[];
    locatedItem=''; featuredArmory=''; trainingRefundHint=0;
    page = next;
    message = '';
    slotPopup = null;
    recruitResult = null;
    armedSlot = null;
    pickedAlly = '';
    if(next==='supply' && !p.supplyLessonDone && !p.guide) p.guide='supply';
    if (next === 'supply' && p.guide === 'supply') {
      supplyStep = 0;
      supplyTab = 'armory';
    }
    render();
  }
  function syncGlobalGold() {
    const el = document.getElementById('atlas-gold');
    if (!el) return;
    el.textContent = '';
    element(el, 'span', String(p.gold));
    el.dataset.tickets=String(p.tickets);
  }
  function heading(parent, label, title, balance) {
    const bar = element(parent, 'div', '', 'kit-heading');
    const titles = element(bar, 'div', '');
    element(titles, 'small', label);
    element(titles, 'h2', title);
    if (balance) {
      const bal = element(bar, 'b', '', 'balance');
      element(bal, 'span', typeof balance==='string'?balance:p.gold + ' 金币');
    }
  }
  const roleLabels={
    spear:'满蓄贯穿', blast:'范围爆炸', lance:'贯穿护甲',
    torch_thrower:'群攻', frost_hunter:'冰霜控场', arbalest:'专攻重甲',
    drummer:'同伴支援', collector:'晶石运营', crow_scout:'拾晶 · 补刀',
    spike_barricade:'拦截 · 聚怪', frost_pool:'区域减速', flame_gate:'附魔 · 范围火力', snare_traps:'单点拦截',
  };
  let trainingShowAll = false, trainingFlash = '', detailTab = 'training';
  function openBuildDetails(id, keepFlash = false) {
    if (!keepFlash) { trainingShowAll = false; trainingFlash = ''; detailTab='training'; }
    const info=getBuildInfo(id);
    if (!info) return;
    const unit=info.evolution.unit;
    const weaponId=unit==='spear'?id:(p.weapon||'spear');
    const deployed=new Set([...p.party,p.frontPlan,...p.blueprints]);
    const combos=p.cleared>=7 ? buildCombos(unit,SYNERGIES,deployed,weaponId) : [];
    let modal=document.getElementById('build-detail-modal');
    if (!modal) {
      modal=element(document.body,'div','','social-modal hidden');
      modal.id='build-detail-modal';
    }
    modal.textContent='';
    const heading=element(modal,'div','','social-head');
    const level=trainingLevel(p,id);
    element(heading,'strong',ITEM_NAMES[id]);
    const close=()=>{ trainingFlash=''; modal.classList.add('hidden'); };
    button(heading,'关闭',close,'close-btn');
    const canTrain=p.cleared>=6 && TRAINING_EFFECTS[id];
    const price=canTrain ? TRAINING_PRICES[level] : 0;
    const effects=TRAINING_EFFECTS[id];
    const next=TRAINING_MILESTONES.find(lv=>lv>level);
    const upgrade=canTrain ? {
      level,
      max:TRAINING_PRICES.length,
      gold:p.gold,
      price,
      disabled:!price || p.gold<price,
      showAll:trainingShowAll,
      flash:trainingFlash,
      toggleAll:()=>{ trainingShowAll=!trainingShowAll; openBuildDetails(id,true); },
      current:level ? trainingRegularSummary(id,level).replace(/^当前常规加成：/,'') : '',
      nextMilestone:next ? {lv:next,detail:next===5?effects[1]:next===10?effects[2]:effects[3]} : null,
      milestones:[
        { lv:5, active:level>=5, title:'Lv.5 · '+effects[0], detail:effects[1] },
        { lv:10, active:level>=10, title:'Lv.10 · 机制强化', detail:effects[2] },
        { lv:20, active:level>=20, title:'Lv.20 · 金光终阶', detail:effects[3] },
      ],
      run:()=>{
        if (buyTraining(p,id)) {
          trainingFlash = `✦ 已升至 Lv.${level + 1}！`;
          window.dispatchEvent(new CustomEvent('ember:upgrade-sfx'));
          syncGlobalGold();
          render();
          openBuildDetails(id, true);
        }
      },
      refundAmount: level > 0 ? trainingCostTo(level) : 0,
      reset: level > 0 ? () => {
        const refunded = resetTraining(p, id);
        if (refunded > 0) {
          trainingFlash = `✦ 已重置，全额返还 +${refunded} 金币`;
          window.dispatchEvent(new CustomEvent('ember:upgrade-sfx'));
          syncGlobalGold();
          render();
          openBuildDetails(id, true);
        }
      } : null,
    } : null;
    modal.buildDiagram={
      unit, icon:id, role:roleLabels[id],
      condition:unit==='spear'?'营地累计买 2 次标枪基础强化解锁进阶':info.basic.length?'营地专属强化升至 2 级解锁进阶':'营地部署后即可刷出进阶',
      upgrades:info.basic.map(card=>({title:card.name,detail:card.desc(0),icon:card.icon})),
      training:upgrade,
      detailTab:upgrade?detailTab:'camp',
      switchTab:(tab)=>{detailTab=tab;openBuildDetails(id,true);},
      trainingGuide:upgrade && !p.guide && !p.upgradeGuideDone ? {
        done:()=>{
          p.upgradeGuideDone=true;
          saveExpedition(p);
          render();
          openBuildDetails(id,true);
        },
      } : null,
      choices:info.evolution.choices.map(branch=>({
        ...branch,caption:branchCaption(unit,branch.id),
      })),
      combos,
    };
    modal.classList.remove('hidden');
  }
  function lineupLinkDetails(links) {
    let modal=document.getElementById('build-detail-modal');
    if (!modal) { modal=element(document.body,'div','','social-modal hidden'); modal.id='build-detail-modal'; }
    modal.buildDiagram=null;
    modal.textContent='';
    const heading=element(modal,'div','','social-head');
    element(heading,'strong','阵容联动');
    button(heading,'关闭',()=>modal.classList.add('hidden'),'close-btn');
    element(modal,'p','下列联动在对应单位都部署后可随机刷出，买下才在本局生效。');
    for(const link of links){
      const row=element(modal,'div','','gear-card');
      insignia(row,link.unit);
      const copy=element(row,'div','','gear-copy');
      element(copy,'strong',link.name);
      element(copy,'small',link.condition);
      element(copy,'small',link.desc);
    }
    modal.classList.remove('hidden');
  }
  function itemCard(parent, id, note, action, disabled = false) {
    const card = action ? button(parent, '', action, 'gear-card', disabled) : element(parent, 'div', '', 'gear-card');
    const desc = kit[id];
    card.dataset.item = id;
    if(page==='pack' && highlighted.includes(id)) card.dataset.unlocked='true';
    if(page==='pack' && locatedItem===id) card.dataset.located='true';
    const category = itemKind(id);
    const sigil = element(card, 'span', '', 'gear-sigil');
    insignia(sigil,id,category);
    sigil.dataset.kind = category;
    sigil.dataset.rarity = ITEM_RARITY[id] || 'common';
    element(sigil, 'small', itemTag(id));
    const body = element(card, 'span', '', 'gear-copy');
    const trained=page==='pack'?trainingLevel(p,id):0;
    element(body, 'strong', ITEM_NAMES[id]+(trained?' · Lv.'+trained:''));
    element(body, 'small', desc);
    if (category === '武器') element(body, 'small', (id === 'blast' ? '爆炸1伤 · 最多4目标' : '普通1伤 · 满蓄2伤') + ' · 间隔0.6秒 · 满蓄0.9秒', 'gear-values');
    if (page==='pack' && p.cleared>=1) {
      const info=getBuildInfo(id);
      if (info) {
        card.openBuildDetail=()=>openBuildDetails(id);
      }
    }
    if (note) element(card, 'b', note, 'gear-state');
    return card;
  }
  function begin(daily) {
    if (busy || (!daily && selected > p.cleared)) return;
    if (daily && (selected!==OUTPOSTS.length || p.cleared < 5 || (p.cleared >= 7 && !p.armory.length))) return;
    busy = true;
    document.body.classList.remove('subpage-open');
    clearSpotlight();
    panel.hidden = true;
    launch(selected, daily);
  }
  function supplyHints() {
    return {
      daily: p.cleared >= 4 && p.lastDraw !== beijingDay(),
      armory: p.cleared >= 7 && p.armory.length === 1 && !p.armorySeen,
    };
  }
  function mapSupply(tabs) {
    const hints=supplyHints();
    const sup=button(tabs,'补给',()=>{
      supplyTab=(p.guide==='supply'||(!hints.daily&&hints.armory))?'armory':'recruit';
      changePage('supply');
    });
    sup.dataset.guide='open-supply';
    if(hints.daily) sup.dataset.dot='true';
    if(p.guide==='supply') sup.classList.add('guide-glow');
  }
  function mapPage(post) {
    if (selected === OUTPOSTS.length) {
      const unlockedTier = Math.min(CHALLENGE_MAX_TIER, (p.challengeClearedTier || 0) + 1);
      const curTier = Math.max(1, Math.min(unlockedTier, p.selectedChallengeTier || unlockedTier));
      p.selectedChallengeTier = curTier;
      const mod = getChallengeTier(curTier);
      const clearedThis = curTier <= (p.challengeClearedTier || 0);
      const site=['雪林营地','岩峡关口','星辉双塔'][curTier-1];
      heading(panel, `星辉岛挑战 · ${curTier}/${CHALLENGE_MAX_TIER} 阶 · 共 ${CHALLENGE_STAGE_COUNT} 关`, site, false);
      element(panel, 'p', mod.name+' · '+mod.desc, 'post-intel');
      const bonus = p.lastEndlessBonusDay !== beijingDay() ? ' · 首战额外+15金' : '';
      const tierReward = clearedThis
        ? `本阶已通关 · 历史最佳 ${formatChallengeRank(p.bestEndlessNight)}`
        : `首通 · ${mod.firstGold}金币 · ${mod.firstTickets}招募券${curTier < CHALLENGE_MAX_TIER ? ` · 开${curTier + 1}阶` : ''}`;
      element(panel, 'p', tierReward + bonus, 'route-reward');
      const nav = element(panel, 'div', '', 'route-nav');
      button(nav,'‹',()=>select(OUTPOSTS.length,curTier-1),'step',curTier===1).setAttribute('aria-label','上一挑战');
      button(nav, clearedThis ? '再次挑战' : `出征 ${curTier} 阶`, () => begin(true), 'march', p.cleared >= 7 && !p.armory.length);
      button(nav,'›',()=>select(OUTPOSTS.length,curTier+1),'step',curTier===unlockedTier).setAttribute('aria-label','下一挑战');
      const tabs = element(panel, 'div', '', 'kit-tabs');
      const pack=button(tabs, '配队', () => changePage('pack'));
      pack.dataset.guide='open-pack';
      mapSupply(tabs);
      button(tabs, '返回主线', () => select(Math.min(p.cleared,OUTPOSTS.length-1)));
      return;
    }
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
      button(nav, '出　征', () => begin(false), 'march');
      button(nav, '›', () => select(selected + 1), 'step', selected >= Math.min(p.cleared, OUTPOSTS.length - 1)).setAttribute('aria-label', '下一据点');
    }
    const tabs = element(panel, 'div', '', 'kit-tabs');
    const pack = button(tabs, '配队', () => changePage('pack'));
    pack.dataset.guide = 'open-pack';
    if (packGuide()) pack.classList.add('guide-glow');

    if(p.cleared>=4) mapSupply(tabs);
    if(p.cleared>=5) button(tabs,'挑战',()=>select(OUTPOSTS.length),'',p.cleared>=7 && !p.armory.length);
  }
  function packPage() {
    const fixed = element(panel, 'div', '', 'pack-fixed');
    heading(fixed, '远征阵容', '守夜人配队', true);
    const items = availableItems(p);
    const knownBp = knownBlueprints(p);
    const lists = { weapons: items.weapons, tools: items.tools, allies: items.allies, blueprints: knownBp };
    const cards=[];
    for(const [kind,ids] of Object.entries(lists)){
      if(group==='all'||group===kind) for(const id of ids) cards.push({kind,id});
    }
    const fresh=(p.newGear||[]).filter(id=>cards.some(card=>card.id===id));
    if(fresh.length && !panel.hidden){
      highlighted.push(...fresh);
      p.newGear=p.newGear.filter(id=>!fresh.includes(id));
      saveExpedition(p);
    }
    const allyCap = slotCount(p);
    const bpCap = blueprintCapacity(p);

    function assignAlly(id, slot) {
      const at = p.party.indexOf(id);
      if (slot >= p.party.length && at >= 0) { slotPopup = { text: '该同伴已在阵中，请选其他同伴' }; return; }
      if (at >= 0) p.party[at] = p.party[slot];
      p.party[Math.min(slot, p.party.length)] = id;
      slotPopup = null; saveExpedition(p);
    }
    function armSlot(kind, index, targetGroup, itemId='') {
      const same = armedSlot && armedSlot.kind === kind && armedSlot.index === index;
      armedSlot = same ? null : { kind, index };
      pickedAlly = '';
      if (armedSlot) group = targetGroup;
      locatedItem=armedSlot?itemId||'':'';
      slotPopup = null;
      render();
    }
    function slotBox(parent, opts) {
      const cls = ['slot-box'];
      if (opts.starter) cls.push('starter');
      if (opts.locked) cls.push('locked');
      else if (!opts.itemId) cls.push('empty');
      if (opts.chosen) cls.push('chosen');
      const b = button(parent, '', opts.locked ? null : opts.onClick, cls.join(' '), !!opts.locked);
      b.setAttribute('aria-label', opts.aria);
      if (opts.guideId) b.dataset.guide = opts.guideId;
      if (opts.locked) insignia(b, 'lock', '锁');
      else if (opts.itemId) {
        if(highlighted.includes(opts.itemId)) b.dataset.unlocked='true';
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
      onClick: () => armSlot('weapon', 0, 'weapons',p.weapon),
    });
    slotBox(startRow, {
      starter: true, guideId:'slot-tool', itemId: p.tool, aria: '副具：' + ITEM_NAMES[p.tool],
      chosen: armedSlot && armedSlot.kind === 'tool',
      onClick: () => armSlot('tool', 0, 'tools',p.tool),
    });
    if (items.allies.length > 0) {
      slotBox(startRow, {
        starter: true, itemId: p.party[0], emptyKind: 'allies',
        aria: '首发同伴：' + (ITEM_NAMES[p.party[0]] || '空'),
        chosen: armedSlot && armedSlot.kind === 'ally' && armedSlot.index === 0,
        onClick: () => {
          if (pickedAlly) { assignAlly(pickedAlly, 0); pickedAlly = ''; armedSlot = null; render(); }
          else armSlot('ally', 0, 'allies',p.party[0]);
        },
      });
    }

    if(p.cleared>=4) slotBox(startRow,{
      starter:true, guideId:'front-plan', itemId:p.frontPlan, emptyKind:'blueprints',
      aria:'首发蓝图：'+(ITEM_NAMES[p.frontPlan]||'空'),
      chosen:armedSlot?.kind==='frontPlan',
      onClick:()=>armSlot('frontPlan',0,'blueprints',p.frontPlan),
    });

    // Show every position for a category as soon as its first item is owned.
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
        for (let i = 1; i < allyCap; i++) {
          slotBox(allyRow, {
            itemId: p.party[i], emptyKind: 'allies',
            aria: '后援同伴 ' + i,
            chosen: armedSlot && armedSlot.kind === 'ally' && armedSlot.index === i,
            onClick: () => {
              if (pickedAlly) { assignAlly(pickedAlly, i); pickedAlly = ''; armedSlot = null; render(); }
              else armSlot('ally', i, 'allies',p.party[i]);
            },
          });
        }
      }
      if (hasReserveBp) {
        const bpRow = element(groupsWrap, 'div', '', 'slot-row');
        bpRow.dataset.guide = 'reserve-bp';
        for (let i = 0; i < bpCap; i++) {
          slotBox(bpRow, {
            itemId: p.blueprints[i], emptyKind: 'blueprints',
            aria: '后援蓝图 ' + (i + 1),
            chosen: armedSlot && armedSlot.kind === 'blueprint' && armedSlot.index === i,
            onClick: () => armSlot('blueprint', i, 'blueprints',p.blueprints[i]),
          });
        }
      }
    }

    if (slotPopup) {
      const pop = element(fixed, 'div', '', 'slot-toast');
      pop.dataset.guide = 'slot-toast';
      element(pop, 'span', slotPopup.text);

    }

    if(p.cleared>=7){
      const links=availableSynergies(new Set([...p.party,p.frontPlan,...p.blueprints]));
      if(links.length){
        const hint=button(fixed,'局内可触发联动 '+links.length+' 项',()=>lineupLinkDetails(links),'lineup-links');
        hint.dataset.detail=links.map(row=>row.name).join(' · ');
      }
    }

    const tabs = element(fixed, 'div', '', 'kit-tabs');
    for (const [key, label] of Object.entries(groups)) {
      const tb = button(tabs, label, () => { group = key; locatedItem=''; slotPopup = null; render(); }, group === key ? 'chosen' : '');
      tb.dataset.guide = 'tab-' + key;
    }

    // 背包物品列表：仅此处内部滚动
    const scroll = element(panel, 'div', '', 'pack-scroll');
    if(p.trainingRefundNotice){
      trainingRefundHint=p.trainingRefundNotice;
      p.trainingRefundNotice=0;
      saveExpedition(p);
    }
    if(trainingRefundHint) element(scroll,'p','已返还旧操练投入 +'+trainingRefundHint+' 金币，可在物品「详情」中自由升级。');
    // Keep the new cards together above the fold for this visit only.
    if(!cards.length && group!=='all'){
      element(scroll, 'p', group === 'allies' ? '点亮雪原哨站，招募首位同伴。' : '点亮林缘营地，领取拒马蓝图。');
    }
    const priority=id=>highlighted.includes(id)?highlighted.indexOf(id):highlighted.length;
    cards.sort((a,b)=>priority(a.id)-priority(b.id));
    for(const {kind,id} of cards){
      if (kind === 'blueprints') {
        const front=p.frontPlan===id, at=p.blueprints.indexOf(id);
        itemCard(scroll,id,front?'首发':at>=0?'后援':p.guide==='blueprints'?'装入后援':'',()=>{
          const slot=armedSlot?.kind;
          if(slot==='frontPlan'){
            if(at>=0) p.blueprints.splice(at,1,...(p.frontPlan?[p.frontPlan]:[]));
            p.frontPlan=front?'':id;
          } else if(slot==='blueprint'){
            const to=Math.min(armedSlot.index,p.blueprints.length);
            const old=p.blueprints[to];
            if(old===id) p.blueprints.splice(to,1);
            else {
              if(front) p.frontPlan=old||'';
              if(at>=0 && old) p.blueprints[at]=old;
              if(at<0 || old) p.blueprints[to]=id;
            }
          } else if(front) p.frontPlan='';
          else if(at>=0) p.blueprints.splice(at,1);
          else if(p.cleared>=4 && !p.frontPlan) p.frontPlan=id;
          else if(p.blueprints.length<bpCap) p.blueprints.push(id);
          else {slotPopup={text:'先点上方首发或后援蓝图格，再选替换项'};render();return;}
          armedSlot=null; locatedItem=''; slotPopup=null; saveExpedition(p); render();
        });
      } else if (kind === 'allies') {
        const frontId = p.party[0] || '';
        const reserves = p.party.slice(1).filter(Boolean);
        const isFront = frontId === id, at = reserves.indexOf(id);
        const writeParty = (nextFront, nextReserves) => {
          p.party = nextFront || nextReserves.length ? [nextFront, ...nextReserves] : [];
        };
        itemCard(scroll, id, isFront ? '首发' : at >= 0 ? '后援' : '', () => {
          if (armedSlot && armedSlot.kind === 'ally') {
            if (armedSlot.index === 0) {
              if (at >= 0) reserves.splice(at, 1, ...(frontId ? [frontId] : []));
              writeParty(isFront ? '' : id, reserves);
            } else {
              const to = Math.min(armedSlot.index - 1, reserves.length);
              const old = reserves[to];
              if (old === id) {
                reserves.splice(to, 1);
                writeParty(frontId, reserves);
              } else {
                const nextFront = isFront ? (old || '') : frontId;
                if (at >= 0 && old) reserves[at] = old;
                if (at < 0 || old) reserves[to] = id;
                writeParty(nextFront, reserves);
              }
            }
          } else if (isFront) {
            writeParty('', reserves);
          } else if (at >= 0) {
            reserves.splice(at, 1);
            writeParty(frontId, reserves);
          } else if (!frontId) {
            writeParty(id, reserves);
          } else if (reserves.length < Math.max(0, allyCap - 1)) {
            reserves.push(id);
            writeParty(frontId, reserves);
          } else {
            slotPopup = { text: '先点上方首发或后援同伴格，再选替换项' };
            render();
            return;
          }
          armedSlot = null; locatedItem = ''; slotPopup = null; pickedAlly = '';
          saveExpedition(p);
          render();
        });
      } else {
        const field = kind === 'weapons' ? 'weapon' : 'tool';
        itemCard(scroll, id, p[field] === id ? '首发' : '', () => {
          p[field] = id;
          armedSlot = null; locatedItem='';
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
  function supplyPage() {
    if (supplyTab === 'training') supplyTab = 'recruit';
    heading(panel, '远征物资', '前线补给站', p.tickets+' 招募券');
    panel.dataset.gold=p.gold;
    panel.dataset.tickets=p.tickets;
    const wrap = element(panel, 'div', '', 'supply-wrap');
    wrap.dataset.guide = 'supply-wrap';
    const tabs = element(wrap, 'div', '', 'kit-tabs');
    tabs.dataset.guide = 'supply-tabs';
    const hints = supplyHints();
    const missingArmory = p.cleared >= 7 && p.armory.length === 1 ? ['lance', 'arbalest'].find(id => !p.armory.includes(id)) : '';
    const armoryTab = button(tabs, '军需', () => {
      supplyTab = 'armory';
      if (p.guide === 'supply') supplyStep = 0;
      message = '';
      render();
    }, supplyTab === 'armory' ? 'chosen' : '');
    const recruitTab = button(tabs, '补给', () => {
      supplyTab = 'recruit';
      if (p.guide === 'supply') supplyStep = 1;
      message = '';
      render();
    }, supplyTab === 'recruit' ? 'chosen' : '');
    if (hints.daily) recruitTab.dataset.dot = 'true';

    if (supplyTab === 'recruit') {
      const recBox = element(wrap, 'div', '', 'supply-box');
      recBox.dataset.guide = 'supply-recruit';
      const drawn = !hints.daily;
      const poolStatus = getRecruitPoolStatus(p);

      // 传说奖池预览
      const poolWrap = element(recBox, 'div', '', 'gacha-pool-wrap');
      element(poolWrap, 'div', '每日招募 · 传说奖池', 'gacha-pool-head');
      if (!poolStatus.allOwned) element(poolWrap,'p',recruitFocusInfo(),'center-text');
      const poolRow = element(poolWrap, 'div', '', 'gacha-pool-row');
      for (const id of RECRUIT_POOL) {
        const owned = p.supplyOwned.includes(id);
        const card=owned?element(poolRow,'div','','pool-card owned'):
          button(poolRow,'',()=>{ if (!recruitment && setRecruitFocus(p,id)) render(); },
            'pool-card'+(p.recruitFocus===id?' chosen':''));
        const iconBox = element(card, 'span', '', 'pool-icon');
        iconBox.dataset.rarity = 'legendary';
        insignia(iconBox, id);
        const copy = element(card, 'div', '', 'pool-copy');
        element(copy, 'strong', ITEM_NAMES[id]);
        element(copy, 'small', id === 'crow_scout' ? '自动拾晶并啄伤小怪' : '满蓄多投 2 支标枪');
        if (owned) element(card, 'em', '已拥有', 'pool-owned');
        else if (p.recruitFocus===id) {
          card.dataset.wishlist='true';
          card.setAttribute('aria-pressed','true');
        } else card.setAttribute('aria-pressed','false');
      }

      const stage = element(recBox, 'div', '', 'gacha-stage');
      const seal = element(stage, 'div', '', 'recruit-seal');
      const tenGrid = element(recBox, 'div', '', 'gacha-ten-grid hidden');
      const caption = element(recBox, 'h3', '', 'pack-caption center-text');
      const subText = element(recBox, 'p', '', 'center-text');
      const shareSlot = element(recBox, 'div', '', 'gacha-share-slot');

      function paintRecruitState(res) {
        stage.dataset.unopened = res ? 'false' : 'true';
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
              subText.textContent = '';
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
            const share = sharing?.action('recruit', { profile: p, result: res, onReward: runRecruit });
            if (share) button(shareSlot, share.title, () => share.run(), 'gacha-share-btn');
          }
        } else {
          insignia(seal, 'coin', '金币');
          caption.textContent = '';
          subText.textContent = '';
        }
      }
      const runRecruit = (mode) => {
        if (recruitment) return false;
        const res = doRecruit(p, mode);
        if (!res) return false;
        if (mode === 'daily') {
          delete recruitTab.dataset.dot;
          delete pullRow.firstElementChild.dataset.dot;
        }
        unlockAchievement('first_recruit');
        syncGlobalGold();
        tenGrid.classList.add('hidden');
        shareSlot.textContent = '';
        caption.textContent = '';
        subText.textContent = '轻点跳过';
        recruitment = startRecruitReveal(stage, res, () => {
          recruitment = null;
          recruitResult = res;
          render();
        });
        return true;
      };

      // The legendary view immediately resolves a share action using runRecruit.
      paintRecruitState(recruitResult);

      const left = Math.max(1, RECRUIT_PITY - (p.recruitPity || 0));
      if (!poolStatus.allOwned) {
        element(recBox, 'p', `${p.recruitPity || 0} / ${RECRUIT_PITY}（再抽 ${left} 次必出）`, 'recruit-pity');
      } else {
        element(recBox, 'p', '★ 传说已集齐', 'recruit-pity');
      }

      recBox.querySelector('.recruit-pity').dataset.progress =
        String(poolStatus.allOwned ? 1 : Math.min(1, (p.recruitPity || 0) / RECRUIT_PITY));

      // 首抽免费；招募券可单抽或九券十连。
      const pullRow = element(recBox, 'div', '', 'gacha-pull-row');
      pullRow.dataset.guide = 'recruit-pulls';
      const paidPull=(count,cost,action,cls)=>{
        const btn=button(pullRow,poolStatus.allOwned?'已集齐':count,()=>runRecruit(action),cls,
          poolStatus.allOwned||p.tickets<cost);
        if(!poolStatus.allOwned){
          btn.dataset.recruitCost=String(cost);
          btn.setAttribute('aria-label',`消耗 ${cost} 张招募券，${count}`);
        }
      };
      if (!drawn) {
        const free = button(pullRow, '今日免费 1 抽', () => runRecruit('daily'), 'gacha-pull-btn free');
        free.dataset.dot = 'true';
      } else {
        paidPull('1抽',RECRUIT_SINGLE_COST,'ticket1','gacha-pull-btn');
      }
      paidPull('10连抽',RECRUIT_TEN_COST,'ticket10','gacha-pull-btn main-ten');

      // 福利 10 连抽大号入口（关注粉丝礼 / 每日首帖）
      const bonusRow = element(recBox, 'div', '', 'gacha-bonus-row');
      if (hasFollowFeature() && canClaimFollowGift(p)) {
        button(bonusRow, '🎁 关注领 10 连抽', () => {
          openFollowGuide({
            profile: p,
            onClaimGift: () => runRecruit('follow10'),
          });
        }, 'gacha-bonus-btn');
      }
      const shareReward = sharing?.rewardAction('progress', {
        profile: p,
        onReward: mode => mode === 'share10' ? launchBonusTenPull?.(mode) : runRecruit(mode),
      });
      if (shareReward) {
        const shareStatus = element(recBox, 'p', '', 'social-status');
        button(bonusRow, shareReward.title, () => shareReward.run({
          feedback: message => { shareStatus.textContent = message; },
        }), 'gacha-bonus-btn');
      }
      if (!bonusRow.children.length) bonusRow.remove();

      if (hasFollowFeature() && drawn && !canClaimFollowGift(p) && !p.followGiftClaimed) {
        button(recBox, '关注作者 · 获取新同伴与新蓝图更新', () => {
          openFollowGuide({ profile: p });
        }, 'follow-subtle-btn');
      }
    } else {
      const listBox = element(wrap, 'div', '', 'supply-box');
      listBox.dataset.guide = 'supply-list';
      element(listBox, 'p', '在军需用招募券兑换装备和同伴，或去「补给」定向抽传说。');
      if (missingArmory) {
        const card = itemCard(listBox, missingArmory, ARMORY_PRICE + ' 招募券', () => {
          if (claimArmory(p, missingArmory, ARMORY_PRICE)) {
            message = '已兑换 · ' + ITEM_NAMES[missingArmory];
            render();
          }
        }, p.tickets < ARMORY_PRICE);
        card.dataset.price = ARMORY_PRICE;
        card.dataset.currency = 'ticket';
        if(hints.armory){ featuredArmory=missingArmory; p.armorySeen=true; saveExpedition(p); }
        if (featuredArmory===missingArmory) { card.dataset.unlocked='true'; card.dataset.newArmory='true'; }
      }
      for (const id of ['drummer', 'flame_gate']) {
        const owned = p.supplyOwned.includes(id);
        const price = SUPPLY_PRICES[id];
        const card = itemCard(listBox, id, owned ? '已拥有' : price + ' 招募券' + (p.tickets < price ? ' · 尚缺 ' + (price - p.tickets) : ''), () => {
          if (owned || p.tickets < price) return;
          if (buySupplyItem(p, id)) {
            message = '已兑换 · ' + ITEM_NAMES[id];
            render();
          }
        }, owned || p.tickets < price);
        card.dataset.price = price;
        card.dataset.currency = 'ticket';
        card.dataset.owned = String(owned);
      }
    }
  }

  function render(index = selected) {
    recruitment?.cancel();
    recruitment = null;
    selected = index;
    panel.textContent = '';
    panel.dataset.page = page;
    panel.dataset.challenge=page==='map'&&selected===OUTPOSTS.length?'true':'false';
    panel.dataset.locate = page==='pack'?locatedItem:'';
    document.body.classList.toggle('subpage-open', !panel.hidden && page !== 'map');
    const totalStars = Array.isArray(p.stars) ? p.stars.reduce((s, n) => s + (n || 0), 0) : 0;
    document.getElementById('atlas-progress').textContent =
      p.cleared + ' / ' + OUTPOSTS.length + ' 已点亮  ·  ★ ' + totalStars + ' / ' + OUTPOSTS.length * 3;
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
    get onMap() { return page === 'map' && !panel.hidden; },
    refreshShareAvailability() {
      if (page === 'supply' && supplyTab === 'recruit' && !panel.hidden && !recruitment) render();
    },
    setDelayGuide(value) {
      delayGuide = value;
      if (!value && !busy && !panel.hidden && page === 'map') syncSpotlight();
    },
    show(initialPage = 'map', initialGroup = 'all', initialSupplyTab = '') {
      busy = false;
      highlighted=[]; locatedItem=''; featuredArmory=''; trainingRefundHint=0;
      page = initialPage;
      if(page==='map' && !p.guide && p.cleared>=6 && p.tool==='hook' && !p.magnetHintDone){
        p.guide='magnet';
        p.magnetHintDone=true;
        saveExpedition(p);
      }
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
    },
    hide() {
      panel.hidden = true;
      document.getElementById('build-detail-modal')?.classList.add('hidden');
      clearSpotlight();
    },
    render,
  };
}
