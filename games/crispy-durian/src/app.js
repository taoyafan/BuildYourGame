// 主交互控制、iOS 防长按选区三层防护、UI 同步与相册保存手势直调
(function initApp() {
  var canvas = document.getElementById('canvas');
  var bootFallback = document.getElementById('bootFallback');
  var btnSound = document.getElementById('btnSound');
  var soundIcon = document.getElementById('soundIcon');
  var soundLabel = document.getElementById('soundLabel');
  var chipDot = document.getElementById('chipDot');
  var chipText = document.getElementById('chipText');

  var playPanel = document.getElementById('playPanel');
  var flavorRow = document.getElementById('flavorRow');
  var flavorBtns = document.querySelectorAll('.flavor-btn');
  var hintText = document.getElementById('hintText');

  var resultPanel = document.getElementById('resultPanel');
  var resBadge = document.getElementById('resBadge');
  var resYield = document.getElementById('resYield');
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
    toastTimer = window.setTimeout(function () {
      toastEl.hidden = true;
    }, 2200);
  }

  // 全局防长按选区 / 放大镜（仅放行 textarea）
  function blockSelection(e) {
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    e.preventDefault();
  }
  document.addEventListener('selectstart', blockSelection);
  document.addEventListener('contextmenu', blockSelection);
  document.addEventListener('gesturestart', blockSelection);

  function updateFlavorButtons(key) {
    for (var i = 0; i < flavorBtns.length; i++) {
      var b = flavorBtns[i];
      if (b.getAttribute('data-flavor') === key) {
        b.classList.add('is-active');
      } else {
        b.classList.remove('is-active');
      }
    }
  }

  var engine = new DurianEngine.Engine(canvas, {
    onStatus: function (st) {
      chipDot.style.background = st.flavor.dot;
      if (st.phase === 'crack') {
        chipText.textContent = st.flavor.name + ' · 脆壳 ' + st.remainPct + '%';
        if (st.tapCount > 0) {
          flavorRow.classList.add('is-dim');
        } else {
          flavorRow.classList.remove('is-dim');
        }
      } else if (st.phase === 'split') {
        chipText.textContent = st.flavor.name + ' · 脆壳已碎';
      } else {
        chipText.textContent = st.flavor.shortName + ' · ' + st.outcome.serial;
      }
    },
    onPhaseChange: function (phase, outcome) {
      if (phase === 'crack') {
        playPanel.hidden = false;
        resultPanel.hidden = true;
        flavorRow.classList.remove('is-dim');
        hintText.textContent = '点按敲裂 · 按住揉捏碎掉整层脆皮';
      } else if (phase === 'split') {
        playPanel.hidden = false;
        resultPanel.hidden = true;
        flavorRow.classList.add('is-dim');
        hintText.textContent = '脆皮碎啦！沿中缝往下划开揭晓果肉';
      } else if (phase === 'revealed') {
        playPanel.hidden = true;
        resultPanel.hidden = false;
        resBadge.textContent = outcome.badge;
        resBadge.className = 'res-badge' +
          (outcome.tier === 'revenge' ? ' is-revenge' : '') +
          (outcome.tier === 'legend' ? ' is-legend' : '');
        resYield.textContent = '出肉率 ' + outcome.yieldPct + '% · ' + outcome.pods + ' 房';
        resTitle.textContent = outcome.title;
        resDesc.textContent = outcome.desc;
        Publish.saveSnapshot(engine.getSnapshot());
      }
    }
  });

  // Canvas 触控 + 鼠标统一绑定（严格防 iOS 滚动与选区）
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

  // 声音开关
  btnSound.addEventListener('click', function () {
    var next = !Sound.isEnabled();
    Sound.setEnabled(next);
    soundIcon.textContent = next ? '🔊' : '🔇';
    soundLabel.textContent = next ? '脆响开' : '已静音';
    if (next) Sound.playTapCrack(0.5);
  });

  // 口味切换
  for (var i = 0; i < flavorBtns.length; i++) {
    flavorBtns[i].addEventListener('click', function () {
      var key = this.getAttribute('data-flavor');
      updateFlavorButtons(key);
      engine.setFlavor(key);
      Sound.unlock();
      Sound.playTapCrack(0.45);
    });
  }

  // 发布图文笔记
  btnPostNote.addEventListener('click', function () {
    if (busyAction) return;
    busyAction = true;
    Publish.postImageNote(engine, showToast).then(function () {
      busyAction = false;
    });
  });

  // 晒到评论区
  btnComment.addEventListener('click', function () {
    if (busyAction) return;
    busyAction = true;
    Publish.postComment(engine, '', true, showToast).then(function () {
      busyAction = false;
    });
  });

  // 保存相册（严格按 JS-MEDIA-001 要求，将 saveImageToPhotosAlbum 直接写在点击手势回调词法作用域内）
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
      .then(function () {
        showToast('已保存到系统相册');
      })
      .catch(function (err) {
        var msg = (err && (err.errMsg || err.message)) || '';
        showToast(/cancel|取消/i.test(msg) ? '已取消保存' : '保存失败，请检查相册权限');
      })
      .then(function () {
        busyAction = false;
      });
  });

  // 再敲一颗
  btnAgain.addEventListener('click', function () {
    Publish.clearSnapshot();
    engine.reset(engine.flavorKey);
    updateFlavorButtons(engine.flavorKey);
    Sound.playTapCrack(0.5);
  });

  // 许愿与吐槽弹层
  var WISH_TAGS = ['想加芝士流心脆皮', '想要敲开掉出猫山王', '想加自己写字藏在壳里', '想要更多奇葩报仇榴莲'];
  var FEEDBACK_TAGS = ['脆壳碎得太快了想多敲几下', '希望脆响声音再清脆一点', '想要更明显的裂纹反馈', '掰开时有点滑不动'];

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

  window.addEventListener('resize', function () {
    engine.resize();
  });

  // 启动渲染并尝试恢复评论区/发布页返回前的成品
  engine.start();
  bootFallback.classList.add('is-hidden');
  Publish.loadSnapshot().then(function (saved) {
    if (saved && saved.phase === 'revealed' && saved.outcome) {
      engine.restoreResult(saved);
      updateFlavorButtons(engine.flavorKey);
    }
  });
})();
