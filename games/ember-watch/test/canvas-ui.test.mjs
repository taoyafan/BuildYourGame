import test from 'node:test';
import assert from 'node:assert/strict';
import { createPanelSurface } from '../src/canvas-panel.js';
import { safeInsets } from '../src/viewport.js';
import { createGameUI } from '../src/game-ui.js';

const capsule = { width: 90, height: 32, bottom: 80 };
const view = { width:320, height:568, ratio:2, top:88, bottom:24 };

// Record logical positions to check that input follows the painted controls at any DPR.
function recorder() {
  const labels = new Map();
  const context = new Proxy({
    fillText: (label,x,y) => labels.set(label, [x,y]),
    measureText: value => ({ width: Array.from(value).length * 14 }),
    createLinearGradient: () => ({ addColorStop() {} }),
  }, { get: (target,key) => target[key] ?? (() => {}) });
  return { labels, getContext: () => context };
}

test('safe area covers the capsule, legacy buttons and home indicator', () => {
  const info = { windowHeight:568, safeArea:{ top:26, bottom:544 } };
  assert.deepEqual(safeInsets(info,[capsule]), {top:88,bottom:24});
  assert.equal(safeInsets(info,[{...capsule,bottom:65}, {...capsule,width:0}]).top,73);
  assert.equal(safeInsets(info,[null]).top,34);
  assert.equal(safeInsets().top,12);
});

test('scroll, cancel, disabled controls and a changed page never trigger the old action', () => {
  const canvas = recorder();
  const surface = createPanelSurface(canvas);
  surface.resize(view);
  let clicked = 0;
  const button = { title:'购买', run:() => clicked++ };
  const show = () => surface.show({ key:'shop', title:'营地',
    rows:[{ cells:[button,{ ...button, title:'已购', disabled:true }] },
      ...Array.from({ length:15 },(_,i) => ({ title:'物品 ' + i }))],
    actions:[{title:'出发', run:() => clicked++}] });
  show();
  assert.equal(canvas.width,640);
  const [x,y] = canvas.labels.get('购买');
  assert.ok(y > view.top);
  const tap = (x,y) => { surface.down(1,x,y); surface.up(1,x,y); };
  tap(...canvas.labels.get('已购'));
  surface.down(1,x,y); surface.cancel(); surface.up(1,x,y);
  surface.down(1,x,y); show(); surface.up(1,x,y);
  surface.down(1,x,y); surface.move(1,x,y-200); surface.up(1,x,y);
  assert.equal(clicked,0);
  const footer = canvas.labels.get('出发');
  assert.ok(footer[1] < view.height-view.bottom);
  tap(...footer);
  surface.scroll(-500);
  tap(x,y);
  assert.equal(clicked,2);
});

test('HUD buttons follow the safe area after resize and overlays preserve the underlying panel', () => {
  let resize, viewport = view;
  const ui = createGameUI({
    layer:() => ({ canvas:recorder(), visible(){}, dirty(){} }),
    viewport:() => viewport, listen(){}, onResize:fn => { resize=fn; },
  });
  assert.equal(ui.controlAt(289,70),null);
  assert.equal(ui.controlAt(289,109),'settings');
  viewport = { ...view, width:390,top:12 };
  resize();
  assert.equal(ui.controlAt(313,33),'pause');
  ui.show({key:'reward',title:'守夜结束'});
  ui.overlay({key:'share',title:'分享'});
  ui.overlay(null);
  assert.equal(ui.key,'reward');
});
