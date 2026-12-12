import { ITEM_NAMES } from './expedition.js';

// Translate the existing menu controllers' text, actions and icon IDs into Canvas panels.
// The same controllers handle unlocks, recruitment, store purchases and guide progression.
const definitions = [
  ['bonus-ten-modal','招募结果'], ['follow-modal','关注作者'], ['share-modal','分享战绩'],
  ['settings-modal','设置'], ['rank-modal','排行榜与成就'], ['route-panel','远征'],
];
const hidden = el => el.hidden || el.classList.contains('hidden') || el.style.display === 'none';
const text = el => el?.textContent?.trim() || '';
function buildPage(el, fallback, symbols) {
  const map = el.dataset.page === 'map';
  const rows = [], actions = [], intro = [];
  const heading = el.querySelector('.kit-heading h2, .social-head strong, .settings-title');
  const guide = el.querySelector('[data-canvas-guide]');
  const field = { key: el.id + (el.dataset.page || ''), dock: map, title: text(heading) || fallback, rows, actions };
  if (el.id === 'rank-modal' && !window.xhs) field.title = '成就';
  const balance = el.querySelector('.balance');
  if (balance) field.balance = text(balance);
  function visit(n) {
    if (hidden(n) || n === guide || n.matches('svg,.kit-heading,.settings-title,.social-head strong')) return;
    if (!window.xhs && n.matches('.modal-tabs,#rank-share-btn,#ach-share-btn,.gacha-share-slot,.follow-subtle-btn')) return;
    if (n.matches('.kit-tabs,.modal-tabs,.filter-row,.slot-row,.gacha-pull-row,.gacha-ten-grid')) {
      const start = rows.length;
      for (const child of n.children) visit(child);
      const group = rows.splice(start);
      const grid = n.matches('.gacha-ten-grid');
      while (group.length) {
        const cells = group.splice(0, grid ? 5 : group.length);
        rows.push({ cells, grid, slots:n.matches('.slot-row'), focus:cells.some(c => c.focus) });
      }
      return;
    }
    const button = n.matches('button,.setting-row,.settings-version,.gacha-stage,.follow-close-btn');
    const item = n.matches('.gear-card,.pool-card,.ten-cell,.ach-row,.rank-row');
    if (button || item) {
      const icon = n.querySelector('[data-icon]');
      const head = n.querySelector('.gear-copy strong,.pool-copy strong,.ach-title,.rank-name,.setting-text strong,.sa-title');
      const detail = [...n.querySelectorAll('.gear-copy small,.pool-copy small,.ach-desc,.rank-val,.setting-text small,.sa-sub')].map(text).join(' · ');
      let title = text(head) || n.getAttribute('aria-label') || text(n);
      if (n.id === 'settings-close' || n.classList.contains('close-btn')) title = '关闭';
      if (n.matches('.gacha-stage')) {
        if (!n.onclick && !icon) return;
        const fx = n.querySelector('canvas');
        rows.push({ title:n.onclick ? '轻点跳过' : '招募', stage:true, icon:icon?.dataset.icon,
          category:icon?.dataset.category, fx:n.onclick && fx ? fx.getContext('2d').canvas || fx : null,
          run:n.onclick ? () => n.click() : null });
        return;
      }
      if (!title) return;
      let symbol = icon?.dataset.icon;
      if (n.matches('.ach-row')) symbol = n.matches('.done') ? 'trophy' : 'lock';
      if (n.matches('.rank-share-btn,.gacha-share-btn')) symbol = 'share';
      title = title.replace(/^[📤🎁📝]\s*/u, '');
      const row = { title, detail, toggle:n.matches('.setting-row') ? detail === '已开启' : undefined, icon:symbol, category:icon?.dataset.category,
        status:text(n.querySelector('.gear-state,.ach-badge,.rank-num,.pool-owned')), selected:n.matches('.chosen,.active,.guide-glow,.main-ten'),
        focus:!!n.closest('[data-focus-guide]'),
        disabled:Boolean(n.disabled), run:button || n.onclick ? () => n.click() : null };
      if (n.matches('.slot-box')) {
        row.description = title;
        row.title = ITEM_NAMES[symbol] || (symbol === 'lock' ? '未解锁' : '空位');
      }
      if (symbol === 'lock') row.category = '锁';
      if (n.classList.contains('return-map') || n.matches('.close-btn,.follow-close-btn') || map && n.closest('.route-nav')) {
        row.primary = n.classList.contains('march') || n.classList.contains('return-map');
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
      if (map && n.matches('.post-intel,.route-reward')) intro.push(value);
      else rows.push({ title:value, section:n.matches('.slot-label,.gacha-pool-head,h3,.kit-message'),
        focus:n.matches('.slot-toast span') });
      return;
    }
    for (const child of n.children) visit(child);
  }
  for (const n of el.children) visit(n);
  if (guide) {
    intro.unshift(text(guide.querySelector('p')));
    const action = guide.querySelector('button');
    if (action) rows.unshift({ title:text(action), selected:true, run:()=>action.click() });
  }
  if (map) {
    field.progress = text(document.getElementById('atlas-progress'));
    field.subtitle = text(el.querySelector('.kit-heading small'));
    field.balance = text(document.getElementById('atlas-gold')) + ' 金币';
    const cells = [
      { title:'设置', icon:'settings', run:()=>document.getElementById('atlas-settings-btn').click() },
      { title:window.xhs ? '排行榜与成就' : '成就', icon:'trophy', run:()=>document.getElementById('atlas-rank-btn').click() },
    ];
    if (window.xhs && !document.getElementById('atlas-follow-hint').hidden) {
      cells.push({ title:'关注更新', run:()=>document.getElementById('atlas-follow-hint').click() });
    }
    rows.push({ cells });
  }
  field.guide = !!guide;
  field.body = intro.join('\n');
  return field;
}

export function bindMenuPanels(ui) {
  let selected = null;
  const observed = new Set();
  const symbols = { refresh };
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
