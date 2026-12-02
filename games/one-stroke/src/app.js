'use strict';

(function () {
  const get = id => document.getElementById(id);
  const board = get('board');
  const ink = board.getContext('2d');
  const postcard = get('postcard');
  const geometry = get('reference-path');
  const deck = window.strokeDeck;
  const platform = window.xhs && window.xhs.miniTool;
  const primary = get('primary');
  const retry = get('retry');
  const cards = get('cards');
  const overlay = get('overlay');
  const originalColor = '#ad4233';
  const playerColor = '#234a40';
  const width = 360;
  const height = 324;
  const passScore = 50;
  const progressBoard = 1;
  const submitted = {};
  const attemptsKey = 'one-stroke:' + deck.id + ':submitted';
  const rankToggle = get('rank-toggle');
  const ranks = get('ranks');
  const rankStatus = get('rank-status');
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
    get('number').textContent = index < 0 ? '热身 · 不计分' : '第' + (index + 1) + '封 · ' + ('0' + (index + 1)).slice(-2) + ' / ' + ('0' + deck.questions.length).slice(-2);
    active = null;
    drawing = [];
    state('ready');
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
    ink.clearRect(0, 0, width, height);
    if (mode === 'result') line(ink, reference, originalColor, 3.5);
    line(ink, drawing, playerColor, 3);
  }

  function state(next) {
    mode = next;
    get('cover').hidden = next !== 'ready';
    retry.hidden = next !== 'result' && (next !== 'draw' || active !== null || !drawing.length);
    cards.hidden = next !== 'result' || index < 0;
    get('skip').hidden = index >= 0 || next === 'result' || active !== null;
    const last = index === deck.questions.length - 1;
    const labels = {
      ready: [question().name, '等一笔落在纸上', '看一遍', '封存中'],
      showing: ['看这一笔', '', '演示中', '墨迹渐隐'],
      draw: ['轮到你了', '一笔画完', '交卷揭晓', '记忆稿'],
    }[next] || [index < 0 ? '练习完成' : '复刻 ' + result.score + ' 分', index < 0 ? '' : result.label, index < 0 ? '开始第一封' : last ? '从第一封再来' : '下一封', '红：原线　绿：你的线'];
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
      ink.clearRect(0, 0, width, height);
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
    const point = {
      x: Math.max(0, Math.min(width, width * (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(height, height * (event.clientY - bounds.top) / bounds.height))
    };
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
    if (gap >= 24) return 0;
    const position = 1 - Math.max(0, gap - 5) / 19;
    const direction = own.dx * target.dx + own.dy * target.dy;
    return position * Math.max(0, Math.min(1, (direction - .5) / .4));
  }

  function align(own, target) {
    const columns = target.length + 1;
    const weights = new Float64Array(columns);
    const covered = new Uint16Array(columns);
    for (const point of own) {
      let diagonalWeight = 0;
      let diagonalCovered = 0;
      for (let column = 1; column < columns; column++) {
        const aboveWeight = weights[column];
        const aboveCovered = covered[column];
        if (weights[column - 1] > aboveWeight) {
          weights[column] = weights[column - 1];
          covered[column] = covered[column - 1];
        }
        const quality = matchQuality(point, target[column - 1]);
        if (diagonalWeight + quality > weights[column]) {
          weights[column] = diagonalWeight + quality;
          covered[column] = diagonalCovered + (quality >= .5 ? 1 : 0);
        }
        diagonalWeight = aboveWeight;
        diagonalCovered = aboveCovered;
      }
    }
    return { fit: weights[target.length] / target.length, coverage: covered[target.length] / target.length };
  }

  function grade(stroke, original) {
    const own = withTangents(sampled(stroke));
    const target = sampled(original);
    const forward = align(own, withTangents(target));
    const backward = align(own, withTangents(target.reverse()));
    const best = forward.fit >= backward.fit ? forward : backward;
    const length = points => points.reduce((total, point, step) => step ? total + distance(points[step - 1], point) : total, 0);
    const completeness = Math.min(1, best.coverage / .75, length(stroke) / (.75 * length(original)));
    return Math.round(100 * Math.pow(best.fit, 1.65) * completeness);
  }

  function startFirst() { index = 0; loadQuestion(); }
  get('skip').addEventListener('click', startFirst);

  board.addEventListener('pointerdown', event => {
    if (mode !== 'draw' || active !== null || drawing.length || event.button !== 0) return;
    active = event.pointerId;
    board.setPointerCapture(active);
    get('skip').hidden = true;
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
      if (index >= 0) {
        const id = question().id;
        const score = grade(drawing, reference);
        result = { score, label: score < passScore ? '未达标 · 50 分通过' : submitted[id] ? '练习通过' : attemptsReady ? '首笔通过' : '通过' };
        submitted[id] = true;
        saveAttempts();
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
    get('feedback').textContent = open && get('native-actions').hidden ? '可截图留存' : '';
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
      if (Object.keys(submitted).length) saveAttempts();
    } catch (error) { return; }
  }

  function saveAttempts() {
    if (!platform || !attemptsReady) return;
    const data = JSON.stringify(submitted);
    attemptWrites = attemptWrites.then(() => platform.setStorage({ key: attemptsKey, data })).catch(() => {});
  }

  function rankError(error) {
    if (error && (error.errCode === 1005 || error.errCode === 10003)) {
      rankEnabled = false;
      rankToggle.hidden = true;
      rankToggle.setAttribute('aria-expanded', 'false');
      ranks.hidden = true;
    }
  }

  async function submitProgress() {
    if (!rankEnabled || rankWriting || progress <= sentProgress) return;
    const score = progress;
    rankWriting = true;
    try {
      const reply = await platform.submitScore({ board: progressBoard, score });
      sentProgress = Math.max(score, reply.score);
      if (!Number.isFinite(sentProgress)) sentProgress = score;
    } catch (error) {
      rankError(error);
      if (error && error.errCode === 2004) sentProgress = score;
    } finally {
      rankWriting = false;
      if (progress > score) submitProgress();
    }
  }

  function showRanks(entries) {
    const list = get('rank-list');
    list.textContent = '';
    for (const entry of entries) {
      if (!Number.isInteger(entry.score) || !deck.questions[entry.score - 1]) continue;
      const row = document.createElement('li');
      row.value = entry.rank;
      row.textContent = (entry.nickname || '匿名玩家') + ' · 第 ' + entry.score + ' 封';
      list.appendChild(row);
    }
    rankStatus.textContent = list.children.length ? '最高交卷进度 · 前 100 名' : '还没有玩家上榜';
  }

  async function loadRanks() {
    if (!rankEnabled || rankReading || Date.now() - rankReadAt < 30000) return;
    rankReading = true;
    rankStatus.textContent = '正在读取榜单…';
    try {
      for (const delay of [500, 1000, 0]) {
        try {
          const reply = await platform.getRankList({ board: progressBoard, period: 'all' });
          showRanks(reply.data);
          rankReadAt = Date.now();
          return;
        } catch (error) {
          if (!delay || ranks.hidden || !error || error.errCode !== 2002) throw error;
          await new Promise(resolve => setTimeout(resolve, delay));
          if (ranks.hidden || !rankEnabled) return;
        }
      }
    } catch (error) {
      rankError(error);
      rankStatus.textContent = '暂时读不到榜单，请稍后再试';
    } finally { rankReading = false; }
  }

  rankToggle.addEventListener('click', () => {
    ranks.hidden = !ranks.hidden;
    rankToggle.setAttribute('aria-expanded', String(!ranks.hidden));
    if (!ranks.hidden) loadRanks();
  });

  function mediaControls() {
    get('post').hidden = !has('postNote');
    get('save').hidden = !(clientVersion >= 9420 && has('saveImageToPhotosAlbum'));
    get('native-actions').hidden = get('post').hidden && get('save').hidden;
  }

  async function sendCard(post) {
    const buttons = [get('post'), get('save')];
    const feedback = get('feedback');
    if (buttons.some(button => button.disabled)) return;
    buttons.forEach(button => { button.disabled = true; });
    if (!session.share_intent) record('share_intent');
    feedback.textContent = '正在准备明信片…';
    try {
      const image = postcard.toDataURL('image/png');
      if (post) {
        await platform.postNote({ title: '我寄出了一笔日常', content: showAnswer ? question().note : '这是我记住的那一笔。换你来？', mediaInfo: { image_resources: [{ url: image }] } });
        feedback.textContent = '已返回一笔复刻';
      } else {
        await platform.saveImageToPhotosAlbum({ filePath: image });
        feedback.textContent = '明信片已存入相册';
      }
    } catch (error) { feedback.textContent = '未完成，可以重试或截图留存'; }
    finally { buttons.forEach(button => { button.disabled = false; }); }
  }
  get('post').addEventListener('click', () => sendCard(true));
  get('save').addEventListener('click', () => sendCard(false));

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
    rankToggle.hidden = !rankEnabled;
    submitProgress();
    if (clientVersion >= 9490 && has('getWindowInfo')) {
      const measure = async () => { try { setWindow(await platform.getWindowInfo()); } catch (error) { return; } };
      window.addEventListener('resize', measure);
      measure();
    }
  }

  if (!ink) { get('detail').textContent = '当前环境无法打开画板'; return; }
  ink.scale(2, 2);
  loadQuestion();
  record('open');
  mediaControls();
  setupPlatform();
}());