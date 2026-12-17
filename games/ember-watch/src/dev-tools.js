/**
 * 隐藏 Dev 调试面板（仅本地开发及 `build.mjs --dev` 预览包启用）
 * 呼出：DEV 角标或设置里的开发工具按钮 + 输入暗号（默认 `ew`）
 * 开启后进入纯内存沙盒，不写真实存档/云存档、不上报排行榜，退出后还原原存档。
 */

const DEV_PASSCODE = 'ew';

export function setupDevTools({
  outposts,
  challengeModifiers,
  challengeCount,
  getProfile,
  onEnterSandbox,
  onApplyPreset,
  onExitSandbox,
  onJumpStage,
  onJumpResult,
  onBackToMap,
  onAddEmbers,
  onClearWave,
  onFullHeal,
  onSpawnEnemy,
  onCloseSettings,
  onUiPreview,
}) {
  const versionEl = document.getElementById('settings-version');
  const versionWrap = versionEl?.parentElement;
  if (!versionWrap) return;
  const buildVersion = globalThis.__EMBER_BUILD_VERSION__ || versionEl.textContent.trim();
  if (buildVersion) versionEl.textContent = buildVersion;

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
        position: fixed; top: calc(var(--content-top, 12px) + 170px); left: 0;
        z-index: 950;
        background: rgba(185, 58, 32, 0.92); color: #fff6e0;
        border: 1px solid #ffd275; border-radius: 0 12px 12px 0;
        padding: 6px 5px; font-size: 10px; font-weight: 700; letter-spacing: 0.5px;
        box-shadow: 0 4px 14px rgba(0,0,0,0.45); cursor: pointer;
      }
      #dev-badge[data-active="false"] { background: rgba(28,65,78,.94); border-color: #85cce1; }
      #dev-badge .dev-version {
        display: block; margin-top: 2px; color: #ffe5b5; font-size: 10px;
        font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: 0;
      }
      #dev-badge[data-active="false"] .dev-version { color: #c3ecf5; }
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
    if (badgeEl) { badgeEl.dataset.active = active ? 'true' : 'false'; return; }
    badgeEl = document.createElement('button');
    badgeEl.id = 'dev-badge';
    badgeEl.type = 'button';
    badgeEl.textContent = 'DEV';
    if (buildVersion) {
      const versionLabel = document.createElement('span');
      versionLabel.className = 'dev-version';
      versionLabel.textContent = buildVersion;
      badgeEl.appendChild(versionLabel);
    }
    badgeEl.dataset.active = active ? 'true' : 'false';
    badgeEl.setAttribute('aria-label', buildVersion ? `开发工具 · 构建 ${buildVersion}` : '开发工具');
    badgeEl.onclick = launchDev;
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
        <div class="dev-sec-title">1. 待验收存档 · 只影响 Dev 沙盒</div>
        <div class="dev-row">
          <button class="dev-btn" data-check="fresh">白板新号 · 第 1 据点</button>
          <button class="dev-btn" data-check="first-branch">星辉岛 · 第五据点首通</button>
          <button class="dev-btn" data-check="before-island">星辉岛 · 主线未解锁</button>
          <button class="dev-btn" data-check="reveal1">星辉岛 · 过一阶开雾</button>
          <button class="dev-btn" data-check="reveal2">星辉岛 · 过二阶开雾</button>
          <button class="dev-btn" data-check="tier0">01 星辉岛 · 初入</button>
          <button class="dev-btn" data-check="tier1">02 星辉岛 · 一阶已亮</button>
          <button class="dev-btn" data-check="tier2">03 星辉岛 · 二阶已亮</button>
          <button class="dev-btn" data-check="tier3">04 星辉岛 · 全部点亮</button>
          <button class="dev-btn" data-check="armor">05 第 7 据点 · 重弩解锁</button>
          <button class="dev-btn" data-check="camp">06 营地 · 利息</button>
          <button class="dev-btn" data-check="wallet">07 补给 · 金币框与招募券</button>
          <button class="dev-btn" data-check="reward">08 结算 · 战报与奖励</button>
          <button class="dev-btn" data-check="training">09 第 6 据点 · 升级引导</button>
          <button class="dev-btn" data-check="finisher">末击构图 · 首关</button>
          <button class="dev-btn" data-check="finisher-boss">末击构图 · 狼王</button>
          <button class="dev-btn" data-check="torch">10 第 2 据点 1 夜 · 火把</button>
          <button class="dev-btn" data-check="torch2">11 第 2 据点 2 夜 · 火把</button>
          <button class="dev-btn" data-check="torch5">12 第 5 据点 1 夜 · 火把</button>
          <button class="dev-btn" data-check="torch9">13 第 9 据点 1 夜 · 火把</button>
        </div>
      </div>
      <div class="dev-sec">
        <div class="dev-sec-title">2. 任意跳关 / 跳夜 / 据点结算</div>
        <div class="dev-row">
          <select class="dev-select" data-post></select>
          <select class="dev-select" data-night></select>
          <button class="dev-btn primary" type="button" data-jump-main>跳主线</button>
          <button class="dev-btn primary" type="button" data-jump-result>跳此据点结算</button>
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
          <button class="dev-btn primary" type="button" data-act="clear">一键过当前夜</button>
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
    card.querySelectorAll('[data-ui]').forEach(btn => {
      btn.onclick = () => { modal.classList.add('hidden'); onUiPreview(btn.dataset.ui); };
    });
    card.querySelectorAll('[data-check]').forEach(btn=>{
      btn.onclick=()=>{
        const id=btn.dataset.check;
        onApplyPreset(id);modal.classList.add('hidden');
        if(id==='first-branch')onJumpResult(4);
        else if(id.startsWith('tier'))onUiPreview('island');
        else if(id==='armor')onJumpResult(6);
        else if(id==='training')onJumpResult(5);
        else if(id.startsWith('torch'))onJumpStage({daily:false,postIndex:id==='torch5'?4:id==='torch9'?8:1,waveIdx:id==='torch2'?1:0});
        else onUiPreview(id);
      };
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
    card.querySelector('[data-jump-result]').onclick = () => {
      modal.classList.add('hidden');
      onJumpResult?.(Number(postSel.value));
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
  function launchDev() {
    if (!getProfile()) return;
    if (active) {
      onCloseSettings?.();
      openPanel();
    } else openPasscodePrompt();
  }
  const settingsEntry=document.createElement('button');
  settingsEntry.type='button';
  settingsEntry.id='settings-dev-entry';
  settingsEntry.textContent='开发工具';
  settingsEntry.onclick=launchDev;
  versionWrap.parentElement.insertBefore(settingsEntry,versionWrap);
  ensureBadge();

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
      launchDev();
    }
  });
  return { activate, openPanel };
}
