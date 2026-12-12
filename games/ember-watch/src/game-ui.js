import { loadItemArt } from './item-icons.js';
import { createBattleEffects } from './battle-effects.js';
import { createPanelSurface } from './canvas-panel.js';
import { drawBattleHud, drawAtlasHud } from './battle-hud.js';

export function createGameUI(host) {
  const hud = host.layer('hud');
  const effects = createBattleEffects(host.layer('effects'));
  const panel = host.layer('panel');
  let state = null, view = host.viewport();
  let controls = [], hudBottom = 0, islandDirection='';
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
    controls = map ? drawAtlasHud(ctx, view, surface.model, islandDirection) : [];
    if (!map) hudBottom = drawBattleHud(ctx, view, state);
    hud.dirty();
  }
  function updateLayout() {
    view = host.viewport();
    surface.resize(view);
    panel.visible(Boolean(surface.model), surface.dockTop);
    paintHud();
  }
  host.listen(surface);
  host.onResize(updateLayout);
  updateLayout();
  loadItemArt(updateLayout);
  let base = null, overlay = null;
  function show(model) {
    surface.show(model);
    if (model?.dock) paintHud();
    else controls = [];
    panel.visible(Boolean(model), surface.dockTop);
    host.describe?.(model);
  }
  return {
    show(model) { base = model; if (!overlay) show(model); },
    overlay(model) { overlay = model; show(overlay || base); },
    retry() { if (!overlay) base?.actions?.find(a => a.retry)?.run(); },
    get key() { return surface.model?.key; },
    updateHud(data) { state = data; paintHud(); },
    effects,
    paintEffects(data, now) { effects.paint(view, data, now, hudBottom); },
    showHud(active) {
      hud.visible(active || !!surface.model?.dock);
      if (!active) effects.clear();
    },
    mapBounds(point,enabled) {
      const x=(point.x+1)*view.width/2, y=(1-point.y)*view.height/2;
      const direction=!enabled ? '' : y<view.top+95?'↑':y>surface.dockTop-34?'↓':
        x<30?'←':x>view.width-30?'→':'';
      if(direction!==islandDirection){
        islandDirection=direction;
        if(surface.model?.dock) paintHud();
      }
    },
    mapActionAt(x,y) {
      return controls.find(b => x>=b.x && x<b.x+b.w && y>=b.y && y<b.y+b.h)?.run;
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
