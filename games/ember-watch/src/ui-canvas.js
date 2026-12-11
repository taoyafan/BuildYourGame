import * as THREE from '../node_modules/three/build/three.module.min.js';
import { drawIcon } from './ui-icons.js';

/**
 * 统一 Canvas 2D UI 引擎（零 DOM 依赖，暖金奇幻哨站风格）
 * - 浏览器端：全屏高清 <canvas id="ui-canvas"> 叠加渲染
 * - 微信小游戏端：离屏 wx.createCanvas() + Three.js 正交纹理合成层，三端 100% 视觉一致
 */

const RARITY_COLOR = {
  common: '#7ea8d4',
  rare: '#f2be63',
  legendary: '#d699ff',
};

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawFantasyPanel(ctx, x, y, w, h, opts = {}) {
  const r = opts.radius ?? 14;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, opts.bgTop || 'rgba(24, 37, 56, 0.94)');
  grad.addColorStop(1, opts.bgBottom || 'rgba(13, 21, 35, 0.96)');
  ctx.save();
  if (opts.shadow !== false) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
  }
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // 外层暖金/古铜描边
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = opts.border || 'rgba(232, 184, 102, 0.55)';
  ctx.lineWidth = opts.borderWidth || 1.5;
  ctx.stroke();

  // 内层细高光框
  if (w > 48 && h > 48) {
    roundRectPath(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(4, r - 3));
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawWrappedText(ctx, text, x, y, maxW, lineH, maxLines = 3) {
  if (!text) return 0;
  let line = '';
  let lines = 0;
  for (let i = 0; i < text.length; i++) {
    const test = line + text[i];
    if (ctx.measureText(test).width > maxW && line.length > 0) {
      lines++;
      if (lines >= maxLines) {
        ctx.fillText(line.slice(0, -1) + '…', x, y + (lines - 1) * lineH);
        return lines;
      }
      ctx.fillText(line, x, y + (lines - 1) * lineH);
      line = text[i];
    } else {
      line = test;
    }
  }
  if (line) {
    lines++;
    ctx.fillText(line, x, y + (lines - 1) * lineH);
  }
  return lines;
}

export function createCanvasUI(renderer) {
  const isWeChat = Boolean(globalThis.__WX_MAIN_CANVAS__);
  let uiCanvas;
  if (isWeChat) {
    uiCanvas = wx.createCanvas();
  } else {
    uiCanvas = document.getElementById('ui-canvas');
    if (!uiCanvas) {
      uiCanvas = document.createElement('canvas');
      uiCanvas.id = 'ui-canvas';
      uiCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:45;';
      document.body.appendChild(uiCanvas);
    }
  }
  const ctx = uiCanvas.getContext('2d');

  // 微信小游戏使用 Three.js 正交纹理合成层，浏览器端直接叠放 Canvas
  let compositeScene = null;
  let compositeCam = null;
  let compositeTex = null;
  if (isWeChat && renderer) {
    compositeScene = new THREE.Scene();
    compositeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    compositeTex = new THREE.CanvasTexture(uiCanvas);
    compositeTex.minFilter = THREE.LinearFilter;
    compositeTex.magFilter = THREE.LinearFilter;
    compositeTex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: compositeTex, transparent: true, depthTest: false, depthWrite: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    compositeScene.add(quad);
  }

  let vw = 390;
  let vh = 844;
  let dpr = 2;
  let safeTop = 10;
  let safeBottom = 14;

  function resize(w, h, ratio = 2) {
    vw = Math.max(320, Math.floor(w));
    vh = Math.max(480, Math.floor(h));
    dpr = Math.min(2, Math.max(1, ratio));
    uiCanvas.width = Math.floor(vw * dpr);
    uiCanvas.height = Math.floor(vh * dpr);
    if (!isWeChat) {
      uiCanvas.style.width = `${vw}px`;
      uiCanvas.style.height = `${vh}px`;
    }
  }

  // 热区与滚动状态
  let hits = [];
  let scrollY = 0;
  let maxScrollY = 0;
  let dragState = null;

  // 浮空飘字池（全 Canvas 2D 动画）
  const popups = [];
  function addPopup(x, y, text, kind = 'normal') {
    popups.push({ x, y, text, kind, age: 0, dur: 0.76 });
    if (popups.length > 28) popups.shift();
  }

  // 波次横幅状态
  let banner = null; // { title, sub, age, dur }
  function showBanner(title, sub = '') {
    banner = { title, sub, age: 0, dur: 1.75 };
  }

  // 按钮绘制 + 自动注册热区
  function button(x, y, w, h, label, opts = {}) {
    const disabled = Boolean(opts.disabled);
    const primary = opts.variant === 'primary';
    const danger = opts.variant === 'danger';
    const r = opts.radius ?? 10;

    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    if (disabled) {
      ctx.fillStyle = 'rgba(42, 54, 72, 0.72)';
    } else if (primary) {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, '#e39b3c');
      g.addColorStop(1, '#b5651d');
      ctx.fillStyle = g;
    } else if (danger) {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, '#9e382b');
      g.addColorStop(1, '#6b2019');
      ctx.fillStyle = g;
    } else {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, 'rgba(38, 56, 82, 0.92)');
      g.addColorStop(1, 'rgba(24, 37, 56, 0.96)');
      ctx.fillStyle = g;
    }
    ctx.fill();
    ctx.strokeStyle = disabled
      ? 'rgba(140, 160, 185, 0.24)'
      : primary
        ? '#ffe29c'
        : danger
          ? '#ff9d8a'
          : 'rgba(226, 184, 110, 0.45)';
    ctx.lineWidth = primary ? 1.6 : 1.2;
    ctx.stroke();

    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.fillStyle = disabled ? '#8697ad' : primary ? '#fffaf0' : '#eaf2ff';
    ctx.font = `700 ${opts.fontSize || 14}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (opts.icon) {
      const tw = ctx.measureText(label).width;
      const iconSize = opts.iconSize || 16;
      const total = iconSize + 6 + tw;
      drawIcon(ctx, opts.icon, cx - total / 2 + iconSize / 2, cy, iconSize, disabled ? '#8697ad' : (opts.iconColor || '#ffd275'));
      ctx.fillText(label, cx - total / 2 + iconSize + 6 + tw / 2, cy + 0.5);
    } else {
      ctx.fillText(label, cx, cy + 0.5);
    }
    ctx.restore();

    if (!disabled && typeof opts.onClick === 'function') {
      hits.push({ x, y, w, h, onClick: opts.onClick });
    }
  }

  function iconButton(x, y, size, icon, onClick, opts = {}) {
    drawFantasyPanel(ctx, x, y, size, size, { radius: size / 2, shadow: false, border: opts.border || 'rgba(232,184,102,0.5)' });
    drawIcon(ctx, icon, x + size / 2, y + size / 2, size * 0.54, opts.color || '#ffe09b');
    if (typeof onClick === 'function') {
      hits.push({ x: x - 4, y: y - 4, w: size + 8, h: size + 8, onClick });
    }
  }

  // ==========================================
  // 1. 战斗 HUD + 血条 + 飘字
  // ==========================================
  function drawBattleHud(state) {
    const topY = safeTop + 8;

    // 左上：生命心形 + 波次胶囊
    drawFantasyPanel(ctx, 12, topY, 152, 46, { radius: 12, shadow: false });
    for (let i = 0; i < (state.maxHp || 3); i++) {
      drawIcon(ctx, i < state.fenceHp ? 'heart' : 'heart_empty', 30 + i * 22, topY + 15, 16, '#ff6a5b');
    }
    ctx.fillStyle = '#d9e7fa';
    ctx.font = '700 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.waveLabel || '', 22, topY + 35);

    // 右上：余烬晶石胶囊 + 设置 + 暂停
    const btnSz = 36;
    iconButton(vw - 12 - btnSz, topY + 4, btnSz, state.muted ? 'sound_off' : 'sound_on', state.onOpenSettings);
    if (state.showPause) {
      iconButton(vw - 12 - btnSz * 2 - 8, topY + 4, btnSz, 'pause', state.onPause);
    }
    const emberW = 76;
    const emberX = vw - 12 - btnSz * (state.showPause ? 2 : 1) - (state.showPause ? 16 : 8) - emberW;
    drawFantasyPanel(ctx, emberX, topY + 4, emberW, btnSz, { radius: 18, shadow: false, border: 'rgba(255,180,76,0.65)' });
    drawIcon(ctx, 'ember', emberX + 18, topY + 4 + btnSz / 2, 17);
    ctx.fillStyle = '#ffe49e';
    ctx.font = '800 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(state.embers ?? 0), emberX + 32, topY + 4 + btnSz / 2 + 1);

    // Boss 血条
    if (state.bossRatio !== null && state.bossRatio !== undefined) {
      const bw = Math.min(240, vw - 48);
      const bx = (vw - bw) / 2;
      const by = topY + 54;
      drawFantasyPanel(ctx, bx, by, bw, 22, { radius: 11, shadow: false, border: 'rgba(255,112,92,0.7)' });
      const fillW = Math.max(0, Math.min(1, state.bossRatio)) * (bw - 8);
      roundRectPath(ctx, bx + 4, by + 4, fillW, 14, 7);
      const bg = ctx.createLinearGradient(bx, by, bx + bw, by);
      bg.addColorStop(0, '#d93829');
      bg.addColorStop(1, '#ff9f43');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.fillStyle = '#fff5e6';
      ctx.font = '700 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('暗影狼王', vw / 2, by + 11.5);
    }

    // 敌情提示胶囊
    if (state.intelHint) {
      const y = topY + (state.bossRatio !== null && state.bossRatio !== undefined ? 84 : 58);
      ctx.font = '700 12px sans-serif';
      const tw = ctx.measureText(state.intelHint).width;
      const pw = Math.min(vw - 32, tw + 26);
      drawFantasyPanel(ctx, (vw - pw) / 2, y, pw, 26, { radius: 13, shadow: false, border: 'rgba(255,196,102,0.75)' });
      ctx.fillStyle = '#ffe29c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.intelHint, vw / 2, y + 13.5);
    }

    // 高血怪头顶极简血条（3D 投影坐标）
    if (Array.isArray(state.enemyBars)) {
      for (const eb of state.enemyBars) {
        const bw = 46, bh = 6;
        const bx = eb.x - bw / 2;
        const by = eb.y - bh;
        roundRectPath(ctx, bx, by, bw, bh, 3);
        ctx.fillStyle = 'rgba(8, 14, 24, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.32)';
        ctx.lineWidth = 1;
        ctx.stroke();
        const fw = Math.max(0, Math.min(1, eb.ratio)) * (bw - 2);
        if (fw > 0.5) {
          roundRectPath(ctx, bx + 1, by + 1, fw, bh - 2, 2);
          ctx.fillStyle = eb.ratio > 0.45 ? '#ffb84d' : '#ff5e4d';
          ctx.fill();
        }
      }
    }

    // 教学晶石指示圈
    if (state.crystalMark) {
      const { x, y } = state.crystalMark;
      ctx.save();
      ctx.strokeStyle = '#ffd275';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffe6a3';
      ctx.font = '700 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('轻点钩取', x, y - 30);
      ctx.restore();
    }

    // 底部：已购强化小徽章 + 箭袋 + 蓄力条
    const botY = vh - safeBottom - 44;
    const qMax = state.quiverMax || 3;
    const qCur = state.quiver || 0;
    const qW = Math.max(108, qMax * 22 + 24);
    drawFantasyPanel(ctx, 12, botY, qW, 38, { radius: 12, shadow: false });
    for (let i = 0; i < qMax; i++) {
      drawIcon(ctx, state.weapon || 'spear', 28 + i * 22, botY + 19, 17, i < qCur ? '#ffe096' : 'rgba(130,150,175,0.3)');
    }

    // 蓄力条（按住蓄力时显示在底部居中）
    if (state.chargeVal > 0.01) {
      const cw = 136, ch = 10;
      const cx = (vw - cw) / 2;
      const cy = botY + 14;
      roundRectPath(ctx, cx, cy, cw, ch, 5);
      ctx.fillStyle = 'rgba(10, 18, 30, 0.8)';
      ctx.fill();
      ctx.strokeStyle = state.chargeReady ? '#ffe28a' : 'rgba(140,210,255,0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      roundRectPath(ctx, cx + 1.5, cy + 1.5, Math.min(1, state.chargeVal) * (cw - 3), ch - 3, 4);
      ctx.fillStyle = state.chargeReady ? '#ffd45e' : '#6ee7ff';
      ctx.fill();
      if (state.chargeReady) {
        ctx.fillStyle = '#fff0b3';
        ctx.font = '800 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('蓄满 · 贯穿重击', vw / 2, cy - 9);
      }
    }

    // 右下已购强化小图标条
    if (Array.isArray(state.chips) && state.chips.length) {
      const showChips = state.chips.slice(0, 6);
      const chipW = showChips.length * 26 + 10;
      drawFantasyPanel(ctx, vw - 12 - chipW, botY + 4, chipW, 30, { radius: 10, shadow: false });
      showChips.forEach((cid, idx) => {
        drawIcon(ctx, cid, vw - 12 - chipW + 18 + idx * 26, botY + 19, 16);
      });
    }

    // 教学引导提示胶囊
    if (state.tutorialTip) {
      const ty = vh * 0.25;
      ctx.font = '700 14px sans-serif';
      const tw = ctx.measureText(state.tutorialTip).width;
      const pw = Math.min(vw - 36, tw + 34);
      drawFantasyPanel(ctx, (vw - pw) / 2, ty, pw, 36, { radius: 18, border: '#ffd275' });
      ctx.fillStyle = '#fff5d9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.tutorialTip, vw / 2, ty + 18.5);
    }
  }

  // ==========================================
  // 2. 营地篝火商店（Canvas 2D 全套）
  // ==========================================
  function drawShop(shop) {
    ctx.fillStyle = 'rgba(6, 11, 20, 0.78)';
    ctx.fillRect(0, 0, vw, vh);

    const pad = 14;
    const cardW = Math.min(390, vw - pad * 2);
    const x0 = (vw - cardW) / 2;
    let y = safeTop + 14;

    // 顶部晶石面板 + 入账明细
    drawFantasyPanel(ctx, x0, y, cardW, 74, { radius: 14, border: 'rgba(255,196,96,0.7)' });
    drawIcon(ctx, 'ember', x0 + 28, y + 27, 24);
    ctx.fillStyle = '#ffe49e';
    ctx.font = '800 24px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(shop.embers), x0 + 48, y + 28);
    ctx.fillStyle = '#9fb6d4';
    ctx.font = '600 12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(shop.waveTitle || '营地篝火', x0 + cardW - 14, y + 26);

    if (shop.breakdownText) {
      ctx.fillStyle = '#bfd3ec';
      ctx.font = '600 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(shop.breakdownText, x0 + 16, y + 56);
    }
    y += 86;

    // 强化卡列表
    const offers = shop.offers || [];
    const itemH = Math.min(106, Math.max(88, Math.floor((vh - y - safeBottom - 122) / Math.max(1, offers.length)) - 10));
    for (const o of offers) {
      const rar = RARITY_COLOR[o.rarity] || '#7ea8d4';
      drawFantasyPanel(ctx, x0, y, cardW, itemH, {
        radius: 13,
        border: o.sold ? 'rgba(130,150,175,0.28)' : rar,
        borderWidth: o.sold ? 1.2 : 1.8,
      });

      // 左侧矢量图标徽章
      drawFantasyPanel(ctx, x0 + 12, y + (itemH - 52) / 2, 52, 52, { radius: 12, shadow: false, border: rar });
      drawIcon(ctx, o.card.id, x0 + 38, y + itemH / 2, 30);

      // 中间名称、标签、描述
      const tx = x0 + 76;
      const maxTw = cardW - 166;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = o.sold ? '#8697ad' : '#f4f8ff';
      ctx.font = '800 15px sans-serif';
      const titleText = o.level > 0 ? `${o.card.name} Lv.${o.level}` : o.card.name;
      ctx.fillText(titleText, tx, y + 12);

      ctx.fillStyle = rar;
      ctx.font = '700 11px sans-serif';
      ctx.fillText(o.card.tag || '', tx, y + 32);

      ctx.fillStyle = '#b4c7e0';
      ctx.font = '500 12px sans-serif';
      const desc = typeof o.card.desc === 'function' ? o.card.desc(o.level) : (o.card.desc || '');
      drawWrappedText(ctx, desc, tx, y + 49, maxTw, 16, 2);

      // 右侧购买按钮
      const bw = 74, bh = 38;
      const bx = x0 + cardW - bw - 12;
      const by = y + (itemH - bh) / 2;
      const canBuy = !o.sold && shop.embers >= o.price;
      button(bx, by, bw, bh, o.sold ? '已购' : String(o.price), {
        variant: canBuy ? 'primary' : 'secondary',
        disabled: !canBuy,
        icon: o.sold ? '' : 'ember',
        iconSize: 13,
        fontSize: 13,
        onClick: () => shop.onBuy(o),
      });

      y += itemH + 10;
    }

    // 底部操作区：刷新 + 疗伤 + 出发 + 放弃
    const footY = vh - safeBottom - 104;
    const halfW = (cardW - 10) / 2;
    button(x0, footY, halfW, 40, `刷新 ${shop.refreshCost}`, {
      icon: 'refresh',
      iconSize: 14,
      disabled: !shop.canRefresh || shop.embers < shop.refreshCost,
      onClick: shop.onRefresh,
    });
    button(x0 + halfW + 10, footY, halfW, 40, shop.canHeal ? `疗伤 ${shop.healPrice}` : '生命已满', {
      icon: 'heart',
      iconColor: '#ff6a5b',
      iconSize: 14,
      disabled: !shop.canHeal || shop.embers < shop.healPrice,
      onClick: shop.onHeal,
    });

    const nextY = footY + 48;
    if (shop.canAbandon) {
      const abW = 94;
      button(x0, nextY, abW, 44, '放弃驻守', { variant: 'danger', fontSize: 13, onClick: shop.onAbandon });
      button(x0 + abW + 10, nextY, cardW - abW - 10, 44, '进入下一夜', { variant: 'primary', fontSize: 15, onClick: shop.onNext });
    } else {
      button(x0, nextY, cardW, 44, '进入下一夜', { variant: 'primary', fontSize: 15, onClick: shop.onNext });
    }
  }

  // ==========================================
  // 3. 结算页（Canvas 2D 全套）
  // ==========================================
  function drawReward(rw) {
    ctx.fillStyle = 'rgba(6, 11, 20, 0.84)';
    ctx.fillRect(0, 0, vw, vh);

    const cardW = Math.min(368, vw - 28);
    const cardH = Math.min(540, vh - safeTop - safeBottom - 36);
    const x = (vw - cardW) / 2;
    const y = (vh - cardH) / 2;

    drawFantasyPanel(ctx, x, y, cardW, cardH, {
      radius: 18,
      border: rw.won ? '#ffd87a' : 'rgba(232,140,110,0.6)',
      borderWidth: 2,
    });

    // 顶部大标题 + 星级
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rw.won ? '#ffe396' : '#f2c4b4';
    ctx.font = '800 24px sans-serif';
    ctx.fillText(rw.headline || '守夜结束', vw / 2, y + 40);

    if (rw.earnedStars > 0) {
      for (let i = 0; i < 3; i++) {
        drawIcon(ctx, i < rw.earnedStars ? 'star' : 'star_empty', vw / 2 + (i - 1) * 32, y + 76, 26);
      }
    }

    // 统计 3 格：守住夜数 / 击退影狼 / 获得金币
    const statY = y + 106;
    const sw = (cardW - 44) / 3;
    const stats = [
      [rw.waveLabel || '守住夜数', rw.waveVal || '0'],
      ['击退影狼', String(rw.kills ?? 0)],
      ['星火金币', `+${rw.income ?? 0}`],
    ];
    stats.forEach(([k, v], idx) => {
      const sx = x + 14 + idx * (sw + 8);
      drawFantasyPanel(ctx, sx, statY, sw, 64, { radius: 10, shadow: false });
      ctx.fillStyle = '#9bb2cf';
      ctx.font = '600 11px sans-serif';
      ctx.fillText(k, sx + sw / 2, statY + 20);
      ctx.fillStyle = idx === 2 ? '#ffd86b' : '#f2f7ff';
      ctx.font = '800 18px sans-serif';
      ctx.fillText(v, sx + sw / 2, statY + 44);
    });

    // 解锁信息或第 7 关二选一
    let midY = statY + 84;
    if (rw.armoryChoices && rw.armoryChoices.length) {
      ctx.fillStyle = '#ffe096';
      ctx.font = '700 14px sans-serif';
      ctx.fillText('旧矿道首通 · 自选一件穿甲军备', vw / 2, midY);
      midY += 22;
      for (const ch of rw.armoryChoices) {
        button(x + 18, midY, cardW - 36, 48, `${ch.name} — ${ch.desc}`, {
          variant: 'primary',
          icon: ch.id,
          fontSize: 12,
          onClick: () => rw.onPickArmory(ch.id),
        });
        midY += 56;
      }
    } else if (rw.unlockLines && rw.unlockLines.length) {
      drawFantasyPanel(ctx, x + 16, midY, cardW - 32, 118, { radius: 12, shadow: false, border: 'rgba(255,210,117,0.5)' });
      ctx.fillStyle = '#ffd87a';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(rw.tag || '首通解锁', vw / 2, midY + 22);
      ctx.fillStyle = '#f2f7ff';
      ctx.font = '700 14px sans-serif';
      rw.unlockLines.slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(ln, vw / 2, midY + 48 + idx * 22);
      });
      if (rw.desc) {
        ctx.fillStyle = '#a8bed8';
        ctx.font = '500 12px sans-serif';
        ctx.textAlign = 'left';
        drawWrappedText(ctx, rw.desc, x + 28, midY + 94, cardW - 56, 15, 2);
        ctx.textAlign = 'center';
      }
    }

    // 底部按钮
    const by = y + cardH - 64;
    if (rw.showPack) {
      const bw = (cardW - 42) / 2;
      button(x + 16, by, bw, 44, '前往配队', { variant: 'primary', onClick: rw.onPack });
      button(x + 26 + bw, by, bw, 44, '返回沙盘', { onClick: rw.onNext });
    } else {
      button(x + 16, by, cardW - 32, 44, '返回沙盘', { variant: 'primary', onClick: rw.onNext });
    }
  }

  // ==========================================
  // 4. 沙盘主界面 / 配队 / 补给（微信小游戏无 DOM 也能完整游玩）
  // ==========================================
  function drawMapHud(map) {
    const topY = safeTop + 10;
    // 左上金币胶囊
    drawFantasyPanel(ctx, 12, topY, 96, 36, { radius: 18, shadow: false, border: 'rgba(255,210,117,0.65)' });
    drawIcon(ctx, 'coin', 32, topY + 18, 20);
    ctx.fillStyle = '#ffe394';
    ctx.font = '800 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(map.gold ?? 0), 48, topY + 18.5);

    // 右上设置按钮
    iconButton(vw - 48, topY, 36, 'settings', map.onOpenSettings);

    // 底部据点出征卡
    const cardW = Math.min(390, vw - 24);
    const cardH = 162;
    const x = (vw - cardW) / 2;
    const y = vh - safeBottom - cardH;
    drawFantasyPanel(ctx, x, y, cardW, cardH, { radius: 16, border: 'rgba(232,184,102,0.65)' });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe29c';
    ctx.font = '800 17px sans-serif';
    ctx.fillText(`${map.postId}. ${map.postName}`, x + 16, y + 14);

    if (map.stars > 0) {
      for (let i = 0; i < 3; i++) {
        drawIcon(ctx, i < map.stars ? 'star' : 'star_empty', x + cardW - 64 + i * 20, y + 24, 16);
      }
    }
    ctx.fillStyle = '#a8bed8';
    ctx.font = '600 12px sans-serif';
    ctx.fillText(`首通奖励：${map.rewardText || '—'} · 共 ${map.nightCount} 夜`, x + 16, y + 40);

    const row1Y = y + 66;
    const thirdW = (cardW - 44) / 3;
    button(x + 14, row1Y, thirdW, 36, '配队', { fontSize: 13, onClick: map.onOpenPack });
    button(x + 22 + thirdW, row1Y, thirdW, 36, '补给', { fontSize: 13, disabled: !map.supplyOpen, onClick: map.onOpenSupply });
    button(x + 30 + thirdW * 2, row1Y, thirdW, 36, '挑战', { fontSize: 13, disabled: !map.challengeOpen, onClick: map.onStartChallenge });

    button(x + 14, y + 110, cardW - 28, 40, map.locked ? '先点亮前一据点' : '出征守夜', {
      variant: 'primary',
      disabled: map.locked,
      fontSize: 15,
      onClick: map.onStartPost,
    });
  }

  // ==========================================
  // 5. 通用弹窗层（暂停 / 图鉴 / 放弃 / 设置）
  // ==========================================
  function drawModal(modal) {
    ctx.fillStyle = 'rgba(5, 10, 18, 0.72)';
    ctx.fillRect(0, 0, vw, vh);

    const w = Math.min(344, vw - 32);
    const h = modal.kind === 'settings' ? 256 : 196;
    const x = (vw - w) / 2;
    const y = (vh - h) / 2;
    drawFantasyPanel(ctx, x, y, w, h, { radius: 16, border: '#e8b866', borderWidth: 1.8 });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffe399';
    ctx.font = '800 18px sans-serif';
    ctx.fillText(modal.title || '', vw / 2, y + 20);

    if (modal.kind === 'settings') {
      const r1y = y + 64;
      button(x + 20, r1y, w - 40, 42, `音效：${modal.soundOn ? '已开启' : '已关闭'}`, {
        icon: modal.soundOn ? 'sound_on' : 'sound_off',
        onClick: modal.onToggleSound,
      });
      button(x + 20, r1y + 52, w - 40, 42, `震动：${modal.hapticOn ? '已开启' : '已关闭'}`, {
        onClick: modal.onToggleHaptic,
      });
      button(x + 20, r1y + 104, w - 40, 40, '关闭', { variant: 'primary', onClick: modal.onClose });
      ctx.fillStyle = '#8fa4bf';
      ctx.font = '600 12px sans-serif';
      ctx.fillText(`微光守望 · 版本 ${modal.version || ''}`, vw / 2, y + h - 28);
      if (modal.onTapVersion) {
        hits.push({ x: x + 40, y: y + h - 38, w: w - 80, h: 32, onClick: modal.onTapVersion });
      }
      return;
    }

    ctx.fillStyle = '#d4e3f7';
    ctx.font = '500 14px sans-serif';
    ctx.textAlign = 'left';
    drawWrappedText(ctx, modal.body || '', x + 22, y + 60, w - 44, 22, 3);

    const by = y + h - 58;
    if (modal.backLabel) {
      const bw = (w - 44) / 2;
      button(x + 18, by, bw, 42, modal.backLabel, { variant: 'danger', onClick: modal.onBack });
      button(x + 26 + bw, by, bw, 42, modal.okLabel || '确定', { variant: 'primary', onClick: modal.onOk });
    } else {
      button(x + 18, by, w - 36, 42, modal.okLabel || '确定', { variant: 'primary', onClick: modal.onOk });
    }
  }

  // ==========================================
  // 每帧总绘制入口
  // ==========================================
  function render(dt, snapshot) {
    hits = [];
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    if (snapshot.mode === 'playing') {
      drawBattleHud(snapshot.battle);
    } else if (snapshot.mode === 'shop' && snapshot.shop) {
      drawShop(snapshot.shop);
    } else if (snapshot.mode === 'reward' && snapshot.reward) {
      drawReward(snapshot.reward);
    } else if (snapshot.mode === 'map' && snapshot.map && snapshot.useCanvasMap) {
      drawMapHud(snapshot.map);
    }

    // 浮空飘字（始终绘制在战场层之上、弹窗之下）
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.age += dt;
      if (p.age >= p.dur) { popups.splice(i, 1); continue; }
      const k = p.age / p.dur;
      const alpha = k < 0.18 ? k / 0.18 : 1 - (k - 0.18) / 0.82;
      const py = p.y - k * 42;
      const scale = k < 0.18 ? 0.78 + (k / 0.18) * 0.3 : 1.08 - (k - 0.18) * 0.12;
      const styles = {
        normal: { size: 15, color: '#9cf2ff' },
        headshot: { size: 20, color: '#ffd86b' },
        air: { size: 21, color: '#ff9e52' },
        elite: { size: 17, color: '#ff8a66' },
        weakspot: { size: 22, color: '#ffb142' },
        clang: { size: 14, color: '#cddae8' },
      };
      const st = styles[p.kind] || styles.normal;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(p.x, py);
      ctx.scale(scale, scale);
      ctx.font = `800 ${st.size}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(6, 12, 22, 0.88)';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = st.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }

    // 波次大横幅
    if (banner) {
      banner.age += dt;
      if (banner.age >= banner.dur) {
        banner = null;
      } else {
        const k = banner.age / banner.dur;
        const alpha = k < 0.15 ? k / 0.15 : k > 0.78 ? (1 - k) / 0.22 : 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        const bw = Math.min(310, vw - 44);
        const bx = (vw - bw) / 2;
        const by = vh * 0.22;
        drawFantasyPanel(ctx, bx, by, bw, banner.sub ? 66 : 48, { radius: 14, border: '#ffd275' });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff3d4';
        ctx.font = '800 18px sans-serif';
        ctx.fillText(banner.title, vw / 2, by + (banner.sub ? 24 : 24.5));
        if (banner.sub) {
          ctx.fillStyle = '#b4c9e4';
          ctx.font = '600 12px sans-serif';
          ctx.fillText(banner.sub, vw / 2, by + 48);
        }
        ctx.restore();
      }
    }

    // 顶层模态弹窗
    if (snapshot.modal) {
      drawModal(snapshot.modal);
    }

    ctx.restore();

    // 微信小游戏：将离屏 2D 画布通过正交层合成到主 WebGL Canvas
    if (isWeChat && compositeTex && renderer) {
      compositeTex.needsUpdate = true;
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(compositeScene, compositeCam);
      renderer.autoClear = prevAutoClear;
    }
  }

  function hitTest(x, y) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        return h;
      }
    }
    return null;
  }

  function handlePointerDown(x, y) {
    const h = hitTest(x, y);
    if (h) {
      dragState = { startX: x, startY: y, hit: h, moved: false };
      return true;
    }
    return false;
  }

  function handlePointerMove(x, y) {
    if (!dragState) return false;
    if (Math.hypot(x - dragState.startX, y - dragState.startY) > 10) {
      dragState.moved = true;
    }
    return true;
  }

  function handlePointerUp(x, y) {
    if (!dragState) return false;
    const st = dragState;
    dragState = null;
    if (!st.moved && st.hit) {
      st.hit.onClick();
    }
    return true;
  }

  return {
    canvas: uiCanvas,
    isWeChat,
    resize,
    setSafeInsets(top, bottom) { safeTop = Math.max(8, top); safeBottom = Math.max(12, bottom); },
    addPopup,
    clearPopups() { popups.length = 0; },
    showBanner,
    render,
    hitTest,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  };
}
