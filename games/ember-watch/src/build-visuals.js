import { box, gradient, iconAt, wolfAt, gem } from './canvas-art.js';

// Compact diagrams are deliberately visual first: actor → consequence.
const ART = {
  spear:{
    pierce:['chain','越穿越重','spear','shade'],
    snipe:['aim','爆头或击杀 · 瞬蓄','spear','elite'],
  },
  torch_thrower:{
    tar:['fire','落点持续燃烧','torch_thrower','shade'],
    blast:['push','炸退 · 打断','torch_thrower','howler'],
  },
  frost_hunter:{
    freeze:['frost','冻结打断 · 狼王破冰','frost_hunter','shade'],
    brittle:['crack','减速时多受伤','frost_hunter','shade'],
  },
  arbalest:{
    line:['chain','低位平射 · 贯穿多只','arbalest','armor'],
    shatter:['blast','击杀重甲/精英/狼王 · 炸裂','arbalest','armor'],
  },
  drummer:{
    fury:['pulse','鼓声增伤','drummer','shade'],
    volley:['volley','鼓响 · 同伴补射','drummer','shade'],
  },
  collector:{
    mine:['crystal','击杀掉晶石','collector','elite'],
    vault:['save','存得多 · 利息多','collector','shade'],
  },
  crow_scout:{
    chorus:['pulse','拾晶 · 全队增伤','crow_scout','shade'],
    dive:['dive','优先收割残血','crow_scout','elite'],
  },
  spike_barricade:{
    thorns:['crack','咬木桩会反伤','spike_barricade','breaker'],
    fracture:['push','啃咬震退 · 折断全场震退','spike_barricade','shade'],
  },
  frost_pool:{
    slip:['slip','踩冰停步','frost_pool','swift'],
    poison:['frost','池内持续受伤','frost_pool','shade'],
  },
  flame_gate:{
    echo:['volley','穿门分出火矛','flame_gate','shade'],
    chain:['blast','爆炸击杀后再炸','flame_gate','shade'],
  },
  snare_traps:{
    break:['crack','夹住即破甲','snare_traps','armor'],
    volatile:['blast','被夹期间持续易伤','snare_traps','shade'],
  },
};
const COMBOS={
  icefire:{title:'冰火骤裂', a:['frost_hunter','frost_pool'],b:['torch_thrower','flame_gate'],effect:'冰火合计 ≥3 件（各≥1）→ 冰火爆发'},
  spear_assist:{title:'标枪协击', a:['spear'],b:['torch_thrower','frost_hunter','arbalest','crow_scout'],effect:'震退 + 三连 + ≥2 攻击同伴 → 双同伴齐射'},
  defense_resonance:{title:'防线共鸣', a:['spike_barricade','frost_pool','flame_gate','snare_traps'],b:['spike_barricade','frost_pool','flame_gate','snare_traps'],effect:'任意 3 种防线 → 受控狼 +65% 易伤'},
  crystal_war:{title:'以富养战', a:['collector','crow_scout','drummer'],b:['crystal'],effect:'采集员 + 拾晶鸦 + 战鼓手 → 留晶增伤'},
};
export function buildCombos(unit,active,deployed,weaponId='spear') {
  return Object.entries(COMBOS).flatMap(([id,c])=>{
    const first=c.a.includes(unit), second=c.b.includes(unit);
    if(!first&&!second) return [];
    const candidates=(first?c.b:c.a).filter(x=>x!==unit);
    const other=candidates.find(x=>x==='crystal'||x==='spear'||deployed.has(x)) || candidates[0];
    const display=x=>x==='spear'?weaponId:x;
    return other?[{left:display(unit),right:display(other),title:c.title,effect:c.effect,possible:active.includes(id)}]:[];
  });
}
export function branchCaption(unit,branch) { return ART[unit]?.[branch]?.[1] || ''; }

function path(g,points,color,width=1.8,dashed=false) {
  g.beginPath();g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';
  if(dashed) g.setLineDash([3,3]);
  for(let i=0;i<points.length;i+=2){
    if(i===0) g.moveTo(points[i],points[i+1]);else g.lineTo(points[i],points[i+1]);
  }
  g.stroke();
  if(dashed) g.setLineDash([]);
}
function ring(g,x,y,r,color,dashed=false) {
  g.beginPath();g.strokeStyle=color;g.lineWidth=1.35;
  if(dashed) g.setLineDash([3,3]);
  g.arc(x,y,r,0,2*Math.PI);g.stroke();
  if(dashed) g.setLineDash([]);
}
function mark(g,glyph,x,y,color) {
  if(glyph==='cold'){
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      path(g,[x+8*Math.cos(a),y+8*Math.sin(a),x,y],color,1.6);
    }
  }else if(glyph==='heat'){
    path(g,[x-3,y+5,x-5,y+1,x-1,y-2,x+1,y-7,x+5,y,x+3,y+5],color,1.8);
  }else if(glyph==='cross'){
    ring(g,x,y,9,color);
    path(g,[x-13,y,x-5,y],color);
    path(g,[x+5,y,x+13,y],color);
    path(g,[x,y-13,x,y-5],color);
    path(g,[x,y+5,x,y+13],color);
  }else{
    path(g,[x-6,y+5,x-2,y-3,x+1,y+1,x+7,y-7],color,1.9);
  }
}
function arrow(g,x,y,toX,toY,color) {
  path(g,[x,y,toX,toY],color,1.55,true);
  const a=Math.atan2(toY-y,toX-x);
  path(g,[toX-5*Math.cos(a-.56),toY-5*Math.sin(a-.56),toX,toY,
    toX-5*Math.cos(a+.56),toY-5*Math.sin(a+.56)],color,1.65);
}

export function buildSketch(g,x,y,w,h,unit,branch,tone='warm',actorIcon='') {
  const pattern=ART[unit]?.[branch];
  if(!pattern||w<24||h<16) return false;
  const [kind,,rawActor,threat]=pattern;
  const actor=rawActor==='spear' && actorIcon ? actorIcon : rawActor;
  const blue=tone==='cool';
  const sig=blue?'#9ce7f7':'#ffd094';
  g.save();
  box(g,x,y,w,h,8,gradient(g,y,h,blue?'#122d44':'#262d3e','#101d2c'),blue?'#466e89':'#6e5c4a');
  g.clip();
  g.translate(x,y);g.scale(w/144,h/57);
  const beam=g.createRadialGradient(98,27,4,98,27,49);
  beam.addColorStop(0,blue?'#33768c70':'#9b654752');beam.addColorStop(1,'#1a273700');
  g.fillStyle=beam;g.fillRect(0,0,144,57);
  for(let i=0;i<6;i++) {
    g.fillStyle=i%2?'#56739470':'#d9cba374';
    g.fillRect(11+i*23,8+(i*7)%13,1.2,1.2);
  }
  path(g,[0,49,28,42,66,47,95,42,144,47],'#667c9170',1);
  path(g,[0,53,28,46,66,51,95,47,144,52],'#536b8570',1);
  iconAt(g,actor,25,29,36);
  if(kind==='chain'){
    arrow(g,44,29,129,29,sig);
    wolfAt(g,threat,72,28,19);wolfAt(g,threat,107,28,22);
    mark(g,'spark',127,20,sig);
  }else if(kind==='aim'){
    arrow(g,48,31,87,27,sig);
    wolfAt(g,threat,99,28,24);
    mark(g,'cross',100,28,sig);
  }else if(kind==='fire'||kind==='frost'||kind==='slip'){
    arrow(g,44,28,80,33,sig);
    g.strokeStyle=sig;g.lineWidth=1.35;g.beginPath();g.ellipse(101,37,30,9,0,0,Math.PI*2);g.stroke();
    wolfAt(g,threat,100,25,24);
    mark(g,kind==='fire'?'heat':kind==='slip'?'spark':'cold',121,23,sig);
    mark(g,kind==='fire'?'heat':'cold',84,36,sig);
  }else if(kind==='volley'||kind==='push'){
    arrow(g,44,29,89,kind==='push'?29:16,sig);
    arrow(g,45,30,89,kind==='push'?31:43,sig);
    wolfAt(g,threat,106,22,18);wolfAt(g,threat,116,41,18);
    if(kind==='push') arrow(g,108,29,134,28,sig);
    else iconAt(g,'spear',91,18,18);
  }else if(kind==='crystal'||kind==='save'){
    arrow(g,45,29,82,29,sig);
    gem(g,92,29,24);gem(g,112,34,17);
    if(kind==='save') lockSeal(g,108,21,sig);
    else mark(g,'spark',120,16,sig);
  }else if(kind==='pulse'){
    arrow(g,43,31,84,31,sig);
    ring(g,103,30,22,sig,true);ring(g,103,30,14,'#a5dcf49a');
    iconAt(g,'spear',104,29,27);
    mark(g,'spark',124,17,sig);
  }else {
    arrow(g,45,29,81,29,sig);
    wolfAt(g,threat,102,29,24);
    ring(g,102,29,kind==='dive'?13:22,sig,true);
    mark(g,kind==='blast'?'heat':'spark',124,20,sig);
  }
  g.restore();
  return true;
}
function lockSeal(g,x,y,color) {
  ring(g,x,y,11,color);
  path(g,[x-3,y,x,y+3,x+4,y-3],color,1.7);
}
