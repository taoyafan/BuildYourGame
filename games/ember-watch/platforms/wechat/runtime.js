import { parseHTML, EventTarget, Event, HTMLCanvasElement } from 'linkedom/worker';
import { gameInsets, uiPixelRatio } from '../../src/viewport.js';
import html from 'ember:document';

const { document } = parseHTML(html);
const screen = wx.createCanvas();
const offscreen = () => wx.createCanvas();
const nativeBuffers = new WeakMap();
HTMLCanvasElement.prototype.getContext = function(type) {
  let buffer = nativeBuffers.get(this);
  if (!buffer) { buffer = offscreen(); nativeBuffers.set(this, buffer); }
  if (buffer.width !== this.width) buffer.width = this.width;
  if (buffer.height !== this.height) buffer.height = this.height;
  return buffer.getContext(type);
};
const events = new EventTarget();
const screenEvents = new EventTarget();
function emit(target, type, properties = {}) {
  const event = Object.assign(new Event(type, { cancelable: true }), properties);
  target.dispatchEvent(event);
}
const win = {
  addEventListener: events.addEventListener.bind(events),
  removeEventListener: events.removeEventListener.bind(events),
  setTimeout, clearTimeout,
  AudioContext: wx.createWebAudioContext ? function AudioContext() { return wx.createWebAudioContext(); } : undefined,
};
const storage = {
  getItem(key) { const value = wx.getStorageSync(key); return value === '' ? null : value; },
  setItem(key, value) { wx.setStorageSync(key, String(value)); },
  removeItem(key) { wx.removeStorageSync(key); },
};
const host = {
  // Only the native WeChat canvas needs these text and shadow workarounds.
  canvasStyle: {
    // Intermediate weights like 650 can fall back to 10px on device.
    font: (size, weight, family = 'sans-serif') => (weight >= 600 ? 'bold ' : '') + size + 'px ' + family,
    outlineOnly: true, isolateMarkerGlow: true,
    buttonSize: 15, slotSize: 14, slotHintWidth: 44, progressSize: 13,
    guide: { size: 15, lineHeight: 22, inset: 28, buttonWidth: 150, buttonHeight: 39 },
  },
  createImage:()=>wx.createImage(),
  screenCanvas: screen, createCanvas: offscreen, layers: [],
  report(error) {
    wx.showModal({ title: '微光守望', content: String(error?.message || error).slice(0, 240), showCancel: false });
  },
  setKeepScreenOn(options) { return wx.setKeepScreenOn?.(options); },
  vibrateShort(options) { return wx.vibrateShort?.(options); },
  viewport() { return view; },
  layer(name) {
    const layer = { name, canvas: offscreen(), shown: false, clip: 0, changed: true,
      dirty() { layer.changed = true; },
      visible(on, clip = 0) { if (layer.shown !== on) layer.changed = true; layer.shown = on; layer.clip = clip; },
    };
    this.layers.push(layer);
    return layer;
  },
  onResize(fn) { win.addEventListener('resize', fn); },
  listen(surface) { this.panelSurface = surface; },
};
let view, active = null;
function cancelTouch() {
  active = null;
  host.panelSurface?.cancel();
  emit(events, 'pointercancel');
}
function resize(event) {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  // The resize event can arrive before getWindowInfo catches up. Use one
  // snapshot for the camera, canvas layers and hit testing.
  const size = event?.size ?? event;
  if (size && !(size.windowWidth > 0 && size.windowHeight > 0)) return;
  const w = size?.windowWidth ?? (info.windowWidth || info.screenWidth);
  const h = size?.windowHeight ?? (info.windowHeight || info.screenHeight);
  let capsule;
  try { capsule = wx.getMenuButtonBoundingClientRect?.(); } catch {}
  const insets = gameInsets({ ...info, windowWidth:w, windowHeight:h }, [capsule]);
  // WeChat can report the safe area in the other orientation on iPad.
  const edge = info.safeArea?.bottom;
  const maxBottom = 64;
  if (insets.bottom > maxBottom || edge > h) {
    const height = [w, info.screenHeight, info.screenWidth]
      .find(size => size > 0 && size >= edge && size - edge <= maxBottom);
    insets.bottom = height ? Math.ceil(height - edge) : (edge > h ? 0 : 20);
  }
  if (active) cancelTouch();
  view = { width: w, height: h, ratio: uiPixelRatio(w,h,info.pixelRatio,2), ...insets };
  Object.assign(win, { innerWidth: w, innerHeight: h, devicePixelRatio: view.ratio });
  emit(events, 'resize');
}
screen.addEventListener = screenEvents.addEventListener.bind(screenEvents);
screen.removeEventListener = screenEvents.removeEventListener.bind(screenEvents);
screen.getBoundingClientRect = () => ({ left: 0, top: 0, width: win.innerWidth, height: win.innerHeight });
win.emberHost = host;
resize();
wx.onWindowResize?.(resize);
function touch(type, event) {
  const point = Array.from(event.changedTouches || []).find(p => active === null || p.identifier === active.id);
  if (!point) {
    if (type === 'pointercancel') cancelTouch();
    return;
  }
  const id = point.identifier, x = point.clientX ?? point.pageX, y = point.clientY ?? point.pageY;
  if (type === 'pointerdown') {
    if (active) return;
    const layer = host.layers.find(l => l.name === 'panel');
    active = { id, panel: layer?.shown && y >= layer.clip };
  }
  if (!active || active.id !== id) return;
  const route = active;
  if (type === 'pointerup' || type === 'pointercancel') active = null;
  if (route.panel) {
    const surface = host.panelSurface;
    if (type === 'pointerdown') surface.down(id,x,y);
    else if (type === 'pointermove') surface.move(id,x,y);
    else if (type === 'pointerup') surface.up(id,x,y);
    else surface.cancel();
  } else {
    const e = { clientX:x, clientY:y, pointerId:id, pointerType:'touch', isPrimary:true, button:0 };
    emit(screenEvents,type,e);
    emit(events,type,e);
  }
}
wx.onTouchStart(e => touch('pointerdown', e));
wx.onTouchMove(e => touch('pointermove', e));
wx.onTouchEnd(e => touch('pointerup', e));
wx.onTouchCancel(e => touch('pointercancel', e));
wx.onHide(() => {
  active = null;
  host.panelSurface?.cancel();
  document.hidden = true;
  emit(events,'blur');
  emit(document,'visibilitychange');
});
wx.onShow(() => {
  document.hidden = false;
  resize();
  emit(document,'visibilitychange');
});
// Keep frame timestamps and gameplay timers on the same millisecond clock.
const epoch = Date.now();
const clock = { now: () => Date.now() - epoch };
GameGlobal.emberRuntime = {
  clock, frame: callback => requestAnimationFrame(() => callback(clock.now())),
  document, window:win, localStorage:storage, navigator:{ maxTouchPoints:5 } };
