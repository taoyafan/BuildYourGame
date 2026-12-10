import {
  getFollowAnchor,
  getShareCapabilities,
  shareCard,
  postNoteWithImage,
  shareToComment,
  savePosterImage,
} from './xhs-bridge.js';
import { canClaimDailyNoteGift, canClaimFollowGift, doRecruit, ITEM_NAMES } from './expedition.js';
import { sound } from './audio.js';
import { triggerHaptic } from './xhs-bridge.js';
import { unlockAchievement } from './achievements.js';

function drawRoundRect(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.lineTo(x + w - rr, y);
  g.quadraticCurveTo(x + w, y, x + w, y + rr);
  g.lineTo(x + w, y + h - rr);
  g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  g.lineTo(x + rr, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - rr);
  g.lineTo(x, y + rr);
  g.quadraticCurveTo(x, y, x + rr, y);
  g.closePath();
}

/**
 * 离屏 Canvas 生成 3:4 竖版战绩海报（720×960），用于发笔记与评论区晒图
 */
export function renderSharePoster(payload = {}) {
  const w = 720;
  const h = 960;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');

  // 深蓝雪夜极光背景
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0a1628');
  bg.addColorStop(0.52, '#13243b');
  bg.addColorStop(1, '#09111d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // 顶部极光柔光
  const glow = g.createRadialGradient(w * 0.5, 190, 20, w * 0.5, 190, 340);
  glow.addColorStop(0, payload.accent === 'legendary' ? 'rgba(255,168,62,0.34)' : 'rgba(116,216,255,0.28)');
  glow.addColorStop(1, 'rgba(10,22,40,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, 540);

  // 零星雪点
  g.fillStyle = 'rgba(230,244,255,0.22)';
  for (let i = 0; i < 42; i++) {
    const sx = (i * 97 + 41) % w;
    const sy = (i * 151 + 29) % (h - 140);
    const sr = 1.5 + (i % 3) * 1.1;
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();
  }

  // 外边框
  g.strokeStyle = payload.accent === 'legendary' ? 'rgba(255,178,76,0.45)' : 'rgba(130,214,255,0.32)';
  g.lineWidth = 3;
  g.strokeRect(28, 28, w - 56, h - 56);

  // 顶部微光标枪徽章
  g.save();
  g.translate(w / 2, 130);
  g.fillStyle = payload.accent === 'legendary' ? 'rgba(255,168,62,0.16)' : 'rgba(110,212,255,0.14)';
  g.beginPath();
  g.arc(0, 0, 56, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = payload.accent === 'legendary' ? '#ffb64f' : '#80dcff';
  g.lineWidth = 3;
  g.stroke();
  g.strokeStyle = '#fff3d6';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-26, 26);
  g.lineTo(22, -22);
  g.stroke();
  g.fillStyle = payload.accent === 'legendary' ? '#ffcb6b' : '#9ee8ff';
  g.beginPath();
  g.moveTo(32, -32);
  g.lineTo(10, -24);
  g.lineTo(24, -10);
  g.closePath();
  g.fill();
  g.restore();

  // 品牌抬头
  g.textAlign = 'center';
  g.fillStyle = '#a8c6df';
  g.font = '700 24px "PingFang SC","Microsoft YaHei",sans-serif';
  g.fillText('微光守望 · EMBER WATCH', w / 2, 224);

  // 场景标签胶囊
  const badge = payload.badge || '守夜战绩';
  g.font = '700 22px "PingFang SC","Microsoft YaHei",sans-serif';
  const bw = Math.max(168, g.measureText(badge).width + 52);
  g.fillStyle = payload.accent === 'legendary' ? 'rgba(255,168,62,0.22)' : 'rgba(102,208,255,0.18)';
  drawRoundRect(g, w / 2 - bw / 2, 248, bw, 42, 21);
  g.fill();
  g.fillStyle = payload.accent === 'legendary' ? '#ffd082' : '#9ee8ff';
  g.fillText(badge, w / 2, 277);

  // 主标题
  g.fillStyle = '#ffffff';
  g.font = '800 50px "PingFang SC","Microsoft YaHei",sans-serif';
  g.fillText(payload.headline || '守住霜夜前线', w / 2, 368);

  // 副标题 / 星级
  if (payload.subline) {
    g.fillStyle = payload.accent === 'legendary' ? '#ffcf78' : '#ffd574';
    g.font = '700 30px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(payload.subline, w / 2, 424);
  }

  // 数据卡片区
  const stats = Array.isArray(payload.stats) && payload.stats.length
    ? payload.stats.slice(0, 3)
    : [{ label: '当前进度', value: '雪原前线' }];
  const gap = 20;
  const cardW = Math.floor((w - 112 - gap * (stats.length - 1)) / stats.length);
  const startX = Math.floor((w - (cardW * stats.length + gap * (stats.length - 1))) / 2);
  const cardY = 486;
  const cardH = 188;
  stats.forEach((st, idx) => {
    const x = startX + idx * (cardW + gap);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    drawRoundRect(g, x, cardY, cardW, cardH, 22);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 2;
    g.stroke();

    g.fillStyle = '#9bb5cc';
    g.font = '600 22px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(st.label, x + cardW / 2, cardY + 62);

    g.fillStyle = '#ffdf92';
    g.font = '800 44px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(String(st.value), x + cardW / 2, cardY + 132);
  });

  // 挑衅/分享口号
  g.fillStyle = '#dcebfa';
  g.font = '700 28px "PingFang SC","Microsoft YaHei",sans-serif';
  g.fillText(payload.tagline || '抛物线投矛守雪夜，你能守住几关？', w / 2, 766);

  // 底栏
  g.fillStyle = 'rgba(255,255,255,0.05)';
  g.fillRect(28, h - 132, w - 56, 104);
  g.fillStyle = '#92adc6';
  g.font = '600 22px "PingFang SC","Microsoft YaHei",sans-serif';
  g.fillText('小红书搜索「微光守望」即可开玩', w / 2, h - 72);

  return c.toDataURL('image/png');
}

function ensureShareModalDom() {
  let modal = document.getElementById('share-modal');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'share-modal';
  modal.className = 'social-modal hidden';
  modal.innerHTML = `
    <div class="social-card">
      <div class="social-head">
        <strong id="share-modal-title">分享战绩</strong>
        <button type="button" class="close-btn" id="share-modal-close">×</button>
      </div>
      <div class="share-bonus-bar hidden" id="share-bonus-bar"></div>
      <div class="share-poster-wrap">
        <img id="share-poster-img" alt="战绩海报预览" />
      </div>
      <div class="share-actions">
        <button type="button" class="share-act primary" id="share-act-note">
          <span class="sa-title">发笔记炫耀</span>
          <span class="sa-sub" id="share-note-sub">晒战绩图</span>
        </button>
        <button type="button" class="share-act" id="share-act-card">
          <span class="sa-title">发给好友</span>
          <span class="sa-sub">点卡片即玩</span>
        </button>
        <button type="button" class="share-act" id="share-act-comment">
          <span class="sa-title">晒到评论区</span>
          <span class="sa-sub">带图去 PK</span>
        </button>
      </div>
      <button type="button" class="share-save-link hidden" id="share-act-save">保存战绩海报到相册</button>
      <div class="share-confirm-box hidden" id="share-confirm-box">
        <div class="follow-gift-title">笔记发布完成？</div>
        <p class="follow-gift-desc">发布后点击下方按钮，立即观看 10 连抽开奖动画。</p>
        <div class="follow-gift-actions">
          <button type="button" class="follow-claim-btn" id="share-confirm-claim">我已发布笔记，开启 10 连抽</button>
          <button type="button" class="follow-close-btn" id="share-confirm-cancel">暂不分享</button>
        </div>
      </div>
      <p class="social-status" id="share-status"></p>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });
  modal.querySelector('#share-modal-close').addEventListener('click', () => {
    modal.classList.add('hidden');
  });
  return modal;
}

export async function openShareModal(payload, { profile, onNoteReward } = {}) {
  const modal = ensureShareModalDom();
  const dataUrl = renderSharePoster(payload);
  const img = modal.querySelector('#share-poster-img');
  const titleEl = modal.querySelector('#share-modal-title');
  const bonusEl = modal.querySelector('#share-bonus-bar');
  const noteSub = modal.querySelector('#share-note-sub');
  const statusEl = modal.querySelector('#share-status');
  const btnNote = modal.querySelector('#share-act-note');
  const btnCard = modal.querySelector('#share-act-card');
  const btnComment = modal.querySelector('#share-act-comment');
  const btnSave = modal.querySelector('#share-act-save');
  const actionsWrap = modal.querySelector('.share-actions');
  const confirmBox = modal.querySelector('#share-confirm-box');
  const btnConfirmClaim = modal.querySelector('#share-confirm-claim');
  const btnConfirmCancel = modal.querySelector('#share-confirm-cancel');

  img.src = dataUrl;
  titleEl.textContent = payload.modalTitle || '分享守夜战绩';
  statusEl.textContent = '';
  actionsWrap.classList.remove('hidden');
  confirmBox.classList.add('hidden');
  let noteConfirmTimer = null;
  const clearNoteConfirmTimer = () => {
    if (noteConfirmTimer) { clearInterval(noteConfirmTimer); noteConfirmTimer = null; }
  };

  const hasNoteGift = profile ? canClaimDailyNoteGift(profile) : false;
  bonusEl.classList.toggle('hidden', !hasNoteGift);
  bonusEl.textContent = hasNoteGift ? '🎁 今日首次发战绩笔记，立领 10 连抽！' : '';
  noteSub.textContent = hasNoteGift ? '今日送 10 连抽' : '发小红书笔记';

  const caps = await getShareCapabilities();
  const inXhs = caps.note || caps.card || caps.comment;
  // 容器内按真实能力显隐；非容器预览时保留三按钮以便自测并提示需在小红书打开
  btnNote.hidden = inXhs && !caps.note;
  btnCard.hidden = inXhs && !caps.card;
  btnComment.hidden = inXhs && !caps.comment;
  btnSave.classList.toggle('hidden', !caps.album);

  btnConfirmCancel.onclick = () => {
    clearNoteConfirmTimer();
    confirmBox.classList.add('hidden');
    actionsWrap.classList.remove('hidden');
    modal.classList.add('hidden');
  };

  btnNote.onclick = async () => {
    statusEl.textContent = '正在拉起笔记发布页…';
    const res = await postNoteWithImage({
      title: payload.noteTitle || '微光守望守夜战绩',
      content: payload.noteContent || '抛物线投矛守雪夜，你也来试试能守住几关！ #微光守望',
      dataUrl,
    });
    if (res.ok) {
      if (profile && canClaimDailyNoteGift(profile) && typeof onNoteReward === 'function') {
        statusEl.textContent = '';
        actionsWrap.classList.add('hidden');
        confirmBox.classList.remove('hidden');
        clearNoteConfirmTimer();
        let remain = 2;
        btnConfirmClaim.disabled = true;
        btnConfirmClaim.textContent = `确认发布状态（${remain}s）`;
        const unlockConfirm = () => {
          clearNoteConfirmTimer();
          btnConfirmClaim.disabled = false;
          btnConfirmClaim.textContent = '我已发布笔记，开启 10 连抽';
        };
        noteConfirmTimer = setInterval(() => {
          remain--;
          if (remain <= 0) unlockConfirm();
          else btnConfirmClaim.textContent = `确认发布状态（${remain}s）`;
        }, 1000);
        btnConfirmClaim.onclick = () => {
          if (btnConfirmClaim.disabled) return;
          clearNoteConfirmTimer();
          modal.classList.add('hidden');
          onNoteReward();
        };
      } else {
        modal.classList.add('hidden');
      }
    } else if (res.reason === 'unsupported') {
      statusEl.textContent = '请在小红书 App 内打开以发布战绩笔记。';
    } else {
      statusEl.textContent = '未完成笔记发布，可稍后重试。';
    }
  };

  btnCard.onclick = async () => {
    statusEl.textContent = '正在拉起分享面板…';
    const res = await shareCard();
    if (res.ok) {
      statusEl.textContent = '已拉起分享，快邀好友一起守夜！';
    } else if (res.reason === 'unsupported') {
      statusEl.textContent = '请在小红书 App（9.53+）全屏模式中分享给好友。';
    } else if (res.errCode === 15503) {
      statusEl.textContent = '今日分享次数已达上限，明天再来吧。';
    } else {
      statusEl.textContent = '暂时无法拉起好友分享（模拟器不支持，请真机体验）。';
    }
  };

  btnComment.onclick = async () => {
    statusEl.textContent = '正在前往评论区…';
    const res = await shareToComment({
      content: payload.commentText || payload.noteContent || '快来微光守望和我比拼守夜战绩！',
      dataUrl,
      snapshotInfo: payload.snapshotInfo || null,
    });
    if (res.ok) {
      modal.classList.add('hidden');
    } else if (res.reason === 'unsupported') {
      statusEl.textContent = '请在小红书 App（9.49+）中晒战绩到评论区。';
    } else {
      statusEl.textContent = '暂时无法唤起评论区，请稍后重试。';
    }
  };

  btnSave.onclick = async () => {
    const res = await savePosterImage(dataUrl);
    statusEl.textContent = res.ok ? '战绩海报已保存到系统相册！' : '保存失败，请检查相册权限。';
  };

  modal.classList.remove('hidden');
}

function ensureFollowModalDom() {
  let modal = document.getElementById('follow-modal');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'follow-modal';
  modal.className = 'follow-overlay hidden';
  modal.innerHTML = `
    <div class="follow-ring hidden" id="follow-ring"></div>
    <div class="follow-arrow-box" id="follow-arrow-box">
      <div class="follow-arrow-up" id="follow-arrow-up">▲</div>
      <div class="follow-arrow-title" id="follow-arrow-title"></div>
      <div class="follow-arrow-desc" id="follow-arrow-desc"></div>
    </div>
    <div class="follow-gift-card" id="follow-gift-card">
      <div class="follow-gift-title" id="follow-gift-title"></div>
      <p class="follow-gift-desc" id="follow-gift-desc"></p>
      <div class="follow-gift-actions">
        <button type="button" class="follow-claim-btn" id="follow-claim-btn"></button>
        <button type="button" class="follow-close-btn" id="follow-close-btn">关闭</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  return modal;
}

let followTimer = null;

export function openFollowGuide({ profile, onClaimGift } = {}) {
  const modal = ensureFollowModalDom();
  if (followTimer) { clearInterval(followTimer); followTimer = null; }

  const ring = modal.querySelector('#follow-ring');
  const box = modal.querySelector('#follow-arrow-box');
  const arrowUp = modal.querySelector('#follow-arrow-up');
  const titleEl = modal.querySelector('#follow-arrow-title');
  const descEl = modal.querySelector('#follow-arrow-desc');
  const giftTitle = modal.querySelector('#follow-gift-title');
  const giftDesc = modal.querySelector('#follow-gift-desc');
  const claimBtn = modal.querySelector('#follow-claim-btn');
  const closeBtn = modal.querySelector('#follow-close-btn');

  const anchor = getFollowAnchor();
  if (anchor.rect && anchor.rect.width > 0 && anchor.rect.height > 0) {
    const r = anchor.rect;
    // 胶囊容器的「···」位于左半边；老容器直接高亮作者头像
    const targetLeft = anchor.mode === 'capsule' ? r.left : r.left;
    const targetWidth = anchor.mode === 'capsule' ? Math.max(36, r.width * 0.5) : r.width;
    const cx = targetLeft + targetWidth * 0.5;
    ring.style.left = `${Math.max(4, targetLeft - 4)}px`;
    ring.style.top = `${Math.max(4, r.top - 4)}px`;
    ring.style.width = `${targetWidth + 8}px`;
    ring.style.height = `${r.height + 8}px`;
    ring.classList.remove('hidden');

    const boxW = Math.min(280, window.innerWidth - 28);
    const boxLeft = Math.max(14, Math.min(window.innerWidth - boxW - 14, cx - boxW * 0.65));
    box.style.left = `${boxLeft}px`;
    box.style.right = 'auto';
    box.style.top = `${r.bottom + 14}px`;
    box.style.width = `${boxW}px`;
    box.style.transform = 'none';
    arrowUp.style.display = 'block';
    arrowUp.style.left = `${Math.max(18, Math.min(boxW - 26, cx - boxLeft - 8))}px`;

    titleEl.textContent = anchor.mode === 'capsule' ? '点击上方「···」关注作者' : '点击上方作者头像关注';
    descEl.textContent = anchor.mode === 'capsule'
      ? '在展开菜单中点作者旁的「关注」，第一时间收到新据点与新同伴更新！'
      : '点右上角人物图标即可关注作者，第一时间收到新据点与更新！';
  } else {
    ring.classList.add('hidden');
    box.style.left = '50%';
    box.style.right = 'auto';
    box.style.top = 'calc(var(--content-top, 18px) + 12px)';
    box.style.width = 'min(300px, calc(100vw - 28px))';
    box.style.transform = 'translateX(-50%)';
    arrowUp.style.display = 'none';
    titleEl.textContent = '点右上角「···」关注作者';
    descEl.textContent = '在右上角更多菜单（或旧版人物图标）中关注作者，新据点与新同伴更新不错过！';
  }

  const canClaim = profile ? canClaimFollowGift(profile) : false;
  if (canClaim) {
    giftTitle.textContent = '🎁 守夜人粉丝礼 · 免费 10 连抽';
    giftDesc.textContent = '关注作者后即可领取一次性 10 连抽。';
    claimBtn.hidden = false;
    let remain = 2;
    claimBtn.disabled = true;
    claimBtn.textContent = `请先点上方关注（${remain}s）`;
    followTimer = setInterval(() => {
      remain--;
      if (remain <= 0) {
        clearInterval(followTimer);
        followTimer = null;
        claimBtn.disabled = false;
        claimBtn.textContent = '我已关注，领取 10 连抽';
      } else {
        claimBtn.textContent = `请先点上方关注（${remain}s）`;
      }
    }, 1000);
    claimBtn.onclick = () => {
      if (claimBtn.disabled) return;
      modal.classList.add('hidden');
      if (typeof onClaimGift === 'function') onClaimGift();
    };
  } else {
    giftTitle.textContent = '感谢关注微光守望';
    giftDesc.textContent = '你已领取过守夜人粉丝礼，后续新据点与活动将第一时间同步。';
    claimBtn.hidden = true;
  }

  const close = () => {
    if (followTimer) { clearInterval(followTimer); followTimer = null; }
    modal.classList.add('hidden');
  };
  closeBtn.onclick = close;
  modal.onclick = (e) => {
    if (e.target === modal) close();
  };

  modal.classList.remove('hidden');
}

let bonusTenRaf = null;

/**
 * 在结算页 / 排行榜 / 沙盘等任意页面直接弹出 10 连抽浮层（带完整聚能与爆光动画，轻点可跳过），关闭后留在原页面
 */
export function openBonusTenPullModal(profile, mode, insigniaFn, onClosed) {
  const res = doRecruit(profile, mode);
  if (!res) return false;
  unlockAchievement('first_recruit');
  const hasLegend = res.newItems && res.newItems.length > 0;
  sound.unlock();

  let modal = document.getElementById('bonus-ten-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'bonus-ten-modal';
    modal.className = 'social-modal hidden';
    modal.innerHTML = `
      <div class="social-card">
        <div class="social-head">
          <strong id="bonus-ten-title">10 连抽开启中…</strong>
          <button type="button" class="close-btn" id="bonus-ten-close">×</button>
        </div>
        <div class="gacha-stage" id="bonus-ten-stage">
          <canvas width="240" height="96" class="gacha-fx" id="bonus-ten-fx" aria-hidden="true"></canvas>
          <div class="recruit-seal" id="bonus-ten-seal"></div>
        </div>
        <div class="gacha-ten-grid hidden" id="bonus-ten-grid"></div>
        <p class="social-status" id="bonus-ten-summary"></p>
        <div class="follow-gift-actions" style="margin-top:10px;">
          <button type="button" class="follow-claim-btn" id="bonus-ten-ok">收下奖励</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  if (bonusTenRaf !== null) { cancelAnimationFrame(bonusTenRaf); bonusTenRaf = null; }

  const titleEl = modal.querySelector('#bonus-ten-title');
  const stage = modal.querySelector('#bonus-ten-stage');
  const fxCanvas = modal.querySelector('#bonus-ten-fx');
  const seal = modal.querySelector('#bonus-ten-seal');
  const grid = modal.querySelector('#bonus-ten-grid');
  const summaryEl = modal.querySelector('#bonus-ten-summary');
  const okBtn = modal.querySelector('#bonus-ten-ok');

  grid.textContent = '';
  grid.classList.add('hidden');
  stage.classList.remove('compact');
  seal.textContent = '';
  seal.classList.remove('gacha-reveal', 'gacha-legendary');
  seal.classList.add('gacha-charge');
  if (typeof insigniaFn === 'function') insigniaFn(seal, 'coin', '金币');
  titleEl.textContent = '10 连抽开启中…';
  summaryEl.textContent = '轻点可跳过动画';
  okBtn.hidden = true;

  for (const item of res.results) {
    const cell = document.createElement('div');
    cell.className = 'ten-cell' + (item.type === 'item' ? ' legendary' : '');
    const ic = document.createElement('span');
    ic.className = 'ten-ic';
    if (typeof insigniaFn === 'function') {
      if (item.type === 'item') insigniaFn(ic, item.id);
      else insigniaFn(ic, 'coin', '金币');
    }
    const sm = document.createElement('small');
    sm.textContent = item.type === 'item' ? ITEM_NAMES[item.id].replace('蓝图', '') : '+' + item.amount;
    cell.appendChild(ic);
    cell.appendChild(sm);
    grid.appendChild(cell);
  }

  const ctx = fxCanvas.getContext('2d');
  const cx = 120, cy = 48;
  const particles = Array.from({ length: hasLegend ? 52 : 38 }, () => {
    const ang = Math.random() * Math.PI * 2;
    const dist = 46 + Math.random() * 64;
    return {
      ang, dist,
      speed: 0.9 + Math.random() * 1.4,
      size: 2 + Math.random() * 2.5,
      color: hasLegend ? (Math.random() < 0.55 ? '#ffaa38' : '#fff0b3') : (Math.random() < 0.6 ? '#ffd87a' : '#fff4cc'),
    };
  });

  let revealed = false;
  let finished = false;
  const start = performance.now();
  sound.playGachaCharge();
  triggerHaptic('light');

  const showResultGrid = () => {
    seal.classList.remove('gacha-charge');
    stage.classList.add('compact');
    grid.classList.remove('hidden');
    titleEl.textContent = hasLegend
      ? `★ 10 连抽出货 · ${res.newItems.map((id) => ITEM_NAMES[id]).join('、')} ★`
      : '10 连抽完成';
    summaryEl.textContent = hasLegend
      ? `同时获得 +${res.totalGold} 金币，传说物品已自动收入配队！`
      : `共获 +${res.totalGold} 金币`;
    okBtn.hidden = false;
  };

  const finishAnim = () => {
    if (finished) return;
    finished = true;
    if (bonusTenRaf !== null) { cancelAnimationFrame(bonusTenRaf); bonusTenRaf = null; }
    stage.onclick = null;
    ctx.clearRect(0, 0, 240, 96);
    if (!revealed) {
      revealed = true;
      sound.playGachaReveal(hasLegend);
      triggerHaptic(hasLegend ? 'heavy' : 'medium');
    }
    showResultGrid();
  };
  stage.onclick = finishAnim;

  const tick = (now) => {
    if (finished) return;
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, 240, 96);
    if (t < 0.65) {
      const k = t / 0.65;
      for (const pt of particles) {
        const r = pt.dist * (1 - k * 0.82);
        const a = pt.ang + k * 2.6 * pt.speed;
        ctx.globalAlpha = 0.25 + k * 0.75;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, pt.size * (0.7 + k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.2 + k * 0.5;
      ctx.strokeStyle = hasLegend ? '#ff9d2e' : '#ffd87a';
      ctx.lineWidth = 2 + k * 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 40 - k * 8, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      if (!revealed) {
        revealed = true;
        sound.playGachaReveal(hasLegend);
        triggerHaptic(hasLegend ? 'heavy' : 'medium');
        showResultGrid();
      }
      const b = Math.min(1, (t - 0.65) / 0.65);
      if (b < 0.85) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(b * 0.7);
        ctx.globalAlpha = (1 - b / 0.85) * (hasLegend ? 0.55 : 0.32);
        ctx.fillStyle = hasLegend ? '#ffaa38' : '#ffd87a';
        for (let i = 0; i < 10; i++) {
          ctx.rotate((Math.PI * 2) / 10);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-7, -110);
          ctx.lineTo(7, -110);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      if (b >= 1) { finishAnim(); return; }
    }
    ctx.globalAlpha = 1;
    bonusTenRaf = requestAnimationFrame(tick);
  };
  bonusTenRaf = requestAnimationFrame(tick);

  const close = () => {
    finishAnim();
    modal.classList.add('hidden');
    if (typeof onClosed === 'function') onClosed();
  };
  modal.querySelector('#bonus-ten-close').onclick = close;
  okBtn.onclick = close;
  modal.onclick = (e) => { if (e.target === modal && finished) close(); };
  modal.classList.remove('hidden');
  return true;
}
