import {
  getFollowAnchor,
  getKnownShareCapabilities,
  getShareCapabilities,
  shareWithFriends,
  postNoteWithImage,
  shareToComment,
  preparePosterAlbumSave,
  hasFollowFeature,
} from './platform.js';
import { canClaimDailyNoteGift, canClaimFollowGift, doRecruit, ITEM_NAMES } from './expedition.js';
import { startRecruitReveal } from './recruit-effects.js';
import { unlockAchievement } from './achievements.js';
import { renderSharePoster } from './share-poster.js';

export function createXiaohongshuShareAdapter() {
  if (!hasFollowFeature()) return null;

  const supported = caps => caps.note || caps.card || caps.comment || caps.album;
  const noteRewardAvailable = (caps, profile, onReward) =>
    caps.note && typeof onReward === 'function' && canClaimDailyNoteGift(profile);

  function open({ story, context: { profile, onReward }, onFailure }) {
    const content = story();
    return openShareModal({
      ...content,
      noteTitle: content.shareTitle,
      noteContent: `${content.description}\n${content.question}\n\n#微光守望`,
      commentText: content.description,
    }, { profile, onNoteReward: onReward && (() => onReward('note10')), onFailure });
  }

  return {
    async discover() {
      const wasSupported = supported(getKnownShareCapabilities());
      return !wasSupported && supported(await getShareCapabilities());
    },
    action(request) {
      const caps = getKnownShareCapabilities();
      if (!supported(caps)) return null;
      const { scene, title, context: { profile, result, onReward } } = request;
      return {
        icon: 'share',
        title: scene === 'battle' && !result.won && !result.daily ? '邀好友来守' : title,
        status: scene === 'battle' && profile.cleared >= 5 && noteRewardAvailable(caps, profile, onReward)
          ? '发笔记领 10 连抽' : '',
        run: () => open(request),
      };
    },
    rewardAction(request) {
      const { scene, context: { profile, onReward } } = request;
      if (scene !== 'progress' || !noteRewardAvailable(getKnownShareCapabilities(), profile, onReward)) return null;
      return { icon: 'share', title: '📝 发笔记领 10 连抽', run: () => open(request) };
    },
  };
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
      <p class="social-status" id="share-reward-progress" hidden></p>
      <div class="share-actions">
        <button type="button" class="share-act primary" id="share-act-note">
          <span class="sa-title">发笔记</span>
          <span class="sa-sub" id="share-note-sub">晒战绩图</span>
        </button>
        <button type="button" class="share-act" id="share-act-card">
          <span class="sa-title">邀好友</span>
          <span class="sa-sub">游戏卡片</span>
        </button>
        <button type="button" class="share-act" id="share-act-reward" hidden>
          <span class="sa-title">分享领 10 连抽</span>
          <span class="sa-sub">成功分享后领取</span>
        </button>
        <button type="button" class="share-act" id="share-act-comment">
          <span class="sa-title">发评论</span>
          <span class="sa-sub">带图评论</span>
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

// Host-neutral poster panel: each platform supplies only the actions it can do.
export async function openSharePoster(payload, { footer, share, reward, save, onClose } = {}) {
  const dataUrl = await renderSharePoster(payload, { footer });
  const modal = ensureShareModalDom();
  const el = id => modal.querySelector('#' + id);
  const status = el('share-status');
  const close = () => {
    onClose?.();
    modal.classList.add('hidden');
  };
  el('share-modal-close').onclick = close;
  modal.onclick = event => { if (event.target === modal) close(); };
  el('share-modal-title').textContent = payload.modalTitle;
  el('share-poster-img').src = dataUrl;
  const bonus = el('share-bonus-bar');
  bonus.classList.toggle('hidden', !reward);
  bonus.textContent = reward ? '点「分享领 10 连抽」，TapTap 确认成功后自动开奖' : '';
  el('share-confirm-box').classList.add('hidden');
  el('share-act-note').hidden = true;
  el('share-act-comment').hidden = true;
  const card = el('share-act-card');
  const rewardButton = el('share-act-reward');
  const rewardDetail = rewardButton.querySelector('.sa-sub');
  const progress = el('share-reward-progress');
  const showProgress = (message, detail = '成功分享后领取') => {
    progress.hidden = !message;
    progress.textContent = message;
    rewardDetail.textContent = detail;
  };
  card.hidden = !share;
  card.querySelector('.sa-title').textContent = reward ? '仅分享' : '邀好友';
  card.querySelector('.sa-sub').textContent = reward ? '不领取 10 连抽' : '游戏卡片';
  card.onclick = share ? () => {
    if (reward) showProgress('「仅分享」不领 10 连抽');
    share();
  } : null;
  const currentPoster = () => rewardButton.onclick === runReward && !modal.classList.contains('hidden');
  const runReward = () => reward({
    afterGrant: () => { if (currentPoster()) close(); },
    feedback: (message, detail) => { if (currentPoster()) showProgress(message, detail); },
  });
  showProgress('');
  rewardButton.hidden = !reward;
  rewardButton.onclick = reward ? runReward : null;
  const saveButton = el('share-act-save');
  saveButton.classList.toggle('hidden', !save);
  saveButton.onclick = save ? async () => {
    status.textContent = '正在保存海报…';
    status.textContent = await save(dataUrl) ? '海报已保存到相册' : '没能保存海报，请检查相册权限';
  } : null;
  status.textContent = '';
  el('share-act-card').closest('.share-actions').classList.remove('hidden');
  modal.classList.remove('hidden');
}

async function openShareModal(payload, { profile, onNoteReward, onFailure } = {}) {
  const [dataUrl, caps] = await Promise.all([renderSharePoster(payload), getShareCapabilities()]);
  if (!Object.values(caps).some(Boolean)) {
    onFailure?.();
    return;
  }
  const modal = ensureShareModalDom();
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

  const hasNoteGift = caps.note && typeof onNoteReward === 'function' && canClaimDailyNoteGift(profile);
  bonusEl.classList.toggle('hidden', !hasNoteGift);
  bonusEl.textContent = hasNoteGift ? '今日首次发布战绩笔记，可领 10 连抽' : '';
  noteSub.textContent = hasNoteGift ? '送十连抽' : '图文笔记';

  modal.querySelector('#share-modal-close').onclick = null;
  modal.onclick = null;
  modal.querySelector('#share-act-reward').hidden = true;
  modal.querySelector('#share-act-reward').onclick = null;
  modal.querySelector('#share-reward-progress').hidden = true;
  btnNote.hidden = !caps.note;
  btnCard.querySelector('.sa-title').textContent = '邀好友';
  btnCard.querySelector('.sa-sub').textContent = '游戏卡片';
  btnCard.hidden = !caps.card;
  btnComment.hidden = !caps.comment;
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
      title: payload.noteTitle,
      content: payload.noteContent,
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
    statusEl.textContent = '正在打开分享面板…';
    const res = await shareWithFriends();
    if (res.ok) {
      statusEl.textContent = '';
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
      content: payload.commentText,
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
    const prep = await preparePosterAlbumSave(dataUrl);
    if (!prep || !prep.miniTool) {
      statusEl.textContent = '保存失败，请检查相册权限。';
      return;
    }
    try {
      await prep.miniTool.saveImageToPhotosAlbum({ filePath: prep.filePath });
      statusEl.textContent = '战绩海报已保存到系统相册！';
    } catch {
      statusEl.textContent = '保存失败，请检查相册权限。';
    }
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
    <div class="follow-arrow-box" id="follow-arrow-box">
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

  const titleEl = modal.querySelector('#follow-arrow-title');
  const descEl = modal.querySelector('#follow-arrow-desc');
  const giftTitle = modal.querySelector('#follow-gift-title');
  const giftDesc = modal.querySelector('#follow-gift-desc');
  const claimBtn = modal.querySelector('#follow-claim-btn');
  const closeBtn = modal.querySelector('#follow-close-btn');

  const anchor = getFollowAnchor();
  modal.dataset.anchorMode = anchor.mode;
  if (anchor.rect && anchor.rect.width > 0 && anchor.rect.height > 0) {
    titleEl.textContent = anchor.mode === 'capsule' ? '点右上角「···」关注作者' : '点右上角作者头像关注';
    descEl.textContent = anchor.mode === 'capsule'
      ? '在展开菜单中点作者旁的「关注」，第一时间收到新据点与新同伴更新！'
      : '点右上角人物图标即可关注作者，第一时间收到新据点与更新！';
  } else {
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
    giftDesc.textContent = profile?.followGiftClaimed ? '已领取粉丝礼，后续新据点与活动将第一时间同步。' : '新据点、新同伴和活动消息将第一时间同步。';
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

let bonusReveal = null;

/**
 * 在结算页 / 排行榜 / 沙盘等任意页面直接弹出 10 连抽浮层（带完整聚能与爆光动画，轻点可跳过），关闭后留在原页面
 */
export function openBonusTenPullModal(profile, mode, insigniaFn, onClosed) {
  const res = doRecruit(profile, mode);
  if (!res) return false;
  unlockAchievement('first_recruit');
  const hasLegend = res.newItems && res.newItems.length > 0;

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

  bonusReveal?.cancel();

  const titleEl = modal.querySelector('#bonus-ten-title');
  const stage = modal.querySelector('#bonus-ten-stage');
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

  bonusReveal = startRecruitReveal(stage, res, showResultGrid);

  const close = () => {
    bonusReveal.finish();
    modal.classList.add('hidden');
    if (typeof onClosed === 'function') onClosed();
  };
  modal.querySelector('#bonus-ten-close').onclick = close;
  okBtn.onclick = close;
  modal.onclick = (e) => { if (e.target === modal && !stage.recruitFx) close(); };
  modal.classList.remove('hidden');
  return true;
}
