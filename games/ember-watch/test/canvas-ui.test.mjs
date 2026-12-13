import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattleEffects } from '../src/battle-effects.js';
import { drawRecruitReveal } from '../src/recruit-effects.js';
import { makeDevPreset, advanceGuide, settleExpedition, setDevSandbox, slotCount, blueprintCapacity } from '../src/expedition.js';
import { waveMarkers } from '../src/canvas-art.js';
import { campIncomeText } from '../src/campaign.js';
import { createPanelSurface } from '../src/canvas-panel.js';
import { safeInsets } from '../src/viewport.js';
import { createGameUI } from '../src/game-ui.js';
import { createTapTapIntegration } from '../src/taptap-bridge.js';

const capsule = { width: 90, height: 32, bottom: 80 };
const view = { width:320, height:568, ratio:2, top:88, bottom:24 };

// Record logical positions to check that input follows the painted controls at any DPR.
function recorder() {
  const labels = new Map();
  const context = new Proxy({
    fillText: (label,x,y) => labels.set(label, [x,y]),
    measureText: value => ({ width: Array.from(value).length * 14 }),
    createRadialGradient: () => ({ addColorStop() {} }),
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

test('the TapTap share card opens from a real result panel click only', () => {
  const canvas = recorder();
  const surface = createPanelSurface(canvas);
  surface.resize({...view,width:375,height:812});
  let opened = 0;
  const feature = createTapTapIntegration({showShareboard: () => opened++}, {
    resultShareTemplateId: 'mock-approved-template',
  }, 10);
  const action = feature.resultShareAction();
  surface.show({key:'reward',title:'挑战结束',rows:[{social:true,cells:[action]}],
    actions:[{title:'返回沙盘',run:()=>{}}]});
  assert.equal(opened, 0);
  const pos = canvas.labels.get('分享守夜');
  assert.ok(pos);
  surface.down(1,...pos);
  surface.cancel();
  surface.up(1,...pos);
  assert.equal(opened, 0);
  surface.down(1,...pos);
  surface.up(1,...pos);
  assert.equal(opened, 1);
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

test('only the follow hint occupies the native menu row and stays to its left', () => {
  const hud = recorder();
  let viewport = { ...view, width:375, height:812, followAnchor:{left:267,top:44,height:36,width:96} };
  let resize;
  const ui = createGameUI({
    viewport:()=>viewport, onResize:cb=>{ resize=cb; }, listen(){},
    layer:name=>({canvas:name==='hud' ? hud : recorder(),dirty(){},visible(){}}),
  });
  const follow=()=>{}, settings=()=>{}, achievements=()=>{};
  const model={key:'map',dock:true,gameName:'微光守望',progress:'5 / 10 已点亮 · ★ 0 / 30',
    title:'峡谷入口',subtitle:'据点 6',coins:'350',rows:[],
    toolbar:[{icon:'trophy',run:achievements},{icon:'settings',run:settings},{title:'关注',run:follow}]};
  ui.overlay(model);
  assert.equal(ui.mapActionAt(199,62),follow);
  assert.equal(ui.mapActionAt(267,62),undefined);
  assert.equal(ui.mapActionAt(346,105),settings);
  assert.equal(ui.mapActionAt(304,105),achievements);
  assert.ok(hud.labels.get(model.gameName)[1] >= view.top);
  assert.ok(hud.labels.get(model.progress)[1] >= view.top);
  viewport={ ...view,top:12 };
  resize();
  assert.equal(ui.mapActionAt(291,29),settings);
  assert.equal(ui.mapActionAt(249,29),achievements);
  assert.equal(ui.mapActionAt(245,66),follow);
  ui.overlay({key:'settings',title:'设置'});
  assert.equal(ui.mapActionAt(291,29),undefined);
});

test('inventory scroll preserves slot and category positions, with five visible items at 375 × 812', () => {
  const canvas=recorder();
  const surface=createPanelSurface(canvas);
  surface.resize({...view,width:375,height:812});
  let picked=0;
  const slots=['','同伴','蓝图'].map((subgroup,i)=>({groupName:i ? '后援' : '首发',
    subgroup, reserveCount:2, reserveIndex:i-1, slots:true,
    cells:[{title:'微光标枪',icon:'spear',run:()=>picked++}]}));
  const tabs={tabs:true,cells:[{title:'全部',run:()=>picked++}]};
  const items=Array.from({length:12},(_,i)=>({gear:true,title:'背包物品'+i,detail:'物品说明',icon:'hook'}));
  surface.show({page:'pack',key:'pack',title:'配队',rows:[...slots,tabs,...items],actions:[{title:'返回沙盘'}]});
  const before=canvas.labels.get('全部');
  assert.ok(canvas.labels.get('同伴')[1]<canvas.labels.get('后援')[1]);
  assert.ok(canvas.labels.get('后援')[1]<canvas.labels.get('蓝图')[1]);
  assert.ok(canvas.labels.has('背包物品4'));
  canvas.labels.clear();
  surface.scroll(420);
  assert.equal(canvas.labels.has('背包物品0'),false);
  assert.deepEqual(canvas.labels.get('全部'),before);
  assert.ok(canvas.labels.has('首发'));
  surface.down(1,...before); surface.up(1,...before);
  assert.equal(picked,1);
});

test('supply tab headers stay fixed and all four draw buttons share the same hit size', () => {
  const canvas=recorder();
  const surface=createPanelSurface(canvas);
  surface.resize({...view,width:375,height:812});
  const taps=[];
  const action=title=>({title,run:()=>taps.push(title)});
  const tabs={tabs:true,supplyTabs:true,cells:[action('军需'),action('补给')]};
  const show=rows=>surface.show({key:'supply',page:'supply',title:'前线补给站',rows:[tabs,...rows],actions:[action('返回沙盘')]});
  show([{title:'拒马',price:120,currency:'gold',detail:'阻拦影狼'}]);
  const header=canvas.labels.get('军需');
  const draws=['单抽','十连','关注','笔记'];
  show([{title:'30 抽保底',note:true,pity:true,progress:.5},
    {pulls:true,cells:draws.slice(0,2).map(action)},{gifts:true,cells:draws.slice(2).map(action)}]);
  assert.deepEqual(canvas.labels.get('军需'),header);
  for(const name of draws) {
    const [x,y]=canvas.labels.get(name);
    for(const [dx,dy] of [[-77,-27],[77,17],[0,19],[79,0]]) {
      surface.down(1,x+dx,y+dy);
      surface.up(1,x+dx,y+dy);
    }
  }
  assert.deepEqual(taps,draws.flatMap(name=>[name,name]));
});

test('prices remain in their own column and sheet rows are clickable across the full width', () => {
  const canvas=recorder();
  const surface=createPanelSurface(canvas);
  surface.resize({...view,width:375,height:812});
  let purchases=0;
  const offer={title:'火把掷手',detail:'向领头狼投火把，灼伤周围狼群。',price:8,run:()=>purchases++};
  surface.show({key:'shop',title:'营地',rows:[offer,{...offer,price:12,missing:4,disabled:true}]});
  for (const price of ['8','12']) {
    const [x,y]=canvas.labels.get(price);
    assert.ok(x>300);
    surface.down(1,x,y); surface.up(1,x,y);
  }
  assert.equal(purchases,1);
  assert.equal(canvas.labels.get('8')[0],canvas.labels.get('12')[0]+7);
  assert.ok(canvas.labels.get('尚缺 4')[0]<canvas.labels.get('12')[0]);
  assert.equal(canvas.labels.get('尚缺 4')[1],canvas.labels.get('火把掷手')[1]-1);
});

test('armory replaces sold prices and accepts taps outside the price', () => {
  const canvas=recorder();
  const surface=createPanelSurface(canvas);
  surface.resize({...view,width:375,height:812});
  let purchases=0;
  const offer={currency:'gold',title:'捕兽夹蓝图',price:120,run:()=>purchases++};
  surface.show({key:'supply',page:'supply',title:'前线补给站',rows:[
    offer,{...offer,title:'烈焰门蓝图',price:180,disabled:true,sold:true,missing:115}
  ]});
  assert.ok(canvas.labels.get('120')[0]>300);
  assert.equal(canvas.labels.has('180'),false);
  assert.equal(canvas.labels.has('尚缺 115'),false);
  for (const name of ['已拥有','捕兽夹蓝图']) {
    const [x,y]=canvas.labels.get(name);
    surface.down(1,x,y); surface.up(1,x,y);
  }
  assert.equal(purchases,1);
});

test('camp income reports actual awards, shows zero amounts and falls back to rules without a snapshot', () => {
  const record={picked:0,salary:8,interest:0,collector:0};
  assert.deepEqual(campIncomeText(record),{income:'拾取 +0 · 固定 +8 · 利息 +0',interestTip:''});
  const legacy=campIncomeText(null);
  assert.equal(legacy.income,'');
  assert.match(legacy.interestTip,/每夜固定 \+8.*每存 10 晶石.*利息 \+2.*上限 \+6/);
  const earned={picked:13,salary:8,interest:6,collector:8};
  assert.equal(campIncomeText(earned).income,'拾取 +13 · 固定 +8 · 利息 +6 · 采集员 +8');
  assert.equal(campIncomeText(earned).interestTip,'');
});

test('camp places the income below the balance and keeps the first interest tip clear of purchases', () => {
  const canvas=recorder();
  const panel=createPanelSurface(canvas);
  panel.resize({...view,width:375,height:812});
  const summary=campIncomeText({picked:12,salary:8,interest:2,collector:0},true);
  let purchases=0;
  panel.show({key:'shop',title:'营地',subtitle:'雪原哨站 · 1/3',balance:'22 晶石',...summary,
    rows:[{title:'疾风连掷',price:8,run:()=>purchases++}]});
  const point=name=>canvas.labels.get(name);
  assert.match(summary.interestTip,/每存 10 晶石/);
  assert.equal(point(summary.income)[0],375/2);
  assert.ok(point('22')[1]>point('营地')[1]);
  assert.ok(point(summary.income)[1]>point('22')[1]);
  assert.ok(point('雪原哨站 · 1/3')[1]>point('疾风连掷')[1]);
  assert.ok(point(summary.interestTip)[1]>point(summary.income)[1]);
  assert.ok(point('疾风连掷')[1]>point(summary.interestTip)[1]+16);
  for (const name of [summary.income,summary.interestTip,'8']) {
    panel.down(1,...point(name)); panel.up(1,...point(name));
  }
  assert.equal(purchases,1);
});

test('camp keeps withdraw below progress and outside the refresh and advance controls', () => {
  const canvas=recorder();
  const panel=createPanelSurface(canvas);
  panel.resize({...view,width:375,height:812});
  const taps=[];
  const action=title=>({title,run:()=>taps.push(title)});
  const progress='石桥南端 · 2/4';
  panel.show({key:'shop',title:'营地',balance:'48 晶石',subtitle:progress,
    waves:[{},{},{},{kind:'boss'}],completed:2,income:'固定 +8',rows:[],
    actions:[{...action('刷新'),crystalCost:2},{...action('迎战'),primary:true},{...action('放弃驻守'),withdraw:true}]});
  const point=name=>canvas.labels.get(name);
  assert.equal(point('刷新')[1],point('迎战')[1]);
  assert.ok(point(progress)[1]>point('迎战')[1]+18);
  assert.ok(point('放弃驻守')[1]>point(progress)[1]+20);
  assert.equal(point('放弃驻守')[0],375/2);
  const tap=(x,y)=>{panel.down(1,x,y);panel.up(1,x,y);};
  tap(375/2,point(progress)[1]);
  tap(50,point('放弃驻守')[1]);
  assert.deepEqual(taps,[]);
  for (const name of ['刷新','迎战','放弃驻守']) tap(...point(name));
  assert.deepEqual(taps,['刷新','迎战','放弃驻守']);
});

test('wave markers distinguish completed, upcoming, elite and boss nights', () => {
  const g=recorder().getContext('2d');
  const marks=[];
  g.arc=(x,y,r)=>marks.push([x,r,g.fillStyle,g.shadowBlur]);
  g.moveTo=x=>marks.push([x,'diamond',g.fillStyle,g.shadowBlur]);
  waveMarkers(g,[{},{},{kind:'elite'},{kind:'boss'}],1,0,20,48);
  assert.deepEqual(marks.map(m=>m[0]),[6,18,30,42]);
  assert.notEqual(marks[0][2],marks[1][2]);
  assert.ok(marks[1][3]>0);
  assert.equal(marks[2][1],'diamond');
  assert.ok(marks[3][1]>marks[0][1]);
  assert.notEqual(marks[3][2],marks[2][2]);
});

test('camp descriptions keep percentages together and punctuation off the start of a line', () => {
  const canvas=recorder();
  const panel=createPanelSurface(canvas);
  panel.resize({...view,width:375,height:812});
  panel.show({key:'shop',title:'营地',rows:[{title:'矛袋',price:8,detail:'矛袋容量加一，回矛速度 +15%，立即补充 1 支。'}]});
  const lines=[...canvas.labels.keys()];
  assert.ok(lines.some(line=>line.includes('+15%，')));
  assert.ok(!lines.some(line=>/^[，。%]/.test(line)));
});

test('map guide exposes only its highlighted destination and restores the dock on dismissal', () => {
  const canvas=recorder();
  const panel=createPanelSurface(canvas);
  panel.resize({...view,width:375,height:812});
  const taps=[];
  const navigation=['配队','补给','挑战模式'].map((title,i)=>({title,focus:i===0,run:()=>taps.push(title)}));
  const model={key:'map',title:'据点',subtitle:'1/3',dock:true,navigation,rows:[],actions:[]};
  panel.show({...model,guide:{text:'点配队查看首发。'}});
  const tap=name=>{
    const [x,y]=canvas.labels.get(name);
    panel.down(1,x,y); panel.up(1,x,y);
  };
  assert.equal(panel.dockTop,0);
  tap('补给'); tap('配队');
  assert.deepEqual(taps,['配队']);
  panel.show(model);
  assert.ok(panel.dockTop>0);
  tap('补给');
  assert.deepEqual(taps,['配队','补给']);
});

test('two armory choices and the quieter social links use independent tap targets', () => {
  const canvas=recorder();
  const panel=createPanelSurface(canvas);
  panel.resize({...view,width:375,height:812});
  const taps=[];
  for (const [kind,titles] of [['choices',['贯甲矛','重弩手']],['social',['分享战绩','关注作者']],
    ['channels',['发笔记','发给好友','晒到评论区']]]) {
    const cells=titles.map(title=>({title,detail:'说明',status:'领取',run:()=>taps.push(title)}));
    panel.show({key:'reward',title:'烽火已点亮',rows:[{[kind]:true,cells}]});
    const points=titles.map(t=>canvas.labels.get(t));
    assert.equal(new Set(points.map(([,y])=>y)).size,1);
    for(const [x,y] of points) { panel.down(1,x,y); panel.up(1,x,y); }
    assert.deepEqual(taps.splice(0),titles);
  }
});

test('owned pool entries are explicitly labeled, and the other entry retains its description', () => {
  const canvas=recorder();
  const panel=createPanelSurface(canvas);
  panel.resize({...view,width:375,height:812});
  panel.show({key:'supply',page:'supply',title:'前线补给站',rows:[{pool:true,cells:[
    {title:'拾晶鸦',owned:true,detail:'拾取晶石',icon:'crow_scout'},
    {title:'三连齐射蓝图',detail:'多投两支',icon:'triple_volley'}
  ]}]});
  assert.ok(canvas.labels.has('已拥有'));
  assert.ok(canvas.labels.has('多投两支'));
  assert.equal(canvas.labels.has('拾取晶石'),false);
});

test('battle text follows a density change even if the message stays the same', () => {
  const canvas = recorder();
  const effects = createBattleEffects({ canvas, visible() {}, dirty() {} });
  const state = { bars:[], intel:'夜幕降临', flash:0 };
  effects.paint(view,state,0,0);
  assert.deepEqual([canvas.width,canvas.height],[640,1136]);
  effects.paint({...view,ratio:3},state,1,0);
  assert.deepEqual([canvas.width,canvas.height],[960,1704]);
});

test('a double legendary reveal shows both names after the charge', () => {
  const canvas = recorder();
  const fx = { ids:['crow_scout','triple_volley'], start:0, total:0 };
  const render = now => drawRecruitReveal(canvas.getContext('2d'),fx,0,0,321,200,now);
  render(300);
  assert.equal(canvas.labels.has('拾晶鸦'),false);
  render(1050);
  assert.ok(canvas.labels.get('拾晶鸦')[0] < canvas.labels.get('三连齐射蓝图')[0]);
});

test('first reinforcements leave room for three of each type without slot tutorials', () => {
  setDevSandbox(true);
  try {
    const p = makeDevPreset('fresh');
    const clear = n => settleExpedition(p,n,true,0,1,false);
    clear(1);
    assert.equal(p.guide,'leader');
    advanceGuide(p);
    clear(2);
    assert.equal(blueprintCapacity(p),3);
    assert.deepEqual(p.blueprints,[]);
    assert.equal(p.guide,'blueprints');
    p.blueprints.push('spike_barricade');
    advanceGuide(p);
    clear(3);
    assert.equal(slotCount(p),4);
    assert.deepEqual(p.party,['torch_thrower','frost_hunter']);
    assert.equal(p.guide,'reserve');
    advanceGuide(p);
    clear(4);
    assert.deepEqual(p.blueprints,['spike_barricade']);
    assert.equal(p.frontPlan,'knockback');
    assert.equal(p.guide,'frontPlan');
    assert.deepEqual(p.guideQueue,[]);
  } finally {
    setDevSandbox(false);
  }
});
