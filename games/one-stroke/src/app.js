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
  let index = 0;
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

  function question() { return deck.questions[index]; }

  function loadQuestion() {
    geometry.setAttribute('d', question().path);
    const length = geometry.getTotalLength();
    const count = Math.ceil(length / 2);
    reference = Array.from({ length: count + 1 }, (_, step) => geometry.getPointAtLength(length * step / count));
    get('number').textContent = '第' + (index + 1) + '封 · ' + ('0' + (index + 1)).slice(-2) + ' / ' + ('0' + deck.questions.length).slice(-2);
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
    retry.hidden = next !== 'draw' && next !== 'result';
    cards.hidden = next !== 'result';
    const last = index === deck.questions.length - 1;
    const labels = {
      ready: [question().name, '等一笔落在纸上', '看一遍', '封存中'],
      showing: ['看这一笔', '', '演示中', '墨迹渐隐'],
      draw: ['轮到你了', '一笔画完', '交卷揭晓', '记忆稿'],
    }[next] || [question().name + ' · ' + result.score + '%', coverageLabel(), last ? '从第一封再来' : '下一封', '红：原线　绿：你的线'];
    get('status').textContent = labels[0];
    get('detail').textContent = labels[1];
    primary.textContent = labels[2];
    get('sheet').textContent = labels[3];
    primary.disabled = next === 'showing' || (next === 'draw' && !validDrawing());
    render();
  }

  function demo() {
    state('showing');
    const duration = question().duration;
    let previous;
    let elapsed = 0;
    function frame(time) {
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
    return { score: Math.round(100 * Math.pow(best.fit, 1.65)), coverage: Math.round(100 * best.coverage) };
  }

  function coverageLabel() { return '按序覆盖 ' + result.coverage + '%'; }

  board.addEventListener('pointerdown', event => {
    if (mode !== 'draw' || active !== null || drawing.length || event.button !== 0) return;
    active = event.pointerId;
    board.setPointerCapture(active);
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
      result = grade(drawing, reference);
      if (!session.first_submit) record('first_submit');
      state('result');
    } else if (mode === 'result') {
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
    text(showAnswer ? '相似度 ' + result.score + '%  /  ' + coverageLabel() : '第 ' + (index + 1) + ' 封  /  这是我记住的样子', 72, 791, '23px sans-serif', playerColor);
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
        await platform.postNote({ title: '我寄出了一笔日常', content: showAnswer ? question().note : '我只看了一遍，这是我记住的那一笔。换你来？', mediaInfo: { image_resources: [{ url: image }] } });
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