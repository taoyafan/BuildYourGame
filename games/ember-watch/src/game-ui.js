import { createBattleEffects } from './battle-effects.js';
import { createPanelSurface } from './canvas-panel.js';
import { drawBattleHud } from './battle-hud.js';

export function createGameUI(host) {
  const hud = host.layer('hud');
  const effects = createBattleEffects(host.layer('effects'));
  const panel = host.layer('panel');
  let state = null, view = host.viewport();
  let lastDock = 0;
  const surface = createPanelSurface(panel.canvas, panel.dirty);
  function paintHud() {
    const map = surface.model?.dock;
    if (!state && !map) return;
    const canvas = hud.canvas;
    const w = Math.round(view.width * view.ratio), h = Math.round(view.height * view.ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    if (map) {
      const x = 12, y = view.top;
      ctx.fillStyle = 'rgba(10,26,34,.89)';
      ctx.fillRect(x,y,Math.min(234,view.width-24),53);
      ctx.fillStyle = '#ebcb89';
      ctx.fillRect(x,y,3,53);
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(surface.model.progress,x+12,y+21,view.width-50);
      ctx.fillStyle = '#cadbda';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('上下拖动巡线 · 点旗选据点',x+12,y+41,view.width-50);
    } else drawBattleHud(ctx, view, state);
    hud.dirty();
  }
  function dockTop(model) {
    if (!model?.dock) return 0;
    return Math.max(view.top, Math.min(view.height * .56, view.height - view.bottom - 323));
  }
  function updateLayout() {
    view = host.viewport();
    lastDock = dockTop(surface.model);
    surface.resize({ ...view, top: lastDock || view.top });
    panel.visible(Boolean(surface.model), lastDock);
    paintHud();
  }
  host.listen(surface);
  host.onResize(updateLayout);
  updateLayout();
  let base = null, overlay = null;
  function show(model) {
    const dock = dockTop(model);
    if (dock !== lastDock) surface.resize({ ...view, top: dock || view.top });
    lastDock = dock;
    surface.show(model);
    if (dock) paintHud();
    panel.visible(Boolean(model), dock);
    host.describe?.(model);
  }
  return {
    show(model) { base = model; if (!overlay) show(model); },
    overlay(model) { overlay = model; show(overlay || base); },
    retry() { if (!overlay) base?.actions?.find(a => a.retry)?.run(); },
    get key() { return surface.model?.key; },
    updateHud(data) { state = data; paintHud(); },
    effects,
    paintEffects(data, now) { effects.paint(view, data, now); },
    showHud(active) {
      hud.visible(active || !!surface.model?.dock);
      if (!active) effects.clear();
    },
    controlAt(x, y) {
      if (y < view.top || y > view.top + 43) return null;
      const right = view.width - x;
      if (right >= 10 && right <= 52) return 'settings';
      if (right >= 56 && right <= 98) return 'pause';
      return null;
    },
  };
}
