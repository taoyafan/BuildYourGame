/**
 * 微信小游戏极简适配器（零外部重依赖）
 * 为 Three.js WebGL 渲染与统一 Canvas 2D UI 提供主 Canvas、触控事件、存储、音效和最小 DOM 桩。
 */
if (typeof wx !== 'undefined' && typeof GameGlobal !== 'undefined') {
  const sys = wx.getSystemInfoSync ? wx.getSystemInfoSync() : { windowWidth: 390, windowHeight: 844, pixelRatio: 2 };
  const mainCanvas = wx.createCanvas();
  mainCanvas.width = sys.windowWidth * (sys.pixelRatio || 2);
  mainCanvas.height = sys.windowHeight * (sys.pixelRatio || 2);
  mainCanvas.clientWidth = sys.windowWidth;
  mainCanvas.clientHeight = sys.windowHeight;
  mainCanvas.style = mainCanvas.style || {};
  mainCanvas.getBoundingClientRect = () => ({
    left: 0, top: 0, width: sys.windowWidth, height: sys.windowHeight,
    right: sys.windowWidth, bottom: sys.windowHeight,
  });

  const listeners = new Map();
  function addEvt(target, type, fn) {
    const key = `${target}:${type}`;
    if (!listeners.has(key)) listeners.set(key, []);
    listeners.get(key).push(fn);
  }
  function emitEvt(target, type, ev) {
    const list = listeners.get(`${target}:${type}`);
    if (list) list.forEach((fn) => { try { fn(ev); } catch {} });
  }

  mainCanvas.addEventListener = (type, fn) => addEvt('canvas', type, fn);
  mainCanvas.removeEventListener = () => {};
  mainCanvas.setPointerCapture = () => {};
  mainCanvas.releasePointerCapture = () => {};
  mainCanvas.hasPointerCapture = () => false;

  const makePointerEvent = (touch, type) => ({
    type,
    pointerId: touch.identifier ?? 1,
    isPrimary: true,
    button: 0,
    pointerType: 'touch',
    clientX: touch.clientX ?? touch.pageX ?? 0,
    clientY: touch.clientY ?? touch.pageY ?? 0,
    preventDefault() {},
    stopPropagation() {},
  });

  wx.onTouchStart((res) => {
    const t = res.changedTouches?.[0] || res.touches?.[0];
    if (!t) return;
    const ev = makePointerEvent(t, 'pointerdown');
    emitEvt('canvas', 'pointerdown', ev);
    emitEvt('window', 'pointerdown', ev);
  });
  wx.onTouchMove((res) => {
    const t = res.changedTouches?.[0] || res.touches?.[0];
    if (!t) return;
    const ev = makePointerEvent(t, 'pointermove');
    emitEvt('window', 'pointermove', ev);
    emitEvt('canvas', 'pointermove', ev);
  });
  wx.onTouchEnd((res) => {
    const t = res.changedTouches?.[0] || res.touches?.[0];
    if (!t) return;
    const ev = makePointerEvent(t, 'pointerup');
    emitEvt('window', 'pointerup', ev);
    emitEvt('canvas', 'pointerup', ev);
  });
  wx.onTouchCancel((res) => {
    const t = res.changedTouches?.[0] || res.touches?.[0] || { identifier: 1 };
    const ev = makePointerEvent(t, 'pointercancel');
    emitEvt('window', 'pointercancel', ev);
  });

  // 最小空节点桩，确保尚未完全移除的 DOM 查询不会在微信环境中抛空指针
  function makeStubEl(tag = 'div') {
    const classSet = new Set();
    const el = {
      tagName: tag.toUpperCase(),
      style: { setProperty() {} },
      dataset: {},
      textContent: '',
      innerHTML: '',
      hidden: false,
      disabled: false,
      value: '',
      children: [],
      classList: {
        add: (...c) => c.forEach((x) => classSet.add(x)),
        remove: (...c) => c.forEach((x) => classSet.delete(x)),
        toggle: (c, f) => (f === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (f ? classSet.add(c) : classSet.delete(c))),
        contains: (c) => classSet.has(c),
      },
      appendChild(child) { this.children.push(child); return child; },
      remove() {},
      addEventListener() {},
      removeEventListener() {},
      setAttribute() {},
      querySelector: () => makeStubEl(),
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }),
    };
    return el;
  }

  GameGlobal.__WX_MAIN_CANVAS__ = mainCanvas;
  GameGlobal.window = GameGlobal;
  GameGlobal.self = GameGlobal;
  GameGlobal.innerWidth = sys.windowWidth;
  GameGlobal.innerHeight = sys.windowHeight;
  GameGlobal.devicePixelRatio = sys.pixelRatio || 2;
  GameGlobal.addEventListener = (type, fn) => addEvt('window', type, fn);
  GameGlobal.removeEventListener = () => {};
  GameGlobal.matchMedia = () => ({ matches: true, addEventListener() {} });
  GameGlobal.navigator = { userAgent: 'MicroMessenger', maxTouchPoints: 5 };
  GameGlobal.AudioContext = wx.createWebAudioContext
    ? function WeChatAudioContext() { return wx.createWebAudioContext(); }
    : undefined;
  GameGlobal.localStorage = {
    getItem(k) { try { const v = wx.getStorageSync(k); return v === '' ? null : v; } catch { return null; } },
    setItem(k, v) { try { wx.setStorageSync(k, String(v)); } catch {} },
    removeItem(k) { try { wx.removeStorageSync(k); } catch {} },
  };
  GameGlobal.document = {
    hidden: false,
    body: makeStubEl('body'),
    head: makeStubEl('head'),
    documentElement: makeStubEl('html'),
    getElementById: () => makeStubEl(),
    querySelector: () => makeStubEl(),
    querySelectorAll: () => [],
    addEventListener: (type, fn) => addEvt('document', type, fn),
    removeEventListener: () => {},
    createElement(tag) {
      if (tag === 'canvas') return wx.createCanvas();
      if (tag === 'img' || tag === 'image') return wx.createImage();
      return makeStubEl(tag);
    },
  };
  GameGlobal.HTMLCanvasElement = mainCanvas.constructor;
  GameGlobal.Image = wx.createImage ? wx.createImage().constructor : function () {};
}
