'use strict';

(function () {
  const get = id => document.getElementById(id);
  const board = get('board');
  const startPoint = get('start-point');
  const ink = board.getContext('2d');
  const postcard = get('postcard');
  const geometry = get('reference-path');
  const deck = window.strokeDeck;
  const platform = window.xhs && window.xhs.miniTool;
  const primary = get('primary');
  const retry = get('retry');
  const cards = get('cards');
  const overlay = get('overlay');
  const cardActions = get('native-actions');
  const cardButtons = Array.from(cardActions.querySelectorAll('button'));
  const originalColor = '#ad4233';
  const playerColor = '#234a40';
  const width = 360;
  const height = 324;
  const mobileBoard = window.matchMedia('(max-width: 540px)');
  const passScore = 50;
  const progressBoard = 1;
  const submitted = {};
  const attemptsKey = 'one-stroke:' + deck.id + ':submitted';
  const rankToggle = get('rank-toggle');
  const ranks = get('ranks');
  const rankStatus = get('rank-status');
  const rankList = get('rank-list');
  let boardZoom = 1;
  let boardLeft = 0;
  let boardTop = 0;
  let attemptsReady = !window.xhs;
  let attemptWrites = Promise.resolve();
  let rankEnabled = false;
  let rankWriting = false;
  let rankReading = false;
  let progress = 0;
  let sentProgress = 0;
  let rankReadAt = 0;
  let index = -1;
  let demoToken = 0;
  let reference = [];
  let drawing = [];
  const session = {};
  let mode = '';
  let active = null;
  let result;
  let showAnswer = false;
  let clientVersion = 0;
  let lastFocus;

  function record(event) {
    session[event] = true;
    document.dispatchEvent(new CustomEvent('stroke:metric', { detail: { event, question: question().id, deck: deck.id } }));
  }

  function question() { return deck.questions[index] || deck.practice; }

  function loadQuestion() {
    demoToken++;
    geometry.setAttribute('d', question().path);
    const length = geometry.getTotalLength();
    const count = Math.ceil(length / 2);
    reference = Array.from({ length: count + 1 }, (_, step) => geometry.getPointAtLength(length * step / count));
    fitBoard();
    get('number').textContent = index < 0 ? '热身 · 练习' : '第' + (index + 1) + '封 · ' + ('0' + (index + 1)).slice(-2) + ' / ' + ('0' + deck.questions.length).slice(-2);
    active = null;
    drawing = [];
    state('ready');
  }

  function fitBoard() {
    boardZoom = 1;
    boardLeft = 0;
    if (mobileBoard.matches) {
      const bounds = geometry.getBBox();
      // Keep the route away from the container's edge-swipe areas.
      const leftInset = 64;
      const rightInset = 48;
      const verticalInset = 12;
      const maxVerticalOffset = Math.max(Math.abs(bounds.y - height / 2), Math.abs(bounds.y + bounds.height - height / 2));
      boardZoom = Math.min(1.2, (width - leftInset - rightInset) / bounds.width,
        (height / 2 - verticalInset) / maxVerticalOffset);
      const centeredLeft = width * (1 - boardZoom) / 2;
      const leftLimit = leftInset - bounds.x * boardZoom;
      const rightLimit = width - rightInset - (bounds.x + bounds.width) * boardZoom;
      boardLeft = Math.max(leftLimit, Math.min(centeredLeft, rightLimit));
    }
    boardTop = height * (1 - boardZoom) / 2;
    ink.setTransform(2 * boardZoom, 0, 0, 2 * boardZoom, 2 * boardLeft, 2 * boardTop);
    const start = reference[0];
    const startX = (start.x * boardZoom + boardLeft) / width;
    startPoint.style.left = startX * 100 + '%';
    startPoint.style.top = (start.y * boardZoom + boardTop) / height * 100 + '%';
    startPoint.classList.toggle('label-left', startX > .75);
  }

  function clearBoard() {
    ink.clearRect(-boardLeft / boardZoom, -boardTop / boardZoom, width / boardZoom, height / boardZoom);
  }

  function line(context, points, color, size) {
    if (!points.length) return;
    context.beginPath();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = color;
    context.lineWidth = size;
    context.moveTo(points[0].x, points[0].y);
    for (let step = 1; step < points.length; step++) context.lineTo(points[step].x, points[step].y);
    if (points.length === 1) context.lineTo(points[0].x + .01, points[0].y);
    context.stroke();
  }

  function render() {
    clearBoard();
    if (mode === 'result') line(ink, reference, originalColor, 3.5);
    line(ink, drawing, playerColor, 3);
  }

  function state(next) {
    mode = next;
    get('cover').hidden = next !== 'ready';
    startPoint.hidden = next !== 'draw' || drawing.length > 0;
    retry.hidden = next !== 'result' && (next !== 'draw' || active !== null || !drawing.length);
    cards.hidden = next !== 'result' || index < 0;
    get('skip').hidden = index >= 0 || next === 'result' || active !== null;
    const last = index === deck.questions.length - 1;
    const labels = {
      ready: [question().name, '等一笔落在纸上', '看一遍', '封存中'],
      showing: ['看这一笔', '', '演示中', '墨迹渐隐'],
      draw: ['轮到你了', drawing.length ? '交卷后看分数' : '从圆点落笔，一笔画完', '交卷揭晓', '记忆稿'],
    }[next] || ['复刻 ' + result.score + ' 分', result.label, index < 0 ? '开始第一封' : last ? '从第一封再来' : '下一封', '红：原线　绿：你的线'];
    get('status').textContent = labels[0];
    get('detail').textContent = labels[1];
    primary.textContent = labels[2];
    get('sheet').textContent = labels[3];
    primary.disabled = next === 'showing' || (next === 'draw' && !validDrawing());
    render();
  }

  function demo() {
    const token = ++demoToken;
    state('showing');
    const duration = question().duration;
    let previous;
    let elapsed = 0;
    function frame(time) {
      if (token !== demoToken) return;
      elapsed += previous === undefined ? 0 : Math.min(time - previous, 70);
      previous = time;
      if (elapsed >= duration + 1000) { state('draw'); return; }
      clearBoard();
      const last = Math.min(reference.length - 1, Math.floor(elapsed / duration * (reference.length - 1)));
      const first = Math.max(0, Math.ceil((elapsed - 1000) / duration * (reference.length - 1)));
      for (let band = 0; band < 8; band++) {
        const from = Math.ceil((elapsed - 1000 + band * 125) / duration * (reference.length - 1));
        const to = Math.ceil((elapsed - 875 + band * 125) / duration * (reference.length - 1));
        const end = Math.min(last, to);
        const begin = Math.max(first, from);
        if (end < begin) continue;
        ink.globalAlpha = (band + 1) / 8;
        line(ink, reference.slice(begin, end + 1), originalColor, 3.5);
      }
      ink.globalAlpha = 1;
      if (elapsed < duration) line(ink, [reference[last]], originalColor, 9);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function distance(left, right) { return Math.hypot(left.x - right.x, left.y - right.y); }

  function validDrawing() {
    return drawing.length > 1 && drawing.some(point => distance(point, drawing[0]) >= 12);
  }

  function append(event) {
    const bounds = board.getBoundingClientRect();
    const x = Math.max(0, Math.min(width, width * (event.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(height, height * (event.clientY - bounds.top) / bounds.height));
    const point = { x: (x - boardLeft) / boardZoom, y: (y - boardTop) / boardZoom };
    const previous = drawing[drawing.length - 1];
    if (!previous || distance(previous, point) >= 1.5) drawing.push(point);
  }

  function sampled(points) {
    const lengths = [0];
    for (let step = 1; step < points.length; step++) lengths.push(lengths[step - 1] + distance(points[step], points[step - 1]));
    let edge = 1;
    return Array.from({ length: 112 }, (_, step) => {
      const target = lengths[lengths.length - 1] * step / 111;
      while (lengths[edge] < target && edge < lengths.length - 1) edge++;
      const from = points[edge - 1];
      const to = points[edge];
      const ratio = (target - lengths[edge - 1]) / (lengths[edge] - lengths[edge - 1] || 1);
      return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
    });
  }

  function withTangents(points) {
    return points.map((point, index) => {
      const before = points[Math.max(0, index - 2)];
      const after = points[Math.min(points.length - 1, index + 2)];
      const length = distance(before, after);
      return { x: point.x, y: point.y, dx: length ? (after.x - before.x) / length : 0, dy: length ? (after.y - before.y) / length : 0 };
    });
  }

  function matchQuality(own, target) {
    const gap = distance(own, target);
    const position = Math.max(0, 1 - Math.max(0, gap - 6) / 34);
    const direction = Math.max(0, own.dx * target.dx + own.dy * target.dy);
    return position * (.4 + .6 * direction);
  }

  function align(own, target) {
    const columns = target.length + 1;
    const weights = new Float64Array(columns);
    for (const point of own) {
      let diagonalWeight = 0;
      for (let column = 1; column < columns; column++) {
        const aboveWeight = weights[column];
        const quality = matchQuality(point, target[column - 1]);
        weights[column] = Math.max(aboveWeight, weights[column - 1], diagonalWeight + quality);
        diagonalWeight = aboveWeight;
      }
    }
    return weights[target.length] / target.length;
  }

  function smooth(points) {
    return points.map((point, index) => {
      if (index < 2 || index >= points.length - 2) return point;
      const left = points[index - 2];
      const before = points[index - 1];
      const after = points[index + 1];
      const right = points[index + 2];
      return {
        x: (left.x + 2 * before.x + 3 * point.x + 2 * after.x + right.x) / 9,
        y: (left.y + 2 * before.y + 3 * point.y + 2 * after.y + right.y) / 9
      };
    });
  }

  function strokeLength(points) {
    return points.reduce((total, point, index) => index ? total + distance(points[index - 1], point) : total, 0);
  }

  function grade(stroke, original) {
    // Smooth at equal distances so slow finger movement doesn't get extra weight.
    const smoothed = smooth(sampled(stroke));
    const own = withTangents(sampled(smoothed));
    const target = sampled(original);
    const forward = align(own, withTangents(target));
    const backward = align(own, withTangents(target.reverse()));
    const lengthRatio = strokeLength(smoothed) / strokeLength(original);
    const lengthFit = Math.min(1, lengthRatio / .85, 1.25 / lengthRatio);
    return Math.round(100 * Math.pow(Math.max(forward, backward), 1.2) * lengthFit);
  }

  function startFirst() { index = 0; loadQuestion(); }
  get('skip').addEventListener('click', startFirst);

  board.addEventListener('pointerdown', event => {
    if (mode !== 'draw' || active !== null || drawing.length || event.button !== 0) return;
    active = event.pointerId;
    board.setPointerCapture(active);
    get('skip').hidden = true;
    startPoint.hidden = true;
    append(event);
    render();
  });
  board.addEventListener('pointermove', event => {
    if (active !== event.pointerId) return;
    append(event);
    render();
  });
  function endStroke(event) {
    if (active !== event.pointerId) return;
    if (event.type === 'pointerup') append(event);
    active = null;
    if (event.type !== 'pointerup' || !validDrawing()) drawing = [];
    state('draw');
  }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(event => board.addEventListener(event, endStroke));

  primary.addEventListener('click', () => {
    if (mode === 'ready') demo();
    else if (mode === 'draw' && validDrawing()) {
      const id = question().id;
      const score = grade(drawing, reference);
      const passLabel = index < 0 ? '通过' : submitted[id] ? '练习通过' : attemptsReady ? '首笔通过' : '通过';
      result = { score, label: score < passScore ? '未达标 · 50 分通过' : passLabel };
      if (index >= 0) {
        submitted[id] = true;
        saveAttempts();
        showMyProgress();
        progress = Math.max(progress, index + 1);
        submitProgress();
        if (!session.first_submit) record('first_submit');
      }
      state('result');
    } else if (mode === 'result') {
      if (index < 0) { startFirst(); return; }
      if (index === 0 && !session.next_start) record('next_start');
      index = (index + 1) % deck.questions.length;
      if (index === 0) loadQuestion();
      else { loadQuestion(); demo(); }
    }
  });
  retry.addEventListener('click', () => { if (active === null) { drawing = []; state('draw'); } });

  function drawCard() {
    const context = postcard.getContext('2d');
    context.fillStyle = '#e8efe7';
    context.fillRect(0, 0, 720, 900);
    context.fillStyle = '#fbfcf3';
    context.fillRect(26, 26, 668, 848);
    context.strokeStyle = '#8da597';
    context.strokeRect(40, 40, 640, 820);
    function text(value, x, y, font, color) {
      context.font = font;
      context.fillStyle = color;
      context.fillText(value, x, y);
    }
    text(deck.title + ' / VOL. 01', 72, 92, 'bold 25px sans-serif', originalColor);
    text(showAnswer ? question().name : '看一遍，你能画回来吗？', 70, 165, 'bold 48px serif', playerColor);
    for (let row = 234; row < 657; row += 23) {
      for (let col = 76; col < 652; col += 23) {
        context.fillStyle = '#ccd8c9';
        context.fillRect(col, row, 2, 2);
      }
    }
    context.save();
    context.translate(72, 184);
    context.scale(1.6, 1.6);
    if (showAnswer) line(context, reference, originalColor, 4);
    line(context, drawing, playerColor, 3.5);
    context.restore();
    text(question().note, 72, 741, 'bold 34px serif', playerColor);
    text(showAnswer ? '复刻 ' + result.score + ' 分' : '第 ' + (index + 1) + ' 封  /  这是我记住的样子', 72, 791, '23px sans-serif', playerColor);
    text('一笔复刻', 72, 830, 'bold 20px sans-serif', originalColor);
    get('invite').setAttribute('aria-pressed', String(!showAnswer));
    get('compare').setAttribute('aria-pressed', String(showAnswer));
  }

  function toggleCard(answer) { showAnswer = answer; drawCard(); }
  function setCardOpen(open) {
    overlay.hidden = !open;
    get('feedback').textContent = open && cardActions.hidden ? '可截图留存' : '';
    if (open) { lastFocus = document.activeElement; toggleCard(false); get('close').focus(); }
    else if (lastFocus) lastFocus.focus();
  }
  cards.addEventListener('click', () => { if (!session.card_open) record('card_open'); setCardOpen(true); });
  get('invite').addEventListener('click', () => toggleCard(false));
  get('compare').addEventListener('click', () => toggleCard(true));
  get('close').addEventListener('click', () => setCardOpen(false));
  overlay.addEventListener('click', event => { if (event.target === overlay) setCardOpen(false); });
  overlay.addEventListener('keydown', event => {
    if (event.key === 'Escape') setCardOpen(false);
    if (event.key !== 'Tab') return;
    const buttons = Array.from(overlay.querySelectorAll('button')).filter(button => !button.hidden && !button.disabled);
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  function has(method) { return platform && typeof platform[method] === 'function'; }

  async function restoreAttempts() {
    if (clientVersion < 9460 || !has('getStorage') || !has('setStorage')) return;
    try {
      const { data } = await platform.getStorage({ key: attemptsKey });
      const previous = data === '' || data === null ? {} : JSON.parse(data);
      if (!previous || typeof previous !== 'object' || Array.isArray(previous)) return;
      deck.questions.forEach(({ id }) => { if (previous[id] === true) submitted[id] = true; });
      attemptsReady = true;
      showMyProgress();
      if (Object.keys(submitted).length) saveAttempts();
    } catch (error) { return; }
  }

  function saveAttempts() {
    if (!platform || !attemptsReady) return;
    const data = JSON.stringify(submitted);
    attemptWrites = attemptWrites.then(() => platform.setStorage({ key: attemptsKey, data })).catch(() => {});
  }

  function showMyProgress() {
    const last = deck.questions.reduce((latest, entry, position) => submitted[entry.id] ? position + 1 : latest, 0);
    get('my-progress').textContent = last ? '已交卷至第 ' + last + ' 封' : '还没有正式关交卷';
  }

  function rankError(error) {
    if (!error || (error.errCode !== 1005 && error.errCode !== 10003)) return false;
    rankEnabled = false;
    rankToggle.textContent = '我的进度';
    rankList.hidden = true;
    rankStatus.textContent = '当前版本未开通小红书排行榜';
    return true;
  }

  async function submitProgress() {
    if (!rankEnabled || rankWriting || progress <= sentProgress) return;
    const score = progress;
    rankWriting = true;
    try {
      const reply = await platform.submitScore({ board: progressBoard, score });
      sentProgress = Math.max(score, reply.score);
      if (!Number.isFinite(sentProgress)) sentProgress = score;
      rankReadAt = 0;
      if (!ranks.hidden) loadRanks();
    } catch (error) {
      rankError(error);
      if (error && error.errCode === 2004) sentProgress = score;
    } finally {
      rankWriting = false;
      if (progress > score) submitProgress();
    }
  }

  function showRanks(entries) {
    rankList.textContent = '';
    for (const entry of entries) {
      if (!Number.isInteger(entry.score) || !deck.questions[entry.score - 1]) continue;
      const row = document.createElement('li');
      row.value = entry.rank;
      row.textContent = (entry.nickname || '匿名玩家') + ' · 第 ' + entry.score + ' 封';
      rankList.appendChild(row);
    }
    rankList.hidden = !rankList.children.length;
    rankStatus.textContent = rankList.hidden ? '还没有玩家上榜' : '最高交卷进度 · 前 100 名';
  }

  async function loadRanks() {
    if (!rankEnabled || rankReading || Date.now() - rankReadAt < 30000) return;
    const progressAtRead = sentProgress;
    rankReading = true;
    rankStatus.textContent = '正在读取榜单…';
    try {
      for (const delay of [500, 1000, 0]) {
        try {
          const reply = await platform.getRankList({ board: progressBoard, period: 'all' });
          if (!rankEnabled) return;
          showRanks(reply.data);
          if (sentProgress === progressAtRead) rankReadAt = Date.now();
          return;
        } catch (error) {
          if (!delay || ranks.hidden || !error || error.errCode !== 2002) throw error;
          await new Promise(resolve => setTimeout(resolve, delay));
          if (ranks.hidden || !rankEnabled) return;
        }
      }
    } catch (error) {
      if (!rankError(error)) rankStatus.textContent = '暂时读不到榜单，请稍后再试';
    } finally {
      rankReading = false;
      if (!ranks.hidden && sentProgress !== progressAtRead) loadRanks();
    }
  }

  rankToggle.addEventListener('click', () => {
    ranks.hidden = !ranks.hidden;
    rankToggle.setAttribute('aria-expanded', String(!ranks.hidden));
    if (!ranks.hidden) loadRanks();
  });

  function mediaControls() {
    get('comment').hidden = !window.xhs;
    get('post').hidden = !has('postNote');
    get('save').hidden = !(clientVersion >= 9420 && has('saveImageToPhotosAlbum'));
    cardActions.hidden = cardButtons.every(button => button.hidden);
  }

  async function sendCard(action) {
    const feedback = get('feedback');
    if (cardButtons.some(button => button.disabled)) return;
    if (action === 'comment' && !(clientVersion >= 9490 && has('writeTempFile') && has('interactionOpenApi'))) {
      feedback.textContent = clientVersion > 0 && clientVersion < 9490
        ? '请升级到小红书 9.49 或以上版本'
        : '当前入口暂不支持发评论，可从挂载小工具的笔记进入后重试';
      return;
    }
    cardButtons.forEach(button => { button.disabled = true; });
    if (!session.share_intent) record('share_intent');
    feedback.textContent = '正在准备明信片…';
    try {
      const image = postcard.toDataURL('image/png');
      const content = showAnswer ? question().note : '这是我记住的那一笔。换你来？';
      if (action === 'comment') {
        const { filePath } = await platform.writeTempFile({ data: image });
        if (!filePath) throw new Error('Missing temporary image path');
        const reply = await platform.interactionOpenApi({
          payload: {
            action: 'post_comment',
            content,
            media_bean: [{ media_type: 'image', cover_image_url: filePath }]
          },
          saveToAlbum: false
        }).catch(() => null);
        feedback.textContent = reply && reply.routed
          ? '已打开评论编辑器'
          : '当前入口打不开评论区，请从挂载小工具的笔记进入后重试';
      } else if (action === 'post') {
        await platform.postNote({ title: '我寄出了一笔日常', content, mediaInfo: { image_resources: [{ url: image }] } });
        feedback.textContent = '已返回一笔复刻';
      } else {
        await platform.saveImageToPhotosAlbum({ filePath: image });
        feedback.textContent = '明信片已存入相册';
      }
    } catch (error) { feedback.textContent = '未完成，可以重试或截图留存'; }
    finally { cardButtons.forEach(button => { button.disabled = false; }); }
  }
  cardButtons.forEach(button => button.addEventListener('click', () => sendCard(button.id)));

  function setWindow(info) {
    if (!info) return;
    const buttons = info.menuButtons || {};
    const visible = rect => rect && rect.width > 0 && rect.height > 0;
    const rects = visible(buttons.capsule) ? [buttons.capsule] : [buttons.back, buttons.me, buttons.share].filter(visible);
    const safeTop = (info.safeArea && info.safeArea.top) || 0;
    const top = rects.reduce((value, rect) => Math.max(value, rect.bottom), safeTop);
    document.documentElement.style.setProperty('--content-top', Math.max(24, top + 8) + 'px');
  }

  async function setupPlatform() {
    if (!platform) return;
    let launch = window.xhs.launchOptions;
    setWindow(launch && launch.miniToolEnv && launch.miniToolEnv.windowInfo);
    function readVersion(options) {
      const env = options && options.miniToolEnv;
      const build = env && env.buildVersion;
      return /^[1-9]\d{6,}$/.test(String(build)) && Number.isSafeInteger(Number(build)) ? Math.floor(Number(build) / 1000) : 0;
    }
    clientVersion = readVersion(launch);
    if (!clientVersion && has('getLaunchOptions')) {
      try { launch = await platform.getLaunchOptions(); clientVersion = readVersion(launch); } catch (error) { clientVersion = 0; }
    }
    mediaControls();
    restoreAttempts();
    rankEnabled = clientVersion >= 9510 && has('submitScore') && has('getRankList');
    if (rankEnabled) {
      rankToggle.textContent = '交卷进度榜';
      if (!ranks.hidden) loadRanks();
    }
    else if (clientVersion > 0 && clientVersion < 9510) rankStatus.textContent = '小红书 9.51 及以上可查看排行榜';
    submitProgress();
    if (clientVersion >= 9490 && has('getWindowInfo')) {
      const measure = async () => { try { setWindow(await platform.getWindowInfo()); } catch (error) { return; } };
      window.addEventListener('resize', measure);
      measure();
    }
  }

  if (!ink) { get('detail').textContent = '当前环境无法打开画板'; return; }
  window.addEventListener('resize', () => {
    fitBoard();
    if (mode !== 'showing') render();
  });
  loadQuestion();
  record('open');
  mediaControls();
  setupPlatform();
}());