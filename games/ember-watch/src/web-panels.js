import { gameInsets, uiPixelRatio } from './viewport.js';
import { getFollowAnchor, getSafeTopMin } from './platform.js';

export function webHost() {
  const controls = document.createElement('section');
  controls.id = 'game-panel-actions';
  controls.setAttribute('role', 'dialog');
  document.body.appendChild(controls);
  const probe = document.createElement('span');
  probe.className = 'safe-area-probe';
  document.body.appendChild(probe);
  let panel;
  return {
    layer(name) {
      const canvas = document.createElement('canvas');
      canvas.id = 'game-' + name + '-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.hidden = true;
      document.body.appendChild(canvas);
      if (name === 'panel') panel = canvas;
      return { canvas, dirty() {}, visible(on, clip = 0) {
        if (canvas.hidden === on) canvas.hidden = !on;
        if (name === 'panel') canvas.style.clipPath = clip ? 'inset(' + clip + 'px 0 0)' : '';
      } };
    },
    viewport() {
      const css = getComputedStyle(probe);
      const safeTop = parseFloat(css.paddingTop) || 0;
      const hostTop = parseFloat(css.getPropertyValue('--content-top'));
      const inset = hostTop > 0 ? Math.max(hostTop, safeTop + 8) : gameInsets({safeArea:{top:safeTop}}).top;
      // TapTap H5 can report zero safe inset even with the capsule at y=46..78.
      // Keep the entire hit area clear without adding a second row on notched screens.
      const minTop = getSafeTopMin();
      const top = minTop > 0 ? Math.max(minTop, inset) : inset;
      return { followAnchor: getFollowAnchor()?.rect ?? null, width: window.innerWidth, height: window.innerHeight, ratio: uiPixelRatio(window.innerWidth,window.innerHeight,window.devicePixelRatio),
        top, bottom: parseFloat(css.paddingBottom) || 0 };
    },
    onResize(resize) {
      window.addEventListener('resize', resize);
      new MutationObserver(resize).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    },
    listen(surface) {
      // 游戏操作使用 Pointer Events。只取消游戏区的原生长按行为，保留日志复制和输入框选取。
      const preventSelection = e => { if (e.cancelable) e.preventDefault(); };
      for (const target of [document.getElementById('stage'), panel]) {
        target.addEventListener('touchstart', preventSelection, { passive: false });
        target.addEventListener('selectstart', preventSelection);
        target.addEventListener('contextmenu', preventSelection);
      }
      panel.addEventListener('pointerdown', e => {
        if (e.isPrimary === false || e.button !== 0) return;
        panel.setPointerCapture(e.pointerId);
        surface.down(e.pointerId, e.clientX, e.clientY, e.timeStamp);
      });
      panel.addEventListener('pointermove', e => surface.move(e.pointerId, e.clientX, e.clientY, e.timeStamp));
      panel.addEventListener('pointerup', e => surface.up(e.pointerId, e.clientX, e.clientY, e.timeStamp));
      panel.addEventListener('pointercancel', surface.cancel);
      // Normal pointerup also releases capture. Let its inertia finish.
      panel.addEventListener('lostpointercapture', e => surface.cancelPointer(e.pointerId));
      panel.addEventListener('wheel', e => { e.preventDefault(); surface.scroll(e.deltaY); }, { passive: false });
      document.addEventListener('visibilitychange', surface.cancel);
      window.addEventListener('blur', surface.cancel);
    },
    describe(model) {
      controls.hidden = !model;
      controls.textContent = '';
      if (!model) return;
      controls.setAttribute('aria-label', model.title);
      if(model.showcase){
        const info=document.createElement('p');
        info.textContent=model.showcase.name+' · '+model.showcase.detail;
        controls.appendChild(info);
      }
      if (model.stars) {
        const stars=document.createElement('p');
        stars.textContent=model.stars+' 星 · 剩 '+model.hearts+' 颗心';
        controls.appendChild(stars);
      }
      if (model.key === 'shop') {
        const summary = document.createElement('p');
        summary.textContent = [model.subtitle,model.balance,model.income,model.interestTip,model.shopLocked?'未购商品已锁定':'',
          model.threats?.length?'下夜：'+model.threats.map(item=>item.title+' '+item.count+' 只').join('、'):'',
          model.builds?.map(item=>item.name+(item.evolved?' 已进阶':item.charge!=null?' '+item.charge+'/2进阶':'' )).join('、')].filter(Boolean).join(' · ');
        controls.appendChild(summary);
      }
      for (const item of [...(model.shopLock?[model.shopLock]:[]), ...(model.equipmentHelp?[model.equipmentHelp]:[]), ...(model.rows || []).flatMap(row => row.cells || row), ...(model.actions || []), ...(model.navigation || []), ...(model.toolbar || []), ...(model.guide?.action ? [model.guide.action] : [])]) {
        const node = document.createElement(item.run ? 'button' : 'p');
        node.textContent = item.stats ? [...item.stats.map(([name,value])=>name+' '+value),...(item.rewards||[]).map(reward=>reward.title+' +'+reward.value)].join(' · ') : [item.description || item.title, item.detail, item.values, item.status, item.buildChoices ? item.choices.map(choice=>choice.name+' '+choice.caption).join(' / ') : '', item.damage ? item.amount+' 伤害 · '+Math.round(item.fraction*100)+'%' : '', ...(item.tags||[])].filter(Boolean).join(' ');
        if (item.run) { node.disabled = Boolean(item.disabled); node.onclick = item.run; }
        controls.appendChild(node);
        if (item.info?.run) {
          const details=document.createElement('button');
          details.textContent=item.title+'详情';
          details.onclick=item.info.run;
          controls.appendChild(details);
        }
      }
    },
  };
}
