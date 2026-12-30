// 主交互控制、iOS 防长按选区三层防护、三阶段 UI 同步与相册保存手势直调
(function initApp() {
  var canvas = document.getElementById('canvas');
  var bootFallback = document.getElementById('bootFallback');
  var btnSound = document.getElementById('btnSound');
  const title = document.getElementById('title');
  const subtitle = document.getElementById('subtitle');
  const playPanel = document.getElementById('playPanel');
  const resultPanel = document.getElementById('resultPanel');
  const press = document.getElementById('press');
  const fill = document.getElementById('fill');
  const hint = document.getElementById('hintText');
  const guide = document.getElementById('guide');
  var btnPostNote = document.getElementById('btnPostNote');
  var btnComment = document.getElementById('btnComment');
  var btnSave = document.getElementById('btnSave');
  var btnAgain = document.getElementById('btnAgain');
  var btnWish = document.getElementById('btnWish');
  var btnFeedback = document.getElementById('btnFeedback');

  var feedbackModal = document.getElementById('feedbackModal');
  var modalTitle = document.getElementById('modalTitle');
  var modalTags = document.getElementById('modalTags');
  var modalInput = document.getElementById('modalInput');
  var btnModalClose = document.getElementById('btnModalClose');
  var btnModalSend = document.getElementById('btnModalSend');
  var toastEl = document.getElementById('toast');

  var toastTimer = 0;
  var modalMode = 'wish';
  var busyAction = false;

  function showToast(msg) {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.hidden = true; }, 2200);
  }

  function blockSelection(e) {
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    e.preventDefault();
  }
  document.addEventListener('selectstart', blockSelection);
  document.addEventListener('contextmenu', blockSelection);
  document.addEventListener('gesturestart', blockSelection);

  const byId = id => document.getElementById(id);
  const bookKey = 'durian-album-' + IS_RELEASE;
  const pollKey = 'durian-poll-' + IS_RELEASE;
  let found = [];
  try { found = DurianEngine.results.filter(r => JSON.parse(localStorage.getItem(bookKey) || '[]').includes(r.id)).map(r => r.id); } catch (err) {}

  function refreshAlbumUI() {
    const rk = DurianEngine.rank(found.length);
    byId('collection').textContent = '我的图鉴  ' + found.length + ' / ' + DurianEngine.results.length;
    byId('rankInfo').textContent = '称号：' + rk.title + (rk.bonusPct ? (' · 永久卖价 +' + rk.bonusPct + '%') : ' · 集齐 4 种享永久卖价 +15%');
    byId('btnVipFollow').disabled = !!wallet.vip;
    byId('btnVipFollow').textContent = wallet.vip ? '✓ 已开启极光/黑金顶级货源' : '关注作者 · 永久开极光/黑金双层脆';
    byId('gift').disabled = !!wallet.berry;
    byId('gift').textContent = wallet.berry ? '✓ 已领碎钻蓝莓釉（免费果可用）' : '赞评本篇笔记 · 领碎钻蓝莓釉';
  }

  byId('book').onclick = () => {
    release();
    refreshAlbumUI();
    const entries = byId('entries');
    entries.textContent = '';
    for (const r of DurianEngine.results) {
      const seen = found.includes(r.id);
      const item = document.createElement('div');
      const icon = document.createElement('canvas');
      icon.width = icon.height = 160;
      DurianEngine.thumbnail(icon, r);
      if (!seen) icon.className = 'locked';
      item.appendChild(icon);
      item.appendChild(document.createTextNode(seen ? r.title : '？'));
      entries.appendChild(item);
    }
    byId('album').hidden = false;
  };
  byId('closeBook').onclick = () => { byId('album').hidden = true; };
  let engine;
  let phase;
  function updateUI(st, pct) {
    if (phase !== st.phase) {
      phase = st.phase;
      const revealed = phase === 'revealed';
      playPanel.hidden = revealed;
      resultPanel.hidden = !revealed;
      title.className = revealed ? 'reward' : '';
      title.textContent = '';
      const label = revealed ? st.outcome.title : '脆皮捏捏';
      for (const letter of label) {
        const span = document.createElement('span');
        span.textContent = letter;
        title.appendChild(span);
      }
      subtitle.textContent = revealed ? st.outcome.desc : '开榴莲 · ' + st.flavor.name;
      guide.textContent = phase === 'crack' ? '单手戳揉，或双指往中间捏碎！' : '双指往中间一捏，把果肉挤出来！';
      if (revealed) {
        const out = st.outcome;
        const canDouble = !out.doubled && out.value > 0 && wallet.sold !== out.serial;
        btnComment.textContent = canDouble ? '晒评拍卖 ×2' : (out.egg ? '晒彩蛋' : out.value < out.cost ? '晒翻车' : '晒收益');
        byId('quote').textContent = '买入 ' + out.cost + ' · ' + DurianEngine.profit(out) + (out.doubled ? '（贵宾×2）' : '');
        btnAgain.textContent = '出售 +' + out.value + ' 币';
        btnAgain.disabled = false;
        if (!found.includes(st.outcome.id)) {
          found.push(st.outcome.id);
          try { localStorage.setItem(bookKey, JSON.stringify(found)); } catch (err) {}
          showToast('新图鉴点亮 · ' + st.outcome.title);
        }
        Publish.saveSnapshot(engine.getSnapshot());
      }
    }
    hint.textContent = phase === 'crack' ? (pct ? '咔嚓！  ' + pct + '%' : '按住捏碎') : '用力挤！  ' + pct + '%';
    if (phase === 'squeeze') {
      const lots = st.outcome.lots.slice(0,st.count);
      if (lots.length) {
        const lot = lots[lots.length-1];
        const total = lots.reduce((sum,p) => sum+p.value,0);
        subtitle.textContent = lot.name + ' ' + lot.grams + 'g · 共 ' + total + ' 币';
      }
      hint.textContent = st.waitRelease ? '松手再捏' : pct ? '挤一挤 ' + pct + '%' : '再捏一房';
      guide.textContent = st.count ? '已挤出 ' + st.count + ' 房，里面还有！' : '揉捏果壳，挤出第一房';
    }
    fill.style.transform = 'scaleX(' + pct / 100 + ')';
  }

  // 底部按钮和果体共用一套手势：支持单手按压揉捏，也支持双指/双手往中间捏合挤爆。
  const activeTouches = new Map();
  let lastPinchDist = 0;
  let mouseDown = false;
  function point(target, event) {
    if (target === press) return [engine.cx, engine.cy];
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }
  function release() {
    activeTouches.clear();
    lastPinchDist = 0;
    mouseDown = false;
    press.classList.remove('held');
    if (engine) engine.onPointerUp();
  }
  function down(target, event) {
    if (engine.phase !== 'revealed') press.classList.add('held');
    engine.onPointerDown(...point(target, event));
  }
  function twoPoints() {
    const arr = Array.from(activeTouches.values());
    return arr.length >= 2 ? [arr[0], arr[1]] : null;
  }
  for (const target of [canvas, press]) {
    target.addEventListener('touchstart', e => {
      e.preventDefault();
      if (!engine || !e.changedTouches.length) return;
      for (const t of Array.from(e.changedTouches)) {
        if (activeTouches.size < 2) {
          activeTouches.set(t.identifier, point(target, t));
          if (activeTouches.size === 1) down(target, t);
        }
      }
      const pair = twoPoints();
      if (pair) {
        lastPinchDist = Math.hypot(pair[0][0] - pair[1][0], pair[0][1] - pair[1][1]);
        if (engine.phase !== 'revealed') press.classList.add('held');
      }
    }, { passive: false });
    target.addEventListener('touchmove', e => {
      e.preventDefault();
      if (!engine) return;
      for (const t of Array.from(e.changedTouches)) {
        if (activeTouches.has(t.identifier)) {
          activeTouches.set(t.identifier, point(target, t));
        }
      }
      const pair = twoPoints();
      if (pair) {
        const dist = Math.hypot(pair[0][0] - pair[1][0], pair[0][1] - pair[1][1]);
        const delta = lastPinchDist ? (lastPinchDist - dist) : 0;
        lastPinchDist = dist;
        engine.onPinchMove(pair[0][0], pair[0][1], pair[1][0], pair[1][1], delta);
      } else if (activeTouches.size === 1) {
        const pt = Array.from(activeTouches.values())[0];
        engine.onPointerMove(pt[0], pt[1]);
      }
    }, { passive: false });
    for (const type of ['touchend', 'touchcancel']) {
      target.addEventListener(type, e => {
        for (const t of Array.from(e.changedTouches)) {
          activeTouches.delete(t.identifier);
        }
        if (activeTouches.size < 2) lastPinchDist = 0;
        if (activeTouches.size === 0) release();
      });
    }
    target.addEventListener('mousedown', e => {
      if (!engine || e.button !== 0) return;
      mouseDown = true;
      down(target, e);
    });
  }
  window.addEventListener('mousemove', e => {
    if (mouseDown) engine.onPointerMove(...point(canvas, e));
  });
  window.addEventListener('mouseup', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
  press.addEventListener('keydown', e => {
    if (engine && !e.repeat && (e.key === ' ' || e.key === 'Enter')) down(press, e);
  });
  window.addEventListener('keyup', release);
  btnSound.addEventListener('click', function () {
    var next = !Sound.isEnabled();
    Sound.setEnabled(next);
    btnSound.setAttribute('aria-pressed', String(next));
    if (next) Sound.playTapCrack(0.5);
  });

  const movieModal = document.getElementById('movieModal');
  const movieStatus = document.getElementById('movieStatus');
  const movieProgress = document.getElementById('movieProgress');
  const moviePreview = document.getElementById('moviePreview');
  const sendMovie = document.getElementById('sendMovie');
  const cancelMovie = document.getElementById('cancelMovie');
  let movieBlob, movieUrl, cancelled;

  function closeMovie() {
    moviePreview.pause();
    moviePreview.removeAttribute('src');
    moviePreview.load();
    if (movieUrl) URL.revokeObjectURL(movieUrl);
    movieUrl = movieBlob = null;
    movieModal.hidden = moviePreview.hidden = sendMovie.hidden = true;
    cancelMovie.disabled = false;
    engine.paused = false;
    busyAction = false;
  }

  cancelMovie.addEventListener('click', () => {
    if (movieBlob) return closeMovie();
    cancelled = true;
    movieStatus.textContent = '正在取消…';
  });

  document.getElementById('btnMovie').addEventListener('click', async () => {
    if (busyAction) return;
    busyAction = true;
    cancelled = false;
    engine.paused = true;
    movieModal.hidden = movieProgress.hidden = false;
    movieProgress.value = 0;
    movieStatus.textContent = '正在准备竖屏视频…';
    cancelMovie.textContent = '取消生成';
    function check() {
      if (cancelled) throw Error('cancel');
    }
    function report(frame, count, width, height, fps, mode) {
      check();
      const pct = Math.floor(100 * frame / count);
      movieProgress.value = pct;
      movieStatus.textContent = pct === 100 ? '正在封装视频…' :
        (mode === '兼容' ? '兼容模式 · ' : '') + '正在生成视频 ' + pct + '%';
    }
    try {
      movieBlob = await DurianVideo.render(engine, report, check);
      check();
      if (window.xhs && window.xhs.miniTool) {
        movieStatus.textContent = '正在打开小红书…';
        cancelMovie.disabled = true;
        try {
          await Publish.postVideoNote(engine, movieBlob);
        } catch (err) {
          showToast(/cancel|取消/i.test(err.errMsg || err.message || '') ? '已取消发布' : '打开失败，可重试或发图文');
        } finally { closeMovie(); }
        return;
      }
      movieUrl = URL.createObjectURL(movieBlob);
      moviePreview.src = movieUrl;
      moviePreview.poster = engine.exportPosterDataUrl('image/jpeg', 0.86);
      moviePreview.hidden = sendMovie.hidden = false;
      movieProgress.hidden = true;
      movieStatus.textContent = '成片预览 · ' + DurianVideo.seconds + ' 秒' + (Sound.isEnabled() ? '' : ' · 静音');
      sendMovie.textContent = '下载视频';
      cancelMovie.textContent = '返回结果';
      Promise.resolve(moviePreview.play()).catch(() => {});
    } catch (err) {
      closeMovie();
      if (!cancelled) {
        console.warn('视频生成失败', err);
        showToast(err.message && err.message.includes('无法混音') ? err.message : '视频生成失败，可重试或发图文');
      }
    }
  });

  sendMovie.addEventListener('click', async () => {
    if (!movieBlob || sendMovie.disabled) return;
    moviePreview.pause();
    sendMovie.disabled = cancelMovie.disabled = true;
    try {
      await Publish.postVideoNote(engine, movieBlob, movieUrl);
      if (window.xhs && window.xhs.miniTool) closeMovie();
      else showToast('已请求下载视频');
    } catch (err) {
      const msg = err && (err.errMsg || err.message) || '';
      showToast(/cancel|取消/i.test(msg) ? '已取消发布' : '发布失败，可重试或发图文');
    } finally {
      sendMovie.disabled = cancelMovie.disabled = false;
    }
  });

  btnPostNote.addEventListener('click', function () {
    if (busyAction) return;
    busyAction = true;
    Publish.postImageNote(engine, showToast).then(function () { busyAction = false; });
  });

  btnComment.addEventListener('click', function () {
    if (busyAction) return;
    busyAction = true;
    const out = engine.outcome;
    const canDouble = !out.doubled && out.value > 0 && wallet.sold !== out.serial;
    const draft = out.title + '，' + DurianEngine.profit(out) + '！你捏出什么榴莲了？';
    Publish.postComment(engine, draft, true, showToast).then(function () {
      if (canDouble) {
        out.value = out.value * 2;
        out.doubled = true;
        byId('quote').textContent = '贵宾拍卖 ×2 已生效 · ' + DurianEngine.profit(out);
        btnAgain.textContent = '出售 +' + out.value + ' 币';
        btnComment.textContent = '已触发 ×2';
        Publish.saveSnapshot(engine.getSnapshot());
        Sound.playGoldClink();
        showToast('贵宾拍卖生效！本颗收购价已翻倍');
      }
      busyAction = false;
    });
  });

  // 保存相册（严格按 JS-MEDIA-001 要求，直接写在点击手势回调词法作用域内）
  btnSave.addEventListener('click', function () {
    if (busyAction) return;
    var dataUrl = engine.exportPosterDataUrl('image/png', 1);
    var mt = window.xhs && window.xhs.miniTool;
    if (!mt || typeof mt.saveImageToPhotosAlbum !== 'function') {
      Publish.triggerBrowserDownload(dataUrl, '脆皮榴莲-' + engine.outcome.serial + '.png');
      showToast('已下载成品图');
      return;
    }
    busyAction = true;
    Publish.toTempUrl(dataUrl)
      .then(function (filePath) {
        return mt.saveImageToPhotosAlbum({ filePath: filePath });
      })
      .then(function () { showToast('已保存到系统相册'); })
      .catch(function (err) {
        var msg = (err && (err.errMsg || err.message)) || '';
        showToast(/cancel|取消/i.test(msg) ? '已取消保存' : '保存失败，请检查相册权限');
      })
      .then(function () { busyAction = false; });
  });

  const walletKey = 'durian-wallet-' + IS_RELEASE;
  let wallet = { coins: 500, best: 0, scans: 1, vip: false, berry: false };
  try {
    const parsed = JSON.parse(localStorage.getItem(walletKey));
    if (parsed) wallet = Object.assign(wallet, parsed);
  } catch (err) {}
  function saveWallet() {
    try { localStorage.setItem(walletKey, JSON.stringify(wallet)); } catch (err) {}
  }

  function openFollowModal() {
    byId('followModal').hidden = false;
  }
  byId('btnVipFollow').onclick = () => { openFollowModal(); };
  byId('btnFollowClose').onclick = () => { byId('followModal').hidden = true; };
  byId('followModal').onclick = e => { if (e.target === byId('followModal')) byId('followModal').hidden = true; };
  byId('btnFollowDone').onclick = () => {
    wallet.vip = true;
    saveWallet();
    byId('followModal').hidden = true;
    refreshAlbumUI();
    Sound.playGoldClink();
    showToast('已永久解锁极光/黑金双层脆顶级货源！');
    if (!byId('shop').hidden) openShop();
  };

  byId('gift').onclick = () => {
    if (wallet.berry || busyAction) return;
    busyAction = true;
    Publish.postComment(engine, '脆皮捏捏开榴莲太解压了，来领一个碎钻蓝莓脆皮试试！', false, showToast).then(() => {
      wallet.berry = true;
      saveWallet();
      refreshAlbumUI();
      Sound.playGoldClink();
      showToast('已永久解锁碎钻蓝莓釉！');
      busyAction = false;
    });
  };

  function startFruit(offer) {
    const rk = DurianEngine.rank(found.length);
    const payload = offer ? Object.assign({}, offer, { albumMult: rk.mult }) : { cost: 0, quality: 0, albumMult: rk.mult };
    wallet.coins -= payload.cost || 0;
    saveWallet();
    byId('shop').hidden = true;
    Publish.clearSnapshot();
    release();
    engine.reset(payload);
    Sound.playSquishPop(1.2);
  }

  let currentOffers = [];
  let scannedCurrent = false;

  function renderShelfItems() {
    const shelf = byId('shelf');
    shelf.textContent = '';
    for (const offer of currentOffers) {
      const item = document.createElement('button');
      const tile = document.createElement('canvas');
      tile.width = 160;
      tile.height = 174;
      DurianEngine.displayOffer(tile, offer);
      item.appendChild(tile);
      item.appendChild(document.createTextNode(offer.cost + ' 币'));
      if (scannedCurrent) {
        const tag = document.createElement('span');
        tag.className = 'scan-tag';
        tag.textContent = offer.scanText;
        item.appendChild(tag);
      }
      shelf.appendChild(item);
      item.onclick = () => {
        if (offer.vipOnly) {
          openFollowModal();
          return;
        }
        for (const other of shelf.children) other.classList.remove('selected');
        item.className = 'selected';
        const echo = offer.quality > 0 || offer.round && offer.cost === 100;
        Sound.playSquishPop(echo ? 0.76 : 1.35);
        byId('clue').textContent = offer.flavor.name + (echo ? ' · 咚咚空响' : ' · 笃笃实响') + (scannedCurrent ? (' | ' + offer.scanText) : '');
        byId('buy').disabled = wallet.coins < offer.cost;
        byId('buy').textContent = byId('buy').disabled ? '金币不足' : '花 ' + offer.cost + ' 币开捏';
        byId('buy').onclick = () => startFruit(offer);
      };
    }
  }

  function refreshScanButton() {
    byId('btnScan').textContent = wallet.scans > 0
      ? ('🔦 鉴宝手电筒（余 ' + wallet.scans + ' 次）')
      : '🔦 赞评领 +3 次鉴宝手电筒';
  }

  byId('btnScan').onclick = () => {
    if (scannedCurrent) {
      showToast('这一筐已经透视过啦');
      return;
    }
    if (wallet.scans > 0) {
      wallet.scans--;
      saveWallet();
      scannedCurrent = true;
      refreshScanButton();
      renderShelfItems();
      Sound.playGoldClink();
      byId('clue').textContent = '✨ 手电筒透视完毕！挑最值钱的那颗吧';
      return;
    }
    if (busyAction) return;
    busyAction = true;
    Publish.postComment(engine, '来用鉴宝手电筒照一下今天的脆皮榴莲，希望能开出五房大爆肉！', false, showToast).then(() => {
      wallet.scans += 3;
      saveWallet();
      refreshScanButton();
      Sound.playGoldClink();
      showToast('已领取 +3 次鉴宝手电筒！再点一次立即透视');
      busyAction = false;
    });
  };

  function openShop() {
    const rk = DurianEngine.rank(found.length);
    byId('coins').textContent = wallet.coins + ' 金币';
    byId('record').textContent = rk.title + (rk.bonusPct ? (' (+' + rk.bonusPct + '%)') : '') + ' · 资产峰值 ' + (wallet.peak || 500);
    byId('free').textContent = wallet.berry ? '免费捏碎钻蓝莓釉' : '领一颗免费果';
    byId('shop').hidden = false;
    byId('buy').disabled = true;
    byId('buy').textContent = '点榴莲挑选下一颗';
    byId('clue').textContent = '轻敲听声 · 或用手电筒直接透视';
    scannedCurrent = false;
    currentOffers = DurianEngine.offers(!!wallet.vip);
    refreshScanButton();
    renderShelfItems();
  }
  byId('free').onclick = () => startFruit(wallet.berry ? { cost:0, quality:0, flavor:DurianEngine.berry } : null);
  btnAgain.addEventListener('click', () => {
    if (busyAction) return;
    const out = engine.outcome;
    if (wallet.sold === out.serial) {
      openShop();
      return;
    }
    const before = wallet.coins;
    if (wallet.sold !== out.serial) {
      wallet.coins += out.value;
      wallet.peak = Math.max(wallet.peak || 500, wallet.coins);
      wallet.best = Math.max(wallet.best, out.value - out.cost);
      wallet.sold = out.serial;
      saveWallet();
    }
    Sound.playGoldClink();
    byId('quote').textContent = '已售出 +' + out.value + ' 币 · 余额 ' + before + ' → ' + wallet.coins;
    btnAgain.textContent = '去挑下一颗';
  });

  var WISH_TAGS = ['想加更多脑洞彩蛋（比如烤地瓜/小狗）', '想要一颗星空脆皮榴莲', '想加自己藏一句祝福给朋友捏', '想要更夸张的流心爆浆效果'];
  var FEEDBACK_TAGS = ['脆壳碎得太快了想多捏几下', '脆皮的声音可以更清脆一点', '希望挤爆的时候震感更强', '还想捏更多种糖衣'];

  function openFeedbackModal(mode) {
    modalMode = mode;
    modalTitle.textContent = mode === 'wish' ? '我要许愿' : '我要吐槽';
    modalInput.value = '';
    modalTags.innerHTML = '';
    var list = mode === 'wish' ? WISH_TAGS : FEEDBACK_TAGS;
    for (var t = 0; t < list.length; t++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'modal-tag';
      btn.textContent = list[t];
      btn.addEventListener('click', function () {
        var all = modalTags.querySelectorAll('.modal-tag');
        for (var j = 0; j < all.length; j++) all[j].classList.remove('is-picked');
        this.classList.add('is-picked');
        modalInput.value = this.textContent;
      });
      modalTags.appendChild(btn);
    }
    feedbackModal.hidden = false;
  }

  btnWish.addEventListener('click', function () { openFeedbackModal('wish'); });
  btnFeedback.addEventListener('click', function () { openFeedbackModal('feedback'); });
  btnModalClose.addEventListener('click', function () { feedbackModal.hidden = true; });
  feedbackModal.addEventListener('click', function (e) {
    if (e.target === feedbackModal) feedbackModal.hidden = true;
  });

  btnModalSend.addEventListener('click', function () {
    var txt = (modalInput.value || '').trim();
    if (!txt) {
      showToast('先选一项或写一句想法吧');
      return;
    }
    feedbackModal.hidden = true;
    var prefix = modalMode === 'wish' ? '【脆皮榴莲许愿】' : '【脆皮榴莲建议】';
    Publish.postComment(engine, prefix + txt, false, showToast);
  });

  // 开局投票（首次进入弹出，重进免弹；关闭钮延迟出现，支持点弹窗外随时关闭）
  const POLL_WORDS = [
    { label: '发财', lines: ['2027 愿望很实在，只想顺顺利利发财，顺便接一波报恩榴莲的好运', '新的一年先接个发财，2027 钱包鼓鼓、事事顺心'] },
    { label: '平安健康', lines: ['2027 最希望家人和自己都平安健康，顺遂无忧就很好了', '新年不求别的，2027 平平安安、健健康康最重要'] },
    { label: '幸福开心', lines: ['希望 2027 每天都能幸福开心，烦恼少一点，快乐多一点', '2027 想多攒点开心和好心情，天天像开出五房榴莲一样爽'] },
    { label: '睡个好觉', lines: ['2027 最大的愿望就是每天能沾枕头就睡，踏踏实实睡个好觉', '新的一年不熬夜不内耗，2027 祝我每天都能睡个安稳好觉'] }
  ];
  const ALL_WISH_TEMPLATES = [
    (a, b, c, d) => '新的一年，' + a + '、' + b + '、' + c + '、' + d + '，我全都要',
    (a, b, c, d) => '2027 不做选择了，' + a + '、' + b + '、' + c + '、' + d + ' 全都要',
    (a, b, c, d) => '小孩子才做选择，2027 我要' + a + '、' + b + '，也要' + c + '和' + d,
    (a, b, c, d) => '2027 接住全部好运：' + a + '、' + b + '、' + c + '、' + d + ' 一个都不能少',
    (a, b, c, d) => '希望 2027 能' + a + '、' + b + '，顺便把' + c + '和' + d + '也一起实现',
    (a, b, c, d) => '今年愿望不多，' + a + '、' + b + '、' + c + '、' + d + ' 全给我安排上'
  ];
  let pollCloseTimer = 0;
  function markPollDone() {
    window.clearTimeout(pollCloseTimer);
    byId('pollModal').hidden = true;
    try { localStorage.setItem(pollKey, '1'); } catch (e) {}
  }
  function maybeShowPoll() {
    try { if (localStorage.getItem(pollKey)) return; } catch (e) {}
    const grid = byId('pollGrid');
    grid.textContent = '';
    for (const opt of POLL_WORDS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'poll-opt';
      b.textContent = opt.label;
      b.onclick = () => {
        markPollDone();
        const text = opt.lines[Math.floor(Math.random() * opt.lines.length)];
        Publish.postComment(engine, text, false, showToast);
      };
      grid.appendChild(b);
    }
    byId('btnPollSkip').hidden = true;
    byId('pollModal').hidden = false;
    window.clearTimeout(pollCloseTimer);
    pollCloseTimer = window.setTimeout(() => { byId('btnPollSkip').hidden = false; }, 3200);
  }
  byId('btnPollSkip').onclick = markPollDone;
  byId('pollModal').onclick = e => { if (e.target === byId('pollModal')) markPollDone(); };
  byId('btnPollAll').onclick = () => {
    const words = POLL_WORDS.map(w => w.label);
    for (let i = words.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = words[i]; words[i] = words[j]; words[j] = tmp;
    }
    const tpl = ALL_WISH_TEMPLATES[Math.floor(Math.random() * ALL_WISH_TEMPLATES.length)];
    markPollDone();
    Publish.postComment(engine, tpl(words[0], words[1], words[2], words[3]), false, showToast);
  };
  byId('btnPollSend').onclick = () => {
    const val = (byId('pollInput').value || '').trim();
    if (!val) { showToast('先写一句或直接点上方选项吧'); return; }
    markPollDone();
    Publish.postComment(engine, '2027 我最希望：' + val, false, showToast);
  };

  DurianEngine.loadArt().then(() => {
    engine = new DurianEngine.Engine(canvas, updateUI);
    byId('book').hidden = false;
    engine.start();
    window.addEventListener('resize', () => engine.resize());
    bootFallback.hidden = true;
    Publish.loadSnapshot().then(saved => {
      engine.restoreResult(saved);
      if (engine.phase === 'revealed' && wallet.sold === engine.outcome.serial) {
        byId('quote').textContent = '已售出 · 余额 ' + wallet.coins + ' 币';
        btnAgain.textContent = '去挑下一颗';
      }
      if (engine.phase !== 'revealed') maybeShowPoll();
    });
  }).catch(() => {
    bootFallback.textContent = '榴莲加载失败，点这里重试';
    bootFallback.addEventListener('click', () => window.location.reload());
  });
})();
