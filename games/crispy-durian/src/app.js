// 主交互控制、iOS 防长按选区三层防护、三阶段 UI 同步与相册保存手势直调
(function initApp() {
  var canvas = document.getElementById('canvas');
  var bootFallback = document.getElementById('bootFallback');
  var btnSound = document.getElementById('btnSound');
  const title = document.getElementById('title');
  const subtitle = document.getElementById('subtitle');
  const playPanel = document.getElementById('playPanel');
  const resultPanel = document.getElementById('resultPanel');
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
  const {grades,edges,results} = DurianEngine;
  const keys = results.flatMap(r=>r.pods ? grades.map((_,g)=>r.id+':'+g) : [r.id]);
  let found = [];
  try {
    const old = JSON.parse(localStorage.getItem(bookKey) || '[]');
    found = keys.filter(key=>old.includes(key) || key.endsWith(':0') && old.includes(key.split(':')[0]));
  } catch (err) {}
  function discover(out,i) {
    const lot = out.lots[i];
    const key = out.pods ? out.id+':'+(lot ? lot.grade : 0) : out.id;
    if (found.includes(key)) return;
    found.push(key);
    try { localStorage.setItem(bookKey, JSON.stringify(found)); } catch (err) {}
    const icon = document.createElement('canvas');
    icon.width = icon.height = 160;
    DurianEngine.thumbnail(icon, results.find(x=>x.id===out.id),lot && lot.grade);
    const dest = byId('book').getBoundingClientRect();
    const pod = engine.podsOut[i] || engine.items[i] || {x:0,y:0};
    const x=engine.cx+pod.x*engine.size, y=engine.cy+(pod.y ?? 0.42)*engine.size;
    icon.style.cssText='position:fixed;pointer-events:none;z-index:9;width:56px;left:'+(x-28)+'px;top:'+(y-28)+'px';
    document.body.appendChild(icon);
    const flight=icon.animate([{transform:'scale(1)'},{transform:'translateY(-44px) scale(1.2)',offset:0.35},
      {transform:'translate('+(dest.left+27-x)+'px,'+(dest.top+17-y)+'px) scale(.28)'}],{duration:820,easing:'ease-in-out'});
    flight.onfinish=()=>{icon.remove();byId('book').animate([{transform:'scale(1.24)'},{transform:'scale(1)'}],280);};
  }

  function refreshAlbumUI() {
    const rk = DurianEngine.rank(found.length);
    byId('collection').textContent = '我的图鉴  ' + found.length + ' / ' + keys.length;
    byId('rankInfo').textContent = '称号：' + rk.title + (rk.bonusPct ? (' · 永久卖价 +' + rk.bonusPct + '%') : ' · 集齐 4 种享永久卖价 +15%');
    byId('btnVipFollow').disabled = !!wallet.vip;
    byId('btnVipFollow').textContent = wallet.vip ? '✓ 已开启极光/黑金顶级货源' : '关注作者 · 永久开极光/黑金双层脆';
    byId('gift').disabled = !!wallet.berry;
    byId('gift').textContent = wallet.berry ? '✓ 已领碎钻蓝莓釉（摊位可用）' : '赞评本篇笔记 · 领碎钻蓝莓釉';
  }

  byId('book').onclick = () => {
    release();
    refreshAlbumUI();
    const entries = byId('entries');
    entries.textContent = '';
    function cell(text,r,g) {
      const item=document.createElement('div');
      item.textContent=text;
      if (r) {
        const seen=found.includes(r.pods ? r.id+':'+g : r.id);
        const icon=document.createElement('canvas');
        icon.width=icon.height=160;
        DurianEngine.thumbnail(icon,r,g);
        if (!seen) icon.className='locked';
        item.prepend(icon);
        item.style.border='2px '+(seen?'solid ':'dashed ')+(edges[g] && g ? edges[g] : '#c5a477');
      }
      entries.appendChild(item);
    }
    cell('款式');
    grades.forEach((name,g)=>cell(name+['',' ⚪',' 🟡',' 🔵'][g]));
    for (const r of results.slice(5)) {
      cell(r.title);
      grades.forEach((_,g)=>cell('',r,g));
    }
    for (const r of results.slice(0,5)) cell(r.title,r);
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
      guide.textContent = phase === 'crack' ? '按住等它裂开，再慢慢揉' : '往中间揉，把果肉挤出来';
      if (revealed) {
        const out = st.outcome;
        if (wallet.sold !== out.serial) {
          out.record = out.value-out.cost > wallet.best;
          wallet.sold = out.serial;
          wallet.rounds++;
          delete wallet.pending;
          credit(out, out.value);
        }
        if (wallet.bonusSerial === out.serial && !out.doubled) { out.value *= 2; out.doubled = true; }
        const canDouble = !out.doubled && out.value > 0 && wallet.bonusSerial !== out.serial;
        btnComment.textContent = canDouble ? '晒评拍卖 ×2' : (out.egg ? '晒彩蛋' : out.value < out.cost ? '晒翻车' : '晒收益');
        byId('quote').textContent = (out.record ? '破纪录！' : '') + '入账 ' + out.value + ' · ' + DurianEngine.profit(out) + (out.doubled ? '（贵宾×2）' : '');
        btnAgain.textContent = '下一颗 ›';
        btnAgain.disabled = false;
        for (let i=0;i<(out.pods||1);i++) discover(out,i);
        if (out.full) showToast('全钻石！每一房都是钻石');
        setTimeout(()=>{if(engine.phase==='revealed' && engine.outcome===out)DurianVideo.warm(engine);},160);
        Publish.saveSnapshot(engine.getSnapshot());
      }
    }
    byId('meterFill').style.transform = 'scaleX(' + (st.waitRelease ? 1 : pct/100) + ')';
    guide.hidden = phase === 'crack' && pct > 0;
    if (phase === 'squeeze') {
      const lots = st.outcome.lots.slice(0,st.count);
      if (lots.length) {
        discover(st.outcome,lots.length-1);
        const lot = lots[lots.length-1];
        const total = lots.reduce((sum,p) => sum+p.value,0);
        subtitle.textContent = lot.name + ' ' + lot.grams + 'g · 共 ' + total + ' 币';
      }
      guide.textContent = st.waitRelease ? '松手，再捏一下' : pct>=38 ? '往中间推，或换个位置捏' : '向内揉挤 · 双指也能捏';
    }
  }

  // 果体直接响应每根手指。
  const slots = new Map();
  let mouseDown = false;
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }
  function release() {
    slots.clear();
    mouseDown = false;
    if (engine) engine.onPointerUp();
  }
  canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (!engine) return;
    for (const t of Array.from(e.changedTouches)) {
      if (slots.size > 1) break;
      const slot = Array.from(slots.values()).includes(0) ? 1 : 0;
      slots.set(t.identifier, slot);
      engine.onPointerDown(...point(t), slot);
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    if (!engine) return;
    for (const t of Array.from(e.changedTouches)) {
      if (slots.has(t.identifier)) engine.onPointerMove(...point(t), slots.get(t.identifier));
    }
  }, { passive: false });
  for (const type of ['touchend', 'touchcancel']) {
    canvas.addEventListener(type, e => {
      for (const t of Array.from(e.changedTouches)) {
        if (!slots.has(t.identifier)) continue;
        const slot = slots.get(t.identifier);
        slots.delete(t.identifier);
        if (slots.size) engine.onPointerUp(slot);
        else release();
      }
    });
  }
  canvas.addEventListener('mousedown', e => {
    if (!engine || e.button !== 0) return;
    mouseDown = true;
    engine.onPointerDown(...point(e));
  });
  window.addEventListener('mousemove', e => {
    if (mouseDown) engine.onPointerMove(...point(e));
  });
  window.addEventListener('mouseup', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
  btnSound.addEventListener('click', function () {
    var next = !Sound.isEnabled();
    Sound.setEnabled(next);
    btnSound.setAttribute('aria-pressed', String(next));
    if (next) Sound.playCrunch(0.6);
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
      const stages={'准备':1,'混音':4,'编码音频':7,'封装':99};
      if(stages[mode]){
        movieProgress.value=stages[mode];
        movieStatus.textContent='正在'+mode+'…';
        return;
      }
      const pct = 8+Math.floor(90 * frame / count);
      movieProgress.value = pct;
      movieStatus.textContent =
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
    const canDouble = !out.doubled && out.value > 0 && wallet.bonusSerial !== out.serial;
    const draft = out.title + '，' + DurianEngine.profit(out) + '！你捏出什么榴莲了？';
    Publish.postComment(engine, draft, true, showToast).then(function (ok) {
      if (ok && canDouble && wallet.bonusSerial !== out.serial) {
        wallet.bonusSerial = out.serial;
        out.value *= 2;
        credit(out, out.value / 2);
        out.doubled = true;
        byId('quote').textContent = '贵宾拍卖 ×2 已生效 · ' + DurianEngine.profit(out);
        btnAgain.textContent = '下一颗 ›';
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
  let wallet = { market:0, rounds: 0, peak:500, coins: 500, best: 0, scans: 1, vip: false, berry: false };
  try {
    const parsed = JSON.parse(localStorage.getItem(walletKey));
    if (parsed) wallet = Object.assign(wallet, parsed);
  } catch (err) {}
  // 预览存档保留原有资产，提供一次新版放大镜体验。
  if (!IS_RELEASE && !wallet.lensTrial) {
    wallet.scans=Math.max(1,wallet.scans);
    wallet.lensTrial=true;
    saveWallet();
  }
  let balanceFrame;
  function showBalance(n) {
    byId('balance').textContent = '金币 ' + (n < 1e6 ? n.toLocaleString() : (n >= 1e8 ? (n/1e8).toFixed(2)+'亿' : (n/1e4).toFixed(1)+'万'));
  }
  function credit(out, amount) {
    const before = wallet.coins;
    wallet.coins += amount;
    const peak=wallet.peak;
    wallet.peak = Math.max(wallet.peak,wallet.coins);
    announceUnlock(peak);
    wallet.best = Math.max(wallet.best, out.value - out.cost);
    saveWallet();
    cancelAnimationFrame(balanceFrame);
    const start = performance.now();
    function tick() {
      const t = Math.min(1,(performance.now()-start)/720);
      showBalance(before + Math.round(amount*(1-(1-t)**3)));
      if (t<1) balanceFrame = requestAnimationFrame(tick);
    }
    tick();
  }
  showBalance(wallet.coins);
  function saveWallet() {
    try { localStorage.setItem(walletKey, JSON.stringify(wallet)); } catch (err) {}
  }

  const pendingAtLaunch=!!wallet.followPending;
  let followStatus=null;
  function unlockNight() {
    wallet.vip=true;
    delete wallet.followPending;
    saveWallet();
    byId('followModal').hidden=true;
    refreshAlbumUI();
    baskets.clear();
    if(!byId('shop').hidden)openShop();
    if(!byId('atlas').hidden)byId('chooseMarket').click();
    showToast('已解锁极光夜市和两款双层脆');
  }
  async function checkFollow() {
    if(wallet.vip)return;
    const mt=window.xhs?.miniTool;
    if(mt?.getFollowStatus && Date.now()<Date.UTC(2027,0,1)){
      try {
        const data=await Promise.race([mt.getFollowStatus({}),new Promise(resolve=>setTimeout(resolve,1200))]);
        followStatus=data?.follow_status ?? null;
      }catch{}
    }
    if(followStatus===1 || followStatus===2)unlockNight();
    else if(pendingAtLaunch)openFollowModal();
  }
  async function openFollowModal() {
    byId('followModal').hidden=false;
    paintMarket(byId('night'),markets[6]);
    const arrow=byId('followArrow');
    arrow.hidden=true;
    if(!wallet.followPending){wallet.followPending=true;saveWallet();}
    const claim=pendingAtLaunch && followStatus===null;
    byId('followSteps').textContent=claim ? '已从原笔记重新进入。关注后可确认领取。' :
      '在顶部菜单或作者头像关注作者，退出小游戏，再从原笔记进入领取。';
    byId('btnFollowDone').textContent=claim?'我已关注，领取夜市通行证':'记下奖励，下次进入领取';
    if(claim)return;
    try {
      const {menuButtons:b}=await window.xhs.miniTool.getWindowInfo();
      const avatar=b.me?.width>0 && b.me.height>0;
      const r=avatar?b.me:b.capsule;
      if(!r?.width)return;
      const x=r.left+r.width*(avatar ? .5 : .25);
      const left=Math.max(4,Math.min(innerWidth-174,x-82));
      arrow.style.left=left+'px';
      arrow.style.top=((r.bottom||r.top+r.height)+32)+'px';
      arrow.querySelector('b').style.left=(x-left)+'px';
      arrow.querySelector('span').textContent=avatar?'点头像关注作者':'点「···」关注作者';
      arrow.hidden=false;
    }catch{}
  }
  byId('btnVipFollow').onclick=openFollowModal;
  byId('btnFollowClose').onclick=()=>{byId('followModal').hidden=true;};
  byId('followModal').onclick=e=>{if(e.target===byId('followModal'))byId('followModal').hidden=true;};
  byId('btnFollowDone').onclick=()=>{
    if(pendingAtLaunch && followStatus===null){unlockNight();return;}
    wallet.followPending=true;saveWallet();
    byId('followModal').hidden=true;
    showToast('关注后请退出小游戏，从原笔记重新进入');
  };

  byId('gift').onclick = () => {
    if (wallet.berry || busyAction) return;
    busyAction = true;
    Publish.postComment(engine, '脆皮捏捏开榴莲太解压了，来领一个碎钻蓝莓脆皮试试！', false, showToast).then(ok => {
      if (!ok) { busyAction = false; return; }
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
    baskets.clear();lens.hidden=true;
    payload.rounds = wallet.rounds;
    wallet.pending = payload;
    wallet.coins -= payload.cost || 0;
    cancelAnimationFrame(balanceFrame);
    showBalance(wallet.coins);
    saveWallet();
    byId('shop').hidden = true;
    Publish.clearSnapshot();
    release();
    engine.reset(payload);
    Sound.playSquishPop(1.2);
  }

  let currentOffers = [];
  let scannedCurrent = false;

  const shelf=byId('shelf'),lens=byId('lens');
  let lensTimer,drag;
  function magnify(e){
    const tiles=Array.from(shelf.querySelectorAll('canvas'));
    const index=tiles.findIndex(tile=>{
      const box=tile.getBoundingClientRect();
      return e.clientX>=box.left-3 && e.clientX<=box.right+3;
    });
    if(index<0)return;
    const tile=tiles[index],box=tile.getBoundingClientRect();
    const x=Math.max(32,Math.min(128,(e.clientX-box.left)*160/box.width));
    const y=Math.max(52,Math.min(148,(e.clientY-box.top)*174/box.height));
    DurianEngine.flashlight(lens,tile,currentOffers[index],x,y);
    lens.style.left=Math.max(5,Math.min(innerWidth-117,e.clientX-56))+'px';
    lens.style.top=Math.max(4,e.clientY-162)+'px';
    lens.hidden=false;
    drag.index=index;
  }
  shelf.onpointerdown=e=>{
    if(!scannedCurrent)return;
    clearTimeout(lensTimer);
    drag={id:e.pointerId};
    shelf.setPointerCapture(e.pointerId);
    magnify(e);
  };
  shelf.onpointermove=e=>{if(drag?.id===e.pointerId)magnify(e);};
  shelf.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const button=shelf.children[drag.index];
    drag=null;
    lensTimer=setTimeout(()=>{lens.hidden=true;},750);
    if(button)button.click();
  };
  shelf.onpointercancel=()=>{drag=null;lens.hidden=true;};

  function renderShelfItems() {
    lens.hidden=true;
    shelf.textContent = '';
    for (const offer of currentOffers) {
      const item = document.createElement('button');
      const tile = document.createElement('canvas');
      tile.width = 160;
      tile.height = 174;
      DurianEngine.displayOffer(tile, offer);
      item.appendChild(tile);
      item.appendChild(document.createTextNode(offer.cost + ' 币'));

      shelf.appendChild(item);
      item.onclick = e => {
        if(scannedCurrent && e.detail)return;
        if (offer.vipOnly) {
          openFollowModal();
          return;
        }
        for (const other of shelf.children) other.classList.remove('selected');
        item.className = 'selected';
        const echo = offer.hollow;
        Sound.playSquishPop(echo ? 0.76 : 1.35);
        byId('clue').textContent = offer.flavor.name + (echo ? ' · 咚咚空响' : ' · 笃笃实响');
        byId('buy').disabled = wallet.coins < offer.cost + 100;
        byId('buy').textContent = byId('buy').disabled ? '需留 100 币周转' : '花 ' + offer.cost + ' 币开捏';
        byId('buy').onclick = () => startFruit(offer);
      };
    }
  }

  function refreshScanButton() {
    byId('btnScan').textContent = scannedCurrent ? '已开启 · 按住扫过三颗果' : wallet.scans > 0
      ? ('🔦 鉴宝手电筒（余 ' + wallet.scans + ' 次）')
      : '🔦 赞评领 +3 次鉴宝手电筒';
  }

  byId('btnScan').onclick = () => {
    if (scannedCurrent) {
      showToast('按住左右滑动，看上方放大镜');
      return;
    }
    if (wallet.scans > 0) {
      wallet.scans--;
      saveWallet();
      scannedCurrent = true;
      baskets.get(wallet.market).scanned=true;
      refreshScanButton();
      byId('buy').disabled=true;
      renderShelfItems();
      Sound.playGoldClink();
      byId('clue').textContent = '按住左右滑动，看上方放大镜';
      return;
    }
    if (busyAction) return;
    busyAction = true;
    Publish.postComment(engine, '来用鉴宝手电筒照一下今天的脆皮榴莲，希望能开出五房大爆肉！', false, showToast).then(ok => {
      if (!ok) { busyAction = false; return; }
      wallet.scans += 3;
      saveWallet();
      refreshScanButton();
      Sound.playGoldClink();
      showToast('已领取 +3 次鉴宝手电筒！再点一次立即透视');
      busyAction = false;
    });
  };

  const {markets,level} = DurianEngine;
  const baskets = new Map();
  function unlocked(m) {
    return m.exclusive ? wallet.vip : wallet.peak>=m.unlock;
  }
  function paintMarket(canvas,m) {
    const photo=DurianEngine.art.markets, ctx=canvas.getContext('2d');
    const w=photo.width/2,h=photo.height/3;
    const id=m.exclusive ? 0 : m.id;
    const crop=Math.min(h-6,(w-6)*canvas.height/canvas.width);
    ctx.drawImage(photo,(id%2)*w+3,Math.floor(id/2)*h+(h-crop)*.5,w-6,crop,0,0,canvas.width,canvas.height);
    if(m.exclusive){
      const sky=ctx.createLinearGradient(0,0,canvas.width,canvas.height);
      sky.addColorStop(0,'#13105bd9');sky.addColorStop(.55,'#007f99a1');sky.addColorStop(1,'#49298acc');
      ctx.fillStyle=sky;ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='white';
      for(let i=0;i<39;i++)ctx.fillRect(i*139%canvas.width,i*37%canvas.height,1+i%4,1+i%4);
    }
  }
  function announceUnlock(before) {
    if(level(before)===level(wallet.peak))return;
    const m=markets[level(wallet.peak)];
    wallet.newPlace=m.id;
    showToast('解锁「'+m.name+'」· 下一颗可换地图');
    Sound.playGoldClink();
    const button=byId('btnAgain');
    button.animate([{transform:'scale(.95)'},{transform:'scale(1.09)'},{transform:'scale(1)'}],{duration:510,iterations:2});
  }
  byId('chooseMarket').onclick=()=>{
    byId('atlas').hidden=false;
    const list=byId('places');
    list.replaceChildren();
    byId('journey').textContent='资产峰值 '+wallet.peak.toLocaleString()+' 币 · 已开通 '+markets.filter(unlocked).length+' / '+markets.length;
    for (const m of markets) {
      const card=document.createElement('button');
      const cover=document.createElement('canvas');
      cover.width=320;cover.height=m.exclusive?108:216;
      paintMarket(cover,m);
      const name=document.createElement('strong'),hint=document.createElement('small');
      const current=wallet.market===m.id;
      card.disabled=!unlocked(m) && !m.exclusive;
      if(current)card.className='active';
      name.textContent=(current?'✓ ':'')+m.name;
      hint.textContent=unlocked(m)?m.price.toLocaleString()+' 币起'+(current?' · 当前':''):
        m.exclusive?'关注作者领取':'峰值 '+m.unlock.toLocaleString()+' 币解锁';
      card.append(cover,name,hint);
      list.appendChild(card);
      card.onclick=()=>{
        if(!unlocked(m)){openFollowModal();return;}
        wallet.market=m.id;
        saveWallet();
        byId('atlas').hidden=true;
        openShop();
      };
    }
    wallet.newPlace=null;saveWallet();
    byId('chooseMarket').textContent='换地图 ›';
  };
  byId('closeAtlas').onclick=()=>{byId('atlas').hidden=true;};

  function openShop() {
    const m=markets[wallet.market] || markets[0];
    const shop=byId('shop');
    shop.style.setProperty('--ink',m.ink);
    shop.style.setProperty('--tint',m.tint);
    paintMarket(byId('panorama'),m);
    byId('coins').textContent=wallet.coins.toLocaleString()+' 金币';
    byId('marketName').textContent=m.name;
    byId('chooseMarket').textContent=wallet.newPlace?'新地图已开 ›':'换地图 ›';
    const next=markets[level(wallet.peak)+1];
    byId('record').textContent=wallet.newPlace ? '新解锁 · '+markets[wallet.newPlace].name :
      next && !next.exclusive ? '再赚 '+(next.unlock-wallet.coins).toLocaleString()+' 币解锁'+next.name :
      DurianEngine.rank(found.length).title+' · 采购之旅已通关';
    byId('free').hidden = wallet.coins >= 200;
    shop.hidden=false;
    byId('buy').disabled=true;
    byId('buy').textContent='点榴莲挑选下一颗';
    if(!baskets.has(m.id)){
      const offers=DurianEngine.offers(!!wallet.vip,m.id,wallet.rounds);
      if(wallet.berry && !m.exclusive)offers[0].flavor=DurianEngine.berry;
      baskets.set(m.id,{offers,scanned:false});
    }
    const basket=baskets.get(m.id);
    currentOffers=basket.offers;
    scannedCurrent=basket.scanned;
    byId('clue').textContent=scannedCurrent?'按住左右滑动，看上方放大镜':'轻敲听声 · 用手电筒照一照';
    refreshScanButton();
    renderShelfItems();
  }
  byId('free').onclick = () => startFruit(wallet.berry ? { cost:0, quality:0, flavor:DurianEngine.berry } : null);
  btnAgain.onclick = () => { if (!busyAction) openShop(); };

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
    if(window.requestIdleCallback) window.requestIdleCallback(DurianVideo.preload,{timeout:2400});
    else setTimeout(DurianVideo.preload,1100);
    window.addEventListener('resize', () => engine.resize());
    bootFallback.hidden = true;
    Publish.loadSnapshot().then(saved => {
      if (wallet.pending) engine.reset(wallet.pending);
      else if (!wallet.sold || saved && saved.outcome && saved.outcome.serial === wallet.sold) engine.restoreResult(saved);
      if (wallet.rounds && !wallet.pending && engine.phase !== 'revealed') openShop();
      else if (!pendingAtLaunch && engine.phase !== 'revealed') maybeShowPoll();
      checkFollow();
    });
  }).catch(() => {
    bootFallback.textContent = '榴莲加载失败，点这里重试';
    bootFallback.addEventListener('click', () => window.location.reload());
  });
})();
