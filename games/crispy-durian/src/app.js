// 主交互控制、iOS 防长按选区三层防护、四阶段 UI 同步与相册保存手势直调
(function initApp() {
  var canvas = document.getElementById('canvas');
  var bootFallback = document.getElementById('bootFallback');
  var btnSound = document.getElementById('btnSound');
  var soundIcon = document.getElementById('soundIcon');
  var soundLabel = document.getElementById('soundLabel');
  var chipDot = document.getElementById('chipDot');
  var chipText = document.getElementById('chipText');

  var pickPanel = document.getElementById('pickPanel');
  var pickTip = document.getElementById('pickTip');
  var btnConfirmPick = document.getElementById('btnConfirmPick');
  var btnShuffle = document.getElementById('btnShuffle');

  var playPanel = document.getElementById('playPanel');
  var squeezeMeter = document.getElementById('squeezeMeter');
  var squeezeFill = document.getElementById('squeezeFill');
  var hintText = document.getElementById('hintText');

  var resultPanel = document.getElementById('resultPanel');
  var resBadge = document.getElementById('resBadge');
  var resFinance = document.getElementById('resFinance');
  var resTitle = document.getElementById('resTitle');
  var resDesc = document.getElementById('resDesc');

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

  var engine = new DurianEngine.Engine(canvas, {
    onStatus: function (st) {
      chipDot.style.background = st.flavor.dot;
      if (st.phase === 'pick') {
        chipText.textContent = '水果摊挑果 · 3选1';
        if (st.candidate) {
          btnConfirmPick.textContent = '就捏这颗（¥' + st.candidate.price + ' · ' + st.candidate.flavor.shortName + '）';
          pickTip.textContent = st.candidate.knocked
            ? ('已试敲：' + st.candidate.shape.tag + ' · 可继续敲别颗对比')
            : '轻点榴莲敲壳听声 · 看圆屁股与宽刺';
        }
      } else if (st.phase === 'crack') {
        chipText.textContent = st.flavor.name + ' · 脆壳 ' + st.remainPct + '%';
      } else if (st.phase === 'squeeze') {
        chipText.textContent = '用力捏扁挤爆 · ' + st.squeezePct + '%';
        squeezeFill.style.width = st.squeezePct + '%';
      } else {
        chipText.textContent = st.flavor.shortName + ' · ' + st.outcome.serial;
      }
    },
    onPhaseChange: function (phase, data) {
      if (phase === 'pick') {
        pickPanel.hidden = false;
        playPanel.hidden = true;
        resultPanel.hidden = true;
      } else if (phase === 'crack') {
        pickPanel.hidden = true;
        playPanel.hidden = false;
        resultPanel.hidden = true;
        squeezeMeter.hidden = true;
        hintText.textContent = '按住不放或揉捏 · 咔嚓压碎整层脆皮';
      } else if (phase === 'squeeze') {
        pickPanel.hidden = true;
        playPanel.hidden = false;
        resultPanel.hidden = true;
        squeezeMeter.hidden = false;
        squeezeFill.style.width = '6%';
        hintText.textContent = '脆皮碎啦！按住用力捏扁，把果肉挤出来';
      } else if (phase === 'revealed') {
        pickPanel.hidden = true;
        playPanel.hidden = true;
        resultPanel.hidden = false;
        resBadge.textContent = data.badge;
        resBadge.className = 'res-badge' +
          (data.tier === 'revenge' ? ' is-revenge' : '') +
          (data.tier === 'legend' ? ' is-legend' : '') +
          (data.tier === 'egg' ? ' is-egg' : '');
        resFinance.textContent = '实付 ¥' + data.price + ' · 估价 ' + data.valueText + '（' + data.verdict + '）';
        resTitle.textContent = data.title;
        resDesc.textContent = data.desc;
        Publish.saveSnapshot(engine.getSnapshot());
      }
    }
  });

  // Canvas 触控 + 鼠标统一绑定
  var activeTouchId = null;
  function getCanvasPoint(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  canvas.addEventListener('touchstart', function (e) {
    if (engine.phase !== 'revealed') e.preventDefault();
    if (!e.changedTouches || !e.changedTouches.length) return;
    var t = e.changedTouches[0];
    activeTouchId = t.identifier;
    var pt = getCanvasPoint(t.clientX, t.clientY);
    engine.onPointerDown(pt.x, pt.y);
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    if (engine.phase !== 'revealed') e.preventDefault();
    if (!e.changedTouches) return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === activeTouchId) {
        var pt = getCanvasPoint(t.clientX, t.clientY);
        engine.onPointerMove(pt.x, pt.y);
        break;
      }
    }
  }, { passive: false });

  canvas.addEventListener('touchend', function () {
    activeTouchId = null;
    engine.onPointerUp();
  });
  canvas.addEventListener('touchcancel', function () {
    activeTouchId = null;
    engine.onPointerUp();
  });

  var mouseDown = false;
  canvas.addEventListener('mousedown', function (e) {
    mouseDown = true;
    var pt = getCanvasPoint(e.clientX, e.clientY);
    engine.onPointerDown(pt.x, pt.y);
  });
  window.addEventListener('mousemove', function (e) {
    if (!mouseDown) return;
    var pt = getCanvasPoint(e.clientX, e.clientY);
    engine.onPointerMove(pt.x, pt.y);
  });
  window.addEventListener('mouseup', function () {
    if (!mouseDown) return;
    mouseDown = false;
    engine.onPointerUp();
  });

  btnSound.addEventListener('click', function () {
    var next = !Sound.isEnabled();
    Sound.setEnabled(next);
    soundIcon.textContent = next ? '🔊' : '🔇';
    soundLabel.textContent = next ? '脆响开' : '已静音';
    if (next) Sound.playTapCrack(0.5);
  });

  btnConfirmPick.addEventListener('click', function () {
    engine.confirmPick();
  });

  btnShuffle.addEventListener('click', function () {
    Sound.unlock();
    Sound.playKnock('hollow');
    engine.resetToPick();
  });

  btnPostNote.addEventListener('click', function () {
    if (busyAction) return;
    busyAction = true;
    Publish.postImageNote(engine, showToast).then(function () { busyAction = false; });
  });

  btnComment.addEventListener('click', function () {
    if (busyAction) return;
    busyAction = true;
    Publish.postComment(engine, '', true, showToast).then(function () { busyAction = false; });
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

  btnAgain.addEventListener('click', function () {
    Publish.clearSnapshot();
    engine.resetToPick();
    Sound.playKnock('hollow');
  });

  var WISH_TAGS = ['想加更多脑洞彩蛋（比如烤地瓜/小狗）', '想加摇一摇听果肉晃动声', '想加自己藏一句祝福给朋友捏', '想要更夸张的流心爆浆效果'];
  var FEEDBACK_TAGS = ['脆壳碎得太快了想多捏几下', '敲壳听声的区分度可以再明显点', '希望挤爆的时候震感更强', '想看更详细的挑果小提示'];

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

  window.addEventListener('resize', function () { engine.resize(); });

  engine.start();
  bootFallback.classList.add('is-hidden');
  Publish.loadSnapshot().then(function (saved) {
    if (saved && saved.phase === 'revealed' && saved.outcome && saved.outcome.price !== undefined && saved.outcome.valueText) {
      engine.restoreResult(saved);
    }
  });
})();
