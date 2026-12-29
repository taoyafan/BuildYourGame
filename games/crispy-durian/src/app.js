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
  let found = [];
  try { found = DurianEngine.results.filter(r => JSON.parse(localStorage.getItem(bookKey) || '[]').includes(r.id)).map(r => r.id); } catch (err) {}
  byId('book').onclick = () => {
    release();
    byId('gift').disabled = !!wallet.berry;
    byId('gift').textContent = wallet.berry ? '已领取 · 水果摊免费果可用' : '领取限定蓝莓脆皮';
    byId('collection').textContent = '我的图鉴  ' + found.length + ' / ' + DurianEngine.results.length;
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
      guide.textContent = phase === 'crack' ? '戳一戳，或按住榴莲不放' : '左右揉一揉，或按住挤出果肉！';
      if (revealed) {
        const out = st.outcome;
        btnComment.textContent = out.egg ? '晒彩蛋' : out.value < out.cost ? '晒翻车' : '晒收益';
        byId('quote').textContent = '买入 ' + out.cost + ' · ' + DurianEngine.profit(out);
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

  // 底部按钮和果体共用一套手势，跟踪最先落下的那根手指。
  let activeTouchId = null;
  let mouseDown = false;
  function point(target, event) {
    if (target === press) return [engine.cx, engine.cy];
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }
  function release() {
    activeTouchId = null;
    mouseDown = false;
    press.classList.remove('held');
    if (engine) engine.onPointerUp();
  }
  function down(target, event) {
    if (engine.phase !== 'revealed') press.classList.add('held');
    engine.onPointerDown(...point(target, event));
  }
  for (const target of [canvas, press]) {
    target.addEventListener('touchstart', e => {
      e.preventDefault();
      if (!engine || activeTouchId !== null || !e.changedTouches.length) return;
      activeTouchId = e.changedTouches[0].identifier;
      down(target, e.changedTouches[0]);
    }, { passive: false });
    target.addEventListener('touchmove', e => {
      e.preventDefault();
      for (const touch of Array.from(e.changedTouches)) {
        if (touch.identifier === activeTouchId) engine.onPointerMove(...point(target, touch));
      }
    }, { passive: false });
    for (const type of ['touchend', 'touchcancel']) {
      target.addEventListener(type, e => {
        if (Array.from(e.changedTouches).some(t => t.identifier === activeTouchId)) release();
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
    Publish.postComment(engine, engine.outcome.title + '，' + DurianEngine.profit(engine.outcome) + '！你开到了什么？', true, showToast).then(function () { busyAction = false; });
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
  let wallet = { coins: 500, best: 0 };
  try { wallet = JSON.parse(localStorage.getItem(walletKey)) || wallet; } catch (err) {}
  function saveWallet() {
    try { localStorage.setItem(walletKey, JSON.stringify(wallet)); } catch (err) {}
  }
  byId('gift').onclick = () => {
    wallet.berry = true;
    saveWallet();
    byId('gift').disabled = true;
    byId('gift').textContent = '已领取 · 水果摊免费果可用';
  };
  function startFruit(offer) {
    wallet.coins -= offer ? offer.cost : 0;
    saveWallet();
    byId('shop').hidden = true;
    Publish.clearSnapshot();
    release();
    engine.reset(offer);
    Sound.playSquishPop(1.2);
  }
  function openShop() {
    byId('coins').textContent = wallet.coins + ' 金币';
    byId('record').textContent = '最高净赚 ' + wallet.best + ' · 资产峰值 ' + (wallet.peak || 500);
    byId('free').textContent = wallet.berry ? '免费捏限定蓝莓榴莲' : '领一颗免费果';
    byId('shop').hidden = false;
    byId('buy').disabled = true;
    byId('buy').textContent = '点榴莲挑选下一颗';
    byId('clue').textContent = '轻敲听声 · 空响更容易出厚肉';
    const shelf = byId('shelf');
    shelf.textContent = '';
    for (const offer of DurianEngine.offers()) {
      const item = document.createElement('button');
      const tile = document.createElement('canvas');
      tile.width = 160;
      tile.height = 174;
      DurianEngine.displayOffer(tile,offer);
      item.appendChild(tile);
      item.appendChild(document.createTextNode(offer.cost + ' 币'));
      shelf.appendChild(item);
      item.onclick = () => {
        for (const other of shelf.children) other.classList.remove('selected');
        item.className = 'selected';
        const echo = offer.quality > 0 || offer.round && offer.cost === 100;
        Sound.playSquishPop(echo ? 0.76 : 1.35);
        byId('clue').textContent = offer.flavor.name + (echo ? ' · 咚咚空响' : ' · 笃笃实响');
        byId('buy').disabled = wallet.coins < offer.cost;
        byId('buy').textContent = byId('buy').disabled ? '金币不足' : '花 ' + offer.cost + ' 币开捏';
        byId('buy').onclick = () => startFruit(offer);
      };
    }
  }
  byId('free').onclick = () => startFruit(wallet.berry ? { cost:0,quality:0,flavor:DurianEngine.berry } : null);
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

  DurianEngine.loadArt().then(() => {
    engine = new DurianEngine.Engine(canvas, updateUI);
    byId('book').hidden = false;
    engine.start();
    window.addEventListener('resize', () => engine.resize());
    bootFallback.hidden = true;
    Publish.loadSnapshot().then(saved => { engine.restoreResult(saved);
      if (engine.phase === 'revealed' && wallet.sold === engine.outcome.serial) {
        byId('quote').textContent = '已售出 · 余额 ' + wallet.coins + ' 币';
        btnAgain.textContent = '去挑下一颗';
      } });
  }).catch(() => {
    bootFallback.textContent = '榴莲加载失败，点这里重试';
    bootFallback.addEventListener('click', () => window.location.reload());
  });
})();
