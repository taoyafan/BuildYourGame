import { waveMarkers, box, gradient, iconAt, coinAt, gem, sans, serif } from './canvas-art.js';

const ivory = '#fff1ce';
const gold = '#ffda8f';
const glass = 'rgba(9,20,36,.82)';
const line = 'rgba(145,184,219,.38)';

function pill(g,x,y,w,h,edge=line) {
  box(g,x+.5,y+.5,w-1,h-1,h/2,glass,edge);
}

function roundControl(g,x,y,id) {
  pill(g,x-17,y-17,34,34);
  if (id === 'pause') {
    for (const dx of [-5,2]) box(g,x+dx,y-7,3.5,14,1,ivory);
  } else iconAt(g,id,x,y,id === 'settings' ? 27 : 29);
}

export function drawAtlasHud(g, view, model, islandDirection) {
  const {width:w,top} = view;
  const controls = [];
  g.save();
  g.textBaseline = 'middle';
  g.fillStyle = gradient(g,0,top+102,'rgba(6,17,32,.76)','rgba(6,17,32,0)');
  g.fillRect(0,0,w,top+102);
  g.shadowColor = '#091722'; g.shadowBlur = 5; g.shadowOffsetY = 1;
  g.fillStyle = gold;
  g.font = 'bold 22px ' + serif;
  g.fillText(model.gameName,15,top+14);
  g.font = '500 12px ' + sans;
  g.fillStyle = '#fff7de';
  g.fillText(model.progress,15,top+38,Math.max(136,w-156));
  g.fillStyle = '#c2d2de';
  g.font = '12px ' + sans;
  g.fillText('拖动沙盘 · 点旗选据点',15,top+57);
  g.shadowColor = 'transparent';
  const cy = top+17;
  model.toolbar.forEach((action,i) => {
    if (i < 2) {
      const cx = w-29-(1-i)*42;
      roundControl(g,cx,cy,action.icon);
      controls.push({x:cx-21,y:top,w:42,h:39,run:action.run});
    } else {
      // The native menu occupies the reserved row. Align only its follow hint there.
      const rect = view.followAnchor;
      const anchored = rect?.left >= 148 && Number.isFinite(rect.top);
      const x = anchored ? rect.left - 148 : w-152;
      const y = anchored ? Math.max(8, Math.round(rect.top+(rect.height-26)/2)) : top+42;
      pill(g,x,y,140,26,'#aa854a');
      iconAt(g,'gift',x+16,y+13,20);
      g.fillStyle = gold;
      g.font = '600 12px ' + sans;
      g.textAlign = 'center';
      g.fillText(action.title+' ↗',x+80,y+13,110);
      g.textAlign = 'left';
      controls.push({x,y:y-4,w:140,h:34,run:action.run});
    }
  });
  if(model.locator && islandDirection){
    const x=w-94, y=top+82;
    box(g,x,y,82,29,14,'#261e42ee','#ae94db');
    g.fillStyle='#e2ccff';
    g.font='600 13px '+sans;
    g.fillText(model.locator.title+' '+islandDirection,x+12,y+15,60);
    controls.push({x:x-4,y:y-6,w:90,h:41,run:model.locator.run});
  }
  g.font = 'bold 13px ' + sans;
  const cw = Math.min(w-211,Math.max(56,36+g.measureText(model.coins).width));
  const x = w-96-cw;
  pill(g,x,cy-14,cw,28,'rgba(239,192,100,.52)');
  coinAt(g,x+15,cy,16);
  g.fillStyle = gold;
  g.fillText(model.coins,x+27,cy,cw-34);
  g.restore();
  return controls;
}


function polygon(g,points,fill,outline) {
  g.beginPath();
  g.moveTo(points[0],points[1]);
  for (let i=2;i<points.length;i+=2) g.lineTo(points[i],points[i+1]);
  g.closePath();
  g.fillStyle=fill;
  g.fill();
  if (outline) { g.strokeStyle=outline; g.stroke(); }
}

function quiverPip(g,x,y,ready) {
  g.save();
  g.translate(x,y);
  g.rotate(.23);
  const rim = ready ? '#f7cf85' : '#536577';
  polygon(g,[-1.5,-2,1.5,-2,1.5,11,0,13,-1.5,11],ready ? '#dda359' : '#475969');
  polygon(g,[0,-13,5,0,0,-2,-5,0],ready ? '#ffc46f' : '#253849',rim);
  if (ready) polygon(g,[0,-13,0,-2,-5,0],'#fff2c5');
  g.fillStyle=rim; g.fillRect(-2.5,.5,5,1.5);
  g.restore();
}

function heart(g,x,y,full) {
  g.save();
  g.translate(x,y);
  const path=[-10,-2,-9,-6,-5,-8,-2,-7,0,-5,2,-7,5,-8,9,-6,10,-2,8,2,0,9,-8,2];
  polygon(g,path,full ? gradient(g,-8,17,'#ff9990','#cd354d') : '#243040',full ? '#ffa09a' : '#566279');
  if (full) {
    polygon(g,[0,-5,2,-7,5,-8,9,-6,10,-2,8,2,0,9],'#e94860');
    polygon(g,[-9,-3,-8,-6,-5,-7,-2,-6,-5,-5],'#ffe0c7');
    polygon(g,[-8,2,0,4,8,2,0,9],'#bd304c');
  }
  g.restore();
}

// Keep all three resources on a single baseline inside the lower parapet.
function drawResources(g,view,state) {
  const {width,height,bottom}=view;
  const w=Math.min(width-28,416), x=(width-w)/2;
  const y=height-bottom-39, l=x+1, r=x+w-1, cx=width/2;
  g.save();
  g.fillStyle=gradient(g,y-64,86,'rgba(7,16,27,0)','rgba(7,16,27,.94)');
  g.fillRect(0,y-64,width,86);
  g.fillStyle='rgba(7,16,27,.94)';
  g.fillRect(0,y+22,width,height-y-22);
  g.lineJoin='round';
  const rim=[l,y-12,l+10,y-22,r-10,y-22,r,y-12,r,y+12,r-10,y+22,l+10,y+22,l,y+12];
  polygon(g,rim,gradient(g,y-22,44,'#253548','#111e30'),'#687887');
  const divider=w*.17;
  for (const side of [-1,1]) {
    const dx=Math.round(cx+side*divider);
    g.fillStyle='#516071'; g.fillRect(dx,y-12,1,24);
    polygon(g,[dx+.5,y-3,dx+3.5,y,dx+.5,y+3,dx-2.5,y],'#cfb17e');
  }
  g.fillStyle='#dfc186';
  g.fillRect(cx-22,y-22,44,1);
  polygon(g,[cx-5,y-22,cx,y-25,cx+5,y-22,cx,y-19],'#f8d68c');
  const left=cx-w*.335, right=cx+w*.335;
  const step=Math.min(18,(w*.33-25)/state.quiverMax);
  for (let i=0;i<state.quiverMax;i++) {
    quiverPip(g,left+(i-(state.quiverMax-1)/2)*step,y,i<state.quiver);
  }
  const number=String(state.embers);
  g.font='bold 18px '+sans;
  const numWidth=Math.min(w*.34-50,g.measureText(number).width);
  gem(g,cx-(numWidth+8)/2,y,22);
  g.fillStyle='#ddf8ff';
  g.fillText(number,cx+(30-numWidth)/2,y+.5,numWidth);
  for (let i=0;i<state.maxHp;i++) {
    heart(g,right+(i-(state.maxHp-1)/2)*26,y,i<state.hp);
  }
  g.restore();
}
export function drawBattleHud(g, view, state) {
  const {width,top} = view;
  g.save();
  g.textBaseline = 'middle';
  function text(value,x,y,color,size,max) {
    g.fillStyle = color; g.font = '600 '+size+'px '+sans;
    g.fillText(value,x,y,max);
  }
  roundControl(g,width-77,top+21,'pause');
  roundControl(g,width-31,top+21,'settings');
  const cy = top+21;
  g.font = '600 12px '+sans;
  const kill = '击退 '+state.kills;
  const kw = Math.min(74,Math.ceil(g.measureText(kill).width)+20);
  const sw = Math.min(218,width-120-kw);
  const titleW = Math.min(sw-51,g.measureText(state.stage).width+1);
  const track = Math.min(sw-titleW-25,state.waves.length*10);
  const chip = titleW+track+25;
  pill(g,12,cy-15,chip,30);
  text(state.stage,22,cy,ivory,12,titleW);
  waveMarkers(g,state.waves,state.night,29+titleW,cy,track);
  pill(g,18+chip,cy-15,kw,30);
  text(kill,28+chip,cy,'#e1ecfb',12,kw-18);
  let x=12, y=top+45;
  if (state.boss !== null) {
    const w = Math.min(256,width-24), bx=(width-w)/2;
    pill(g,bx,y,w,26,'#9e575e');
    text('暗影狼王',bx+11,y+13,'#ffb7ab',12,63);
    box(g,bx+72,y+10,w-84,6,3,'#442930');
    if (state.boss > 0) box(g,bx+72,y+10,(w-84)*state.boss,6,3,'#fc8277');
    y+=31;
  }
  const dense = state.builds.length > (width<380 ? 6 : 8);
  for (const item of state.builds) {
    const level = item.level>1 ? ' ×'+item.level : '';
    const name = dense ? level : item.name+level;
    g.font = '600 11px '+sans;
    const w = 31+Math.ceil(g.measureText(name).width)+(name?6:0);
    if (x+w>width-10) { x=12; y+=27; }
    pill(g,x,y,w,23,'rgba(226,184,103,.45)');
    iconAt(g,item.id,x+15,y+11,25);
    if (name) text(name,x+29,y+11,gold,11,w-32);
    x+=w+5;
  }
  drawResources(g,view,state);
  g.restore();
  return y+23;
}
