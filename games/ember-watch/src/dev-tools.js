/**
 * 隐藏 Dev 调试面板（仅本地开发及 `build.mjs --dev` 预览包启用）
 * 呼出：设置弹窗连续点击底部版本号 3 次 + 输入暗号（默认 `ew`）
 * 开启后进入纯内存沙盒，不写真实存档/云存档、不上报排行榜，退出后还原原存档。
 */

const DEV_PASSCODE = 'ew';

export function sampleRanking(board,period){
  const names=['北辰','林间点灯人','雾凇','白桦','月亮落在雪地里的守夜人','星火','我','小满','远山','云杉','风铃','冬青','雪松','小鹿'];
  const top=[0,25,14,10,6824,30][board]-(period==='week'?3:period==='month'?1:0);
  const list=Array.from({length:100},(_,i)=>({
    nickname:names[i] || '守夜人 '+(i+1),rank:i+1,score:Math.max(1,Math.floor(top-i*[0,1,1,.5,397,2][board])),
  }));
  return {status:'ok',list,mine:{...list[6],status:'EXACT'}};
}

export function setupDevTools({
  outposts,
  challengeModifiers,
  challengeCount,
  getProfile,
  onEnterSandbox,
  onApplyPreset,
  onExitSandbox,
  onJumpStage,
  onBackToMap,
  onAddEmbers,
  onClearWave,
  onFullHeal,
  onSpawnEnemy,
  onCloseSettings,
  onUiPreview,
  onReview,
}) {
  const versionEl = document.getElementById('settings-version');
  const versionWrap = versionEl?.parentElement;
  if (!versionWrap) return;

  let active = false;
  let tapCount = 0;
  let lastTapAt = 0;
  let styleInjected = false;
  let modalEl = null, modalOpenedAt = 0;
  let badgeEl = null;

  function injectStyle() {
    if (styleInjected) return;
    styleInjected = true;
    const style = document.createElement('style');
    style.textContent = `
      #dev-badge {
        position: fixed; top: calc(var(--content-top, 12px) + 78px); left: 0;
        z-index: 950;
        background: rgba(185, 58, 32, 0.92); color: #fff6e0;
        border: 1px solid #ffd275; border-radius: 0 12px 12px 0;
        padding: 8px 4px; font-size: 10px; font-weight: 700; letter-spacing: 0.5px;
        box-shadow: 0 4px 14px rgba(0,0,0,0.45); cursor: pointer;
      }
      #dev-modal {
        position: fixed; inset: 0; z-index: 980;
        background: rgba(6, 12, 22, 0.78); backdrop-filter: blur(4px);
        display: flex; align-items: center; justify-content: center; padding: var(--content-top, 14px) 14px 14px;
      }
      #dev-modal.hidden { display: none; }
      .dev-card {
        width: min(390px, 100%); max-height: min(86vh, calc(100vh - var(--content-top, 12px) - 32px)); overflow-y: auto;
        background: #141e2e; border: 1px solid rgba(255, 210, 117, 0.45);
        border-radius: 14px; padding: 14px; color: #eef4ff; font-size: 13px;
        box-shadow: 0 12px 32px rgba(0,0,0,0.6);
      }
      .dev-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
      .dev-head strong { color: #ffd275; font-size: 15px; }
      .dev-note { font-size: 11px; color: #9eb4d0; margin-bottom: 10px; line-height: 1.45; }
      .dev-sec { border-top: 1px solid rgba(255,255,255,0.1); padding-top: 10px; margin-top: 10px; }
      .dev-sec-title { font-size: 12px; color: #ffcf7d; font-weight: 700; margin-bottom: 6px; }
      .dev-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 6px; }
      .dev-btn {
        background: #22324a; color: #eef4ff; border: 1px solid rgba(255,255,255,0.18);
        border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer;
      }
      .dev-btn:active { transform: scale(0.97); }
      .dev-btn.primary { background: #b86a1f; border-color: #ffd275; color: #fff; font-weight: 700; }
      .dev-btn.danger { background: #7a2626; border-color: #ff9c8a; color: #fff; }
      .dev-select, .dev-input {
        background: #0d1522; color: #eef4ff; border: 1px solid rgba(255,255,255,0.22);
        border-radius: 8px; padding: 6px 8px; font-size: 12px;
      }
      .dev-pass-wrap { display: flex; gap: 8px; margin-top: 8px; }
      .dev-err { color: #ff8e7a; font-size: 12px; margin-top: 6px; min-height: 16px; }
    `;
    document.head.appendChild(style);
  }

  function ensureBadge() {
    injectStyle();
    if (badgeEl) { badgeEl.style.display = active ? '' : 'none'; return; }
    badgeEl = document.createElement('button');
    badgeEl.id = 'dev-badge';
    badgeEl.type = 'button';
    badgeEl.textContent = 'DEV';
    badgeEl.onclick = () => openPanel();
    document.body.appendChild(badgeEl);
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectStyle();
    modalEl = document.createElement('div');
    modalEl.id = 'dev-modal';
    modalEl.className = 'hidden';
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl && performance.now() - modalOpenedAt > 400) modalEl.classList.add('hidden');
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openPasscodePrompt() {
    const modal = ensureModal();
    modal.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'dev-card';
    card.innerHTML = `
      <div class="dev-head">
        <strong>输入 Dev 暗号</strong>
        <button class="dev-btn" type="button" data-close>关闭</button>
      </div>
      <div class="dev-note">开启后进入纯内存沙盒，不修改真实存档、不上报排行榜，关闭后还原原存档。</div>
      <div class="dev-pass-wrap">
        <input class="dev-input" type="password" placeholder="输入暗号" autocomplete="off" style="flex:1" />
        <button class="dev-btn primary" type="button" data-ok>进入</button>
      </div>
      <div class="dev-err"></div>
    `;
    const input = card.querySelector('input');
    const err = card.querySelector('.dev-err');
    const submit = () => {
      if (input.value.trim().toLowerCase() === DEV_PASSCODE) {
        active = true;
        onEnterSandbox();
        ensureBadge();
        onCloseSettings?.();
        openPanel();
      } else {
        err.textContent = '暗号不正确';
        input.focus();
      }
    };
    card.querySelector('[data-close]').onclick = () => modal.classList.add('hidden');
    card.querySelector('[data-ok]').onclick = submit;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    modal.appendChild(card);
    modalOpenedAt = performance.now();
    modal.classList.remove('hidden');
    setTimeout(() => input.focus(), 40);
  }

  function openPanel() {
    const modal = ensureModal();
    modal.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'dev-card';

    const p = getProfile();
    card.innerHTML = `
      <div class="dev-head">
        <strong>Dev 调试面板（沙盒）</strong>
        <div class="dev-row" style="margin:0">
          <button class="dev-btn" type="button" data-map>回沙盘</button>
          <button class="dev-btn danger" type="button" data-exit>退出还原</button>
          <button class="dev-btn" type="button" data-close>收起</button>
        </div>
      </div>
      <div class="dev-note">当前处于纯内存沙盒（不写本地/云存档，不上报榜单）。当前已通 ${p.cleared} 关 · 金币 ${p.gold} · 主武器 ${p.weapon}。</div>
      <div class="dev-sec">
        <div class="dev-sec-title">本轮体验存档 · 每次点击重新载入</div>
        <div class="dev-row">
          <button class="dev-btn primary" type="button" data-review="post5">第五据点结算</button>
          <button class="dev-btn primary" type="button" data-review="fork">双光分路</button>
          <button class="dev-btn primary" type="button" data-review="newGear">配队新品</button>
          <button class="dev-btn primary" type="button" data-review="challenge">挑战通关结算</button>
          <button class="dev-btn primary" type="button" data-review="relit">已点亮再战</button>
          <button class="dev-btn primary" type="button" data-review="ranks">百人示例榜单</button>
          <button class="dev-btn primary" type="button" data-review="reserves">多后援营地</button>
        </div>
        <div class="dev-note">点左侧 DEV 可切换。示例榜单使用虚构数据，沙盘奖杯打开平台榜单。分享只需查看海报，发笔记等操作会调用真实平台。</div>
      </div>
      <div class="dev-sec">
        <div class="dev-sec-title">界面直达</div>
        <div class="dev-row">
          <button class="dev-btn primary" type="button" data-ui="map">沙盘</button>
          <button class="dev-btn primary" type="button" data-ui="pack">配队</button>
          <button class="dev-btn primary" type="button" data-ui="supply">补给</button>
          <button class="dev-btn primary" type="button" data-ui="battle">战斗</button>
          <button class="dev-btn primary" type="button" data-ui="camp">营地</button>
          <button class="dev-btn primary" type="button" data-ui="reward">首通结算</button>
          <button class="dev-btn primary" type="button" data-ui="choice">军备二选一</button>
        </div>
      </div>
      <div class="dev-sec">
        <div class="dev-sec-title">1. 一键预设存档（自动备份原存档）</div>
        <div class="dev-row">
          <button class="dev-btn primary" type="button" data-preset="ui">新 UI 检测存档</button>
          <button class="dev-btn" type="button" data-preset="fresh">新号白板(0关)</button>
          <button class="dev-btn" type="button" data-preset="post7">7-1 初见(无穿甲)</button>
          <button class="dev-btn primary" type="button" data-preset="max">全解锁顶配(9999金)</button>
        </div>
      </div>
      <div class="dev-sec">
        <div class="dev-sec-title">2. 任意跳关 / 跳夜</div>
        <div class="dev-row">
          <select class="dev-select" data-post></select>
          <select class="dev-select" data-night></select>
          <button class="dev-btn primary" type="button" data-jump-main>跳主线</button>
        </div>
        <div class="dev-row">
          <select class="dev-select" data-cstage></select>
          <select class="dev-select" data-cmod></select>
          <button class="dev-btn primary" type="button" data-jump-challenge>跳挑战</button>
        </div>
      </div>
      <div class="dev-sec">
        <div class="dev-sec-title">3. 局内快捷操作</div>
        <div class="dev-row">
          <button class="dev-btn" type="button" data-act="embers">+50 晶石</button>
          <button class="dev-btn" type="button" data-act="clear">清场进营地</button>
          <button class="dev-btn" type="button" data-act="heal">补满 3 心</button>
        </div>
        <div class="dev-row">
          <button class="dev-btn" type="button" data-spawn="armor">刷披甲兽</button>
          <button class="dev-btn" type="button" data-spawn="howler">刷嚎叫狼</button>
          <button class="dev-btn" type="button" data-spawn="breaker">刷啃障狼</button>
          <button class="dev-btn" type="button" data-spawn="boss">刷狼王</button>
        </div>
      </div>
    `;

    const postSel = card.querySelector('[data-post]');
    const nightSel = card.querySelector('[data-night]');
    outposts.forEach((op, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `${op.id}. ${op.name}`;
      postSel.appendChild(opt);
    });
    const syncNights = () => {
      const op = outposts[Number(postSel.value)] || outposts[0];
      nightSel.innerHTML = '';
      op.nights.forEach((_, i) => {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = `第 ${i + 1} 夜`;
        nightSel.appendChild(opt);
      });
    };
    postSel.value = String(Math.min(outposts.length - 1, Math.max(0, p.cleared)));
    syncNights();
    postSel.onchange = syncNights;

    const cStageSel = card.querySelector('[data-cstage]');
    for (let i = 0; i < challengeCount; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = `挑战 C-${i + 1}`;
      cStageSel.appendChild(opt);
    }
    const cModSel = card.querySelector('[data-cmod]');
    challengeModifiers.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name;
      cModSel.appendChild(opt);
    });

    card.querySelector('[data-close]').onclick = () => modal.classList.add('hidden');
    card.querySelector('[data-map]').onclick = () => {
      modal.classList.add('hidden');
      onBackToMap?.();
    };
    card.querySelector('[data-exit]').onclick = () => {
      active = false;
      ensureBadge();
      modal.classList.add('hidden');
      onExitSandbox();
    };
    card.querySelectorAll('[data-review]').forEach(btn=>{
      btn.onclick=()=>{
        modal.classList.add('hidden');
        onReview(btn.dataset.review);
      };
    });
    card.querySelectorAll('[data-ui]').forEach(btn => {
      btn.onclick = () => { modal.classList.add('hidden'); onUiPreview(btn.dataset.ui); };
    });
    card.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.onclick = () => {
        onApplyPreset(btn.dataset.preset);
        openPanel();
      };
    });
    card.querySelector('[data-jump-main]').onclick = () => {
      modal.classList.add('hidden');
      onJumpStage({ daily: false, postIndex: Number(postSel.value), waveIdx: Number(nightSel.value) });
    };
    card.querySelector('[data-jump-challenge]').onclick = () => {
      modal.classList.add('hidden');
      onJumpStage({ daily: true, postIndex: 2, waveIdx: Number(cStageSel.value), modId: cModSel.value });
    };
    card.querySelector('[data-act="embers"]').onclick = () => { onAddEmbers(50); modal.classList.add('hidden'); };
    card.querySelector('[data-act="clear"]').onclick = () => { onClearWave(); modal.classList.add('hidden'); };
    card.querySelector('[data-act="heal"]').onclick = () => { onFullHeal(); modal.classList.add('hidden'); };
    card.querySelectorAll('[data-spawn]').forEach((btn) => {
      btn.onclick = () => { onSpawnEnemy(btn.dataset.spawn); modal.classList.add('hidden'); };
    });

    modal.appendChild(card);
    modalOpenedAt = performance.now();
    modal.classList.remove('hidden');
  }

  function activate() {
    if (active) return;
    active = true;
    onEnterSandbox();
    ensureBadge();
  }
  versionWrap.style.cursor = 'pointer';
  versionWrap.addEventListener('click', () => {
    if (active) {
      onCloseSettings?.();
      openPanel();
      return;
    }
    const now = Date.now();
    if (now - lastTapAt > 1500) tapCount = 0;
    lastTapAt = now;
    tapCount++;
    if (tapCount >= 3) {
      tapCount = 0;
      openPasscodePrompt();
    }
  });
  return { activate, openPanel };
}
