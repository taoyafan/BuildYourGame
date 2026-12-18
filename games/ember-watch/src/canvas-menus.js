import { ITEM_NAMES } from './expedition.js';
import { hasFollowFeature, hasRankFeature } from './platform.js';

// Translate the existing menu controllers' text, actions and icon IDs into Canvas panels.
// The same controllers handle unlocks, recruitment, store purchases and guide progression.
const definitions = [
  ['bonus-ten-modal','招募结果'], ['follow-modal','关注作者'], ['share-modal','分享战绩'],
  ['settings-modal','设置'], ['rank-modal','排行榜与成就'], ['build-detail-modal','构筑详情'], ['route-panel','远征'],
];
const hidden = el => el.hidden || el.classList.contains('hidden') || el.style.display === 'none';
const text = el => el?.textContent?.trim() || '';
function buildPage(el, fallback, symbols) {
  const map = el.dataset.page === 'map';
  const rows = [], actions = [];
  const heading = el.querySelector('.kit-heading h2, .social-head strong, .settings-title');
  const guide = el.querySelector('[data-canvas-guide]');
  const field = { key: el.id + (el.dataset.page || ''), page: el.dataset.page, dock: map, challenge:el.dataset.challenge==='true', title: text(heading) || fallback, rows, actions, locate:el.dataset.locate };
  if (el.id === 'follow-modal') {
    const claim=el.querySelector('#follow-claim-btn'), close=el.querySelector('#follow-close-btn');
    field.follow={
      mode:el.dataset.anchorMode,
      title:text(el.querySelector('#follow-arrow-title')),
      detail:text(el.querySelector('#follow-arrow-desc')),
      gift:text(el.querySelector('#follow-gift-title')).replace(/^🎁\s*/u,''),
      description:text(el.querySelector('#follow-gift-desc')),
    };
    if (!hidden(claim)) actions.push({title:text(claim),disabled:claim.disabled,primary:true,run:()=>claim.click()});
    actions.push({title:text(close),run:()=>close.click()});
    return field;
  }
  if (el.id === 'build-detail-modal' && el.buildDiagram) {
    const data=el.buildDiagram;
    if(data.trainingGuide) field.guide={
      text:'在这里用金币永久升级。现在不用花金币，点「知道了」继续。',
      action:{title:'知道了',run:data.trainingGuide.done},
    };
    if(data.training){
      field.key+='/'+data.detailTab;
      if(data.detailTab==='training')field.balance=data.training.gold+' 金币';
      rows.push({cells:[
        {title:'永久升级',selected:data.detailTab==='training',run:()=>data.switchTab('training')},
        {title:'营地强化',selected:data.detailTab==='camp',disabled:Boolean(data.trainingGuide),run:()=>data.switchTab('camp')},
      ]});
    }
    if(data.training && data.detailTab==='training') {
      const tr=data.training;
      rows.push(
        {buildTraining:true,level:tr.level,max:tr.max,current:tr.current,nextMilestone:tr.nextMilestone,flash:tr.flash,showAll:tr.showAll,run:tr.toggleAll},
        {trainingActions:true,buttons:[
          {title:tr.price?'升级':'已满级',price:tr.price,primary:true,focus:Boolean(data.trainingGuide),disabled:tr.disabled,run:tr.run},
          ...(tr.reset?[{title:'重置',refund:tr.refundAmount,run:tr.reset}]:[])
        ]}
      );
      if(tr.showAll) {
        field.revealBottom=false;
        for (const m of tr.milestones) rows.push({buildBasic:true,icon:data.icon,title:m.title+(m.active?' · 已激活':''),detail:m.detail,done:m.active});
      }
    }
    if(data.detailTab==='camp'){
      rows.push({buildGuide:true,icon:data.icon,role:data.role,condition:data.condition});
      if(data.upgrades.length) rows.push({section:true,title:'营地基础强化'},...data.upgrades.map(row=>({buildBasic:true,...row})));
      rows.push({buildChoices:true,unit:data.unit,icon:data.icon,choices:data.choices});
      if(data.combos.length) rows.push({section:true,title:'营地联动 · 买下后生效'},...data.combos.map(row=>({buildLink:true,...row})));
    }
    const close=el.querySelector('.close-btn');
    actions.push({title:'关闭',run:()=>close.click()});
    return field;
  }
  if (el.id === 'rank-modal') {
    const showRank=hasRankFeature() || symbols.tapTapRanks;
    const achievement=!showRank || hidden(el.querySelector('#rank-view'));
    const makeAction=(node,title=text(node))=>({
      title, selected:node.classList.contains('active'), run:()=>node.click(),
    });
    const readTabs=id=>[...el.querySelectorAll(id+' button')].filter(node=>!hidden(node)).map(node=>makeAction(node));
    const tabs=showRank?readTabs('.modal-tabs'):symbols.openChallengeWeekRank
      ? [makeAction(el.querySelector('#tab-ach')), { title:'挑战周榜', run:symbols.openChallengeWeekRank }]
      : [];
    const boards=achievement?[]:readTabs('#board-row');
    const periods=achievement?[]:readTabs('#period-row');
    const summary=[...el.querySelectorAll(achievement?'#ach-summary span':'#my-rank-bar span')]
      .map(node=>text(node).replace(/^(我的排名|最好成绩)：/,''));
    const shareBtn=el.querySelector(achievement?'#ach-share-btn':'#rank-share-btn');
    const share=shareBtn && !hidden(shareBtn) ? makeAction(shareBtn) : null;
    const close=makeAction(el.querySelector('#rank-close'),'关闭');
    field.rank={achievement,tabs,boards,periods,summary,share,close};
    field.title=achievement?'成就':'排行榜';
    field.key+='/'+field.title+'/'+boards.findIndex(a=>a.selected)+'/'+periods.findIndex(a=>a.selected);
    actions.push(...tabs,...boards,...periods,...(share?[share]:[]),close);
    for(const node of el.querySelector(achievement?'#ach-list':'#rank-list').children){
      if(node.matches('.empty-msg')) rows.push({empty:true,title:text(node)});
      else rows.push({
        title:text(node.querySelector(achievement?'.ach-title':'.rank-name')),
        detail:text(node.querySelector(achievement?'.ach-desc':'.rank-val')),
        status:text(node.querySelector(achievement?'.ach-badge':'.rank-num')),
        done:node.classList.contains('done'),
      });
    }
    return field;
  }
  const balance = el.querySelector('.balance');
  if (balance) field.balance = text(balance);
  function visit(n) {
    if (hidden(n) || n === guide || n.matches('svg,.kit-heading,.settings-title,.social-head strong,.slot-label')) return;
    if (n.id === 'bonus-ten-close' && !el.querySelector('#bonus-ten-ok').hidden) return;
    if (n.matches('.share-actions')) {
      // Channel buttons are already filtered by the platform share adapter.
      const start=rows.length;
      for (const child of n.children) visit(child);
      const cells=rows.splice(start);
      if (cells.length) rows.push({channels:true,cells});
      return;
    }
    if (!hasFollowFeature() && n.matches('.follow-subtle-btn')) return;
    if (n.matches('.kit-tabs,.slot-row,.gacha-pull-row,.gacha-ten-grid,.gacha-pool-row,.gacha-bonus-row')) {
      const start = rows.length;
      for (const child of n.children) visit(child);
      const group = rows.splice(start);
      const grid = n.matches('.gacha-ten-grid');
      while (group.length) {
        const cells = group.splice(0, grid ? 5 : group.length);
        const slots = n.matches('.slot-row');
        const reserve = slots && !!n.closest('[data-guide="reserve-section"]');
        const groupName = slots ? (reserve ? '后援' : '首发') : '';
        const subgroup = reserve ? (n.dataset.guide === 'reserve-bp' ? '蓝图' : '同伴') : '';
        rows.push({ cells, grid, slots, groupName, subgroup, tabs:n.matches('.kit-tabs'),
          supplyTabs:n.dataset.guide === 'supply-tabs',
          pool:n.matches('.gacha-pool-row'), pulls:n.matches('.gacha-pull-row'), gifts:n.matches('.gacha-bonus-row'),
          focus:cells.some(c => c.focus) });
      }
      return;
    }
    const button = n.matches('button,.setting-row,.settings-version,.gacha-stage,.follow-close-btn');
    const item = n.matches('.gear-card,.pool-card,.ten-cell');
    if (button || item) {
      const icon = n.querySelector('[data-icon]');
      const head = n.querySelector('.gear-copy strong,.pool-copy strong,.setting-text strong,.sa-title');
      const detail = [...n.querySelectorAll('.gear-copy small:not(.gear-values),.pool-copy small,.setting-text small,.sa-sub')].map(text).join(' · ');
      let title = text(head) || n.getAttribute('aria-label') || text(n);
      if (n.id === 'settings-close' || n.classList.contains('close-btn')) title = '关闭';
      if (n.matches('.gacha-stage')) {
        if (n.matches('.compact') || (!n.recruitFx && !icon)) return;
        rows.push({ title:n.onclick ? '轻点跳过' : '招募', stage:true, unopened:!n.onclick && n.dataset.unopened==='true', icon:icon?.dataset.icon,
          category:icon?.dataset.category, fx:n.recruitFx,
          run:n.onclick ? () => n.click() : null });
        return;
      }
      if (!title) return;
      let symbol = icon?.dataset.icon;
      if (n.matches('.gacha-share-btn')) symbol = 'share';
      title = title.replace(/^[📤🎁📝]\s*/u, '');
      const row = { title, detail, toggle:n.matches('.setting-row') ? detail === '已开启' : undefined, icon:symbol, category:icon?.dataset.category,
        status:text(n.querySelector('.gear-state,.pool-owned')), selected:n.matches('.chosen,.active,.guide-glow,.main-ten'),
        focus:!!n.closest('[data-focus-guide]'), dot:n.dataset.dot==='true',
        disabled:Boolean(n.disabled), run:button || n.onclick ? () => n.click() : null };
      if(n.dataset.recruitCost){row.recruitCost=n.dataset.recruitCost;row.title=text(n);}
      if(n.matches('.share-act')) row.channel=n.id.slice('share-act-'.length);
      if (row.channel === 'reward') row.icon = 'gift';
      if(n.dataset.unlocked==='true') row.unlocked=true;
      if(n.dataset.located==='true') row.located=true;
      if(n.matches('.lineup-links')) { row.campLinks=true; row.lineupLinks=true; row.detail=n.dataset.detail || ''; }
      if(n.dataset.newArmory==='true') row.newArmory=true;
      if (n.id==='settings-dev-entry') row.icon='settings';
      if (n.id==='settings-sound-row') row.icon='sound';
      if (n.id==='settings-music-row') row.icon='music';
      if (n.id==='settings-haptic-row') row.icon='haptic';
      if (n.matches('.settings-version,.share-save-link,.follow-subtle-btn')) {
        row.caption=true;
        row.link=!n.matches('.settings-version');
        if (!row.link && globalThis.__EMBER_DEV__===false) row.run=null;
      }
      if (n.matches('.pool-card')) { row.owned=!!n.querySelector('.pool-owned'); row.wishlist=n.dataset.wishlist==='true'; }
      if (n.matches('.gacha-share-btn')) row.recruitShare = true;
      if (n.matches('.slot-box')) {
        row.description = title;
        row.title = ITEM_NAMES[symbol] || (symbol === 'lock' ? '未解锁' : '空位');
      }
      if (n.matches('.gear-card')) {
        row.gear = true;
        row.gearId=n.dataset.item;
        if (n.dataset.price != null) {
          row.price=Number(n.dataset.price);
          row.sold=n.dataset.owned==='true';
          row.currency=n.dataset.currency || 'gold';
          row.missing=row.price-Number(row.currency==='ticket'?el.dataset.tickets:el.dataset.gold);
        }
        row.tag = text(n.querySelector('.gear-sigil small'));
        row.values = text(n.querySelector('.gear-values'));
        if (typeof n.openBuildDetail==='function') row.info={title:n.dataset.milestoneReady==='true'?'升级':'详情',highlight:n.dataset.milestoneReady==='true',focus:n.dataset.focusDetail==='true',run:n.openBuildDetail};
      }
      if (symbol === 'lock') row.category = '锁';
      if (n.classList.contains('return-map') || n.matches('.close-btn,.follow-close-btn,#bonus-ten-ok') || map && n.closest('.route-nav')) {
        row.primary = n.id === 'bonus-ten-ok' || n.classList.contains('march') || n.classList.contains('return-map');
        actions.push(row);
      } else rows.push(row);
      return;
    }
    if (n.tagName === 'IMG' && n.src) {
      if (n.complete && n.naturalWidth) rows.push({ image:n, title:n.alt || '' });
      else if (!n.onload) n.onload = symbols.refresh;
      return;
    }
    if (n.tagName === 'CANVAS') return;
    if (!n.children.length) {
      const value = text(n);
      if (!value) return;
      if (map && n.matches('.post-intel,.route-reward')) return;
      rows.push({ title:value, section:n.matches('.gacha-pool-head,h3,.kit-message,.follow-gift-title'),
        note:n.matches('.share-bonus-bar,p,.follow-arrow-desc,.follow-gift-desc,.recruit-pity,.slot-toast span'),
        center:n.matches('.center-text,.share-bonus-bar,.social-status'), pity:n.matches('.recruit-pity'), progress:Number(n.dataset.progress || 0),
        focus:n.matches('.slot-toast span') });
      return;
    }
    for (const child of n.children) visit(child);
  }
  for (const n of el.children) visit(n);
  if (guide) {
    const action = guide.querySelector('button');
    field.guide = { optional:guide.dataset.optional==='1', text:text(guide.querySelector('p')),
      target:el.querySelector('[data-focus-guide]')?.dataset.guide,
      action:action ? {title:text(action),run:()=>action.click()} : null };
  }
  if (map) {
    field.gameName = text(document.querySelector('#atlas-header strong'));
    field.progress = text(document.getElementById('atlas-progress'));
    field.subtitle = text(el.querySelector('.kit-heading small'));
    const wallet=document.getElementById('atlas-gold');
    field.coins=text(wallet);
    field.tickets=wallet?.dataset.tickets || '0';
    field.toolbar = [
      { title:hasRankFeature() || symbols.tapTapRanks ? '排行榜与成就' : '成就', icon:'trophy', run:()=>document.getElementById('atlas-rank-btn').click() },
      { title:'设置', icon:'settings', run:()=>document.getElementById('atlas-settings-btn').click() },
    ];
    if (hasFollowFeature() && !document.getElementById('atlas-follow-hint').hidden) {
      field.toolbar.push({ title:'关注领 10 连抽', run:()=>document.getElementById('atlas-follow-hint').click() });
    }
    const tabs = rows.find(r => r.tabs);
    if (tabs) {
      field.navigation = tabs.cells;
      rows.splice(rows.indexOf(tabs), 1);
    }
    field.intel = text(el.querySelector('.post-intel'));
    field.reward = text(el.querySelector('.route-reward'));
  }
  if (field.page === 'pack' || field.page === 'supply') {
    const reserves = rows.filter(row => row.groupName === '后援');
    reserves.forEach((row,i) => { row.reserveIndex=i; row.reserveCount=reserves.length; });
    const tabs = rows.find(r => r.tabs);
    if (tabs) field.key += '/' + tabs.cells.findIndex(c => c.selected);
  }
  return field;
}

export function bindMenuPanels(ui, { tapTapRanks = false, openChallengeWeekRank = null } = {}) {
  let selected = null;
  const observed = new Set();
  const symbols = { refresh, tapTapRanks, openChallengeWeekRank };
  const Observer = window.MutationObserver || document.defaultView.MutationObserver;
  const observer = new Observer(refresh);
  function refresh() {
    let active = null, fallback;
    for (const [id,title] of definitions) {
      const node = document.getElementById(id);
      if (!node) continue;
      if (!observed.has(node)) {
        observed.add(node);
        observer.observe(node, { subtree:true, attributes:true, childList:true, characterData:true });
      }
      if (!active && !hidden(node)) { active = node; fallback = title; }
    }
    if (active) ui.overlay(buildPage(active, fallback, symbols));
    else if (selected) ui.overlay(null);
    selected = active;
  }
  const bodyObserver = new Observer(records => {
    if (records.some(record => [...record.addedNodes].some(n => n.id && definitions.some(d=>d[0] === n.id)))) refresh();
  });
  bodyObserver.observe(document.body,{childList:true});
  refresh();
}
