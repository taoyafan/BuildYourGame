import { drawItemIcon, drawCoin } from './item-icons.js';

export const sans = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
export const serif = '"Songti SC", SimSun, "Noto Serif CJK SC", serif';

export function box(ctx, x, y, w, h, r, fill, edge) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  // Outline-only boxes must never paint over the content inside the path.
  if (fill != null) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
}

export function gradient(g, y, h, from, to) {
  const paint = g.createLinearGradient(0,y,0,y+h);
  paint.addColorStop(0,from);
  paint.addColorStop(1,to);
  return paint;
}

export function iconAt(g, id, cx, cy, size, category) {
  if (!id) return;
  g.save();
  g.translate(cx - size / 2, cy - size * .4);
  g.scale(size / 80, size / 80);
  drawItemIcon(g, id, category);
  g.restore();
}

// The camp and the collector unlock use the same painted location and wagon art.
export function campWagon(g,x,y,size=76){ iconAt(g,'wagon',x,y,size); }

export function campBackdrop(g,left,y,w,height=65,{stars=true}={}){
  const expanded=height>110;
  const ground=y+(expanded?height*.77:height-6), tall=expanded?2.5:1;
  g.save();
  box(g,left,y,w,height,10,gradient(g,y-10,height+5,'#101c34','#41698a'));
  g.clip();
  for(let j=0;stars&&j<26;j++){
    g.fillStyle=j%4?'#9cbcd8':'#fff2d0';
    g.fillRect(left+(j*43)%w,y+2+(j*13)%26*tall,1.3,1.3);
  }
  for(let j=0;j<19;j++){
    const x=left+w*j/18, h=(14+(j*19)%27)*tall;
    g.fillStyle=j%3?'#1a334b':'#274961';
    g.beginPath();g.moveTo(x-15*tall,ground);g.lineTo(x,ground-h);g.lineTo(x+15*tall,ground);g.fill();
  }
  g.fillStyle='#7392ac';
  g.beginPath();g.moveTo(left,ground-7);g.quadraticCurveTo(left+w*.46,ground+7,left+w,ground-10);
  g.lineTo(left+w,expanded?y+height:ground+9);g.lineTo(left,expanded?y+height:ground+9);g.fill();
  const fireX=left+w-77;
  const lamp=g.createRadialGradient(fireX,ground-11,0,fireX,ground-11,42);
  lamp.addColorStop(0,'#ffb544ce');lamp.addColorStop(1,'#ff962000');
  g.fillStyle=lamp;g.fillRect(fireX-45,ground-54,90,64);
  iconAt(g,'tent',left+w-39,ground-18,57);
  iconAt(g,'torch_haste',fireX,ground-9,33);
  g.restore();
  return {ground,fireX};
}

// In battle, current is the active night. In camp it is the upcoming one.
export function waveMarkers(g, waves, current, left, cy, width, isolateGlow = false) {
  if (!waves.length) return;
  const step=width/waves.length;
  const pending = isolateGlow ? '#8195ac' : '#536783';
  const pendingBoss = isolateGlow ? '#c3636d' : '#b0545b';
  g.save();
  waves.forEach(({kind},i)=>{
    const cx=left+(i+.5)*step;
    const active=i===current, boss=kind==='boss';
    // Native canvas can retain a shadow even after resetting shadowBlur.
    if (isolateGlow && active) {
      g.save();
      g.shadowBlur=4;
      g.shadowColor=boss ? '#ff7875' : '#ffda8f';
    }
    g.fillStyle=i<current ? '#ffcf7a' : boss ? (active ? '#ff7771' : pendingBoss) : active ? '#fff9e6' : pending;
    if (!isolateGlow) {
      g.shadowBlur=active ? 6 : 0;
      g.shadowColor=boss ? '#ff7875' : '#ffda8f';
    }
    if (step<6) {
      g.fillRect(cx-step*.4,cy-3,Math.max(1,step*.8),6);
    } else if (kind==='elite') {
      g.beginPath();
      g.moveTo(cx,cy-4); g.lineTo(cx+4,cy); g.lineTo(cx,cy+4); g.lineTo(cx-4,cy);
      g.closePath(); g.fill();
    } else {
      const radius = boss ? 4.5 : isolateGlow && active ? 4 : 3.25;
      g.beginPath(); g.arc(cx,cy,isolateGlow ? Math.min(step*.44,radius) : radius,0,Math.PI*2); g.fill();
    }
    if (isolateGlow && active) g.restore();
  });
  g.restore();
}

export function coinAt(g, x, y, size) {
  g.save();
  g.translate(x-size/2,y-size/2);
  g.scale(size/40,size/40);
  drawCoin(g);
  g.restore();
}

export function gem(g, x, y, size) {
  g.save();
  g.translate(x,y); g.scale(size/20,size/20);
  function facet(color, ...pts) {
    g.fillStyle = color;
    g.beginPath(); g.moveTo(pts[0],pts[1]);
    for (let i=2;i<pts.length;i+=2) g.lineTo(pts[i],pts[i+1]);
    g.closePath(); g.fill();
  }
  facet('#06192e',-11,-3,-6,-9,6,-9,11,-3,0,11);
  facet('#4be5ff',-9,-3,-5,-8,5,-8,9,-3,0,9);
  facet('#188edd',-9,-3,0,9,-4,-3);
  facet('#126abd',4,-3,0,9,9,-3);
  facet('#d4ffff',-4,-3,0,-8,4,-3);
  facet('#26bbed',4,-3,0,-8,5,-8,9,-3);
  facet('#ffffff',-9,-3,-5,-8,-3,-8,-6,-3);
  g.restore();
}

// A small winter outpost behind the supply station. All coordinates are local to its strip.
export function supplyLandscape(g,x,y,w,h,crate) {
  if (h<75) return;
  g.save();
  g.translate(x,y);
  g.beginPath(); g.rect(0,0,w,h); g.clip();
  g.fillStyle=gradient(g,0,h,'rgba(14,35,48,0)','#163449');
  g.fillRect(0,0,w,h);
  g.translate(w/2,h*.56);
  const scale=Math.min(w/316,h/148);
  g.scale(scale,scale);
  function shape(color,...p) {
    g.fillStyle=color;
    g.beginPath(); g.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2) g.lineTo(p[i],p[i+1]);
    g.closePath(); g.fill();
  }
  function pine(px,py,size) {
    for(let i=0;i<3;i++) {
      const half=(.14+i*.045)*size, tip=py-size*(1-i*.22);
      shape('#0d2533',px,tip,px-half,tip+.54*size,px+half,tip+.54*size);
      shape('#365365',px,tip,px-half*.86,tip+.46*size,px,tip+.36*size);
      shape('#8faeb5',px,tip,px-half*.52,tip+.28*size,px,tip+.21*size,px+half*.34,tip+.25*size);
    }
  }
  for(let i=1;i<=48;i++) {
    g.fillStyle=i%4 ? '#7fa5ae' : '#ffe6ad';
    g.fillRect((i*97)%371-185,(i*37)%88-67,i%4?1:2,1.5);
  }
  shape('#2c485a',-240,24,-151,-34,-118,-14,-70,-41,-27,-6,20,-26,68,-7,123,-47,240,18,240,68,-240,68);
  shape('#5b7985',-119,-14,-70,-41,-39,-16,-70,-30,-78,-21,-80,-28);
  shape('#73929c',68,-7,123,-47,161,-26,124,-36,130,-25,117,-34);
  for(let i=-11;i<=11;i++) pine(i*20,32,34+((i+12)*27)%25);
  shape('#426172',-270,19,-110,11,89,34,270,13,270,88,-270,88);
  shape('#203e4e',-270,54,-72,37,124,16,270,24,270,90,-270,90);
  for (const side of [-1,1]) {
    pine(137*side,44,92); pine(112*side,46,69);
  }
  if (crate) {
    // The brass star and crate mark the draw area. Revealed items replace this scene.
    const light=g.createRadialGradient(0,-5,5,0,-5,74);
    light.addColorStop(0,'#ffd371'); light.addColorStop(1,'rgba(253,186,70,0)');
    g.fillStyle=light; g.fillRect(-75,-80,150,155);
    shape('#152b38',-56,27,16,38,53,25,-2,18);
    box(g,-36,-16,72,43,4,'#7e4826','#f5ca7d');
    box(g,-37,-27,74,24,6,gradient(g,-27,24,'#bf8145','#794727'),'#e9bc7b');
    for (const px of [-28,21]) {
      g.fillStyle='#e0ab56'; g.fillRect(px,-27,7,54);
      g.fillStyle='#fff1b4'; g.fillRect(px,-27,2,54);
    }
    g.fillStyle='#ffdb7b'; g.fillRect(-36,-5,72,4);
    shape('#ffdf90',-13,-3,0,-16,13,-3,0,10);
    shape('#184457',-10,-3,0,-13,10,-3,0,7);
    shape('#a9f1ff',-6,-3,-1,-5,0,-10,2,-5,6,-3,2,-1,0,4,-1,-1);
    for (const [px,py] of [[-46,-29],[19,-39],[-17,-49],[53,-14]]) {
      shape('#ffe6a3',px-4,py,px-1,py-1,px,py-6,px+1,py-1,px+4,py,px+1,py+1,px,py+6,px-1,py+1);
    }
  } else {
    // A lit canvas tent at the edge of the tree line.
    shape('#162736',-79,34,57,52,95,28,2,18);
    shape('#bd8441',-58,33,-13,-39,35,32);
    shape('#754833',-13,-39,36,-33,82,29,35,32);
    shape('#272f33',-42,33,-13,-26,12,33);
    shape('#ffbd54',-30,33,-13,-16,4,33);
    shape('#e7d8b7',-48,15,-14,-43,38,-37,56,-11,24,-26,-11,-31);
    shape('#b55435',-13,-58,17,-54,-13,-46);
    g.fillStyle='#d3ac72'; g.fillRect(-14,-59,2,23);
    const fire=g.createRadialGradient(-12,20,3,-12,20,58);
    fire.addColorStop(0,'#ffdb78'); fire.addColorStop(1,'rgba(255,152,38,0)');
    g.fillStyle=fire; g.fillRect(-70,-38,116,116);
  }
  g.restore();
}

function facet(g,points,fill,edge) {
  g.beginPath();
  for(let i=0;i<points.length;i+=2) {
    if(i===0) g.moveTo(points[i],points[i+1]); else g.lineTo(points[i],points[i+1]);
  }
  g.closePath();g.fillStyle=fill;g.fill();
  if(edge){g.strokeStyle=edge;g.stroke();}
}

// Coins retain their round gold insignia on a neutral backing; tickets own the richer color.
export const coinPaint={ink:'#c6d3d9',bright:'#e0eaed',edge:'#63849e',dark:'#283f50',deep:'#1d3040'};

// The ticket stays recognizable beside small prices: clipped corners, perforation and a silver beacon.
export const ticketPaint={ink:'#f0d9ff',bright:'#f6e4ff',edge:'#ae83df',dark:'#33284b',deep:'#241e36'};
export function recruitTicketAt(g,x,y,size=20) {
  g.save();g.translate(x,y);g.scale(size/30,size/30);g.rotate(-.13);
  g.lineWidth=1.15;
  const shape=[-14,-6,-11,-10,11,-10,14,-6,11,-3,11,3,14,6,11,10,-11,10,-14,6,-11,3,-11,-3];
  facet(g,shape,gradient(g,-10,20,'#eed8ff','#7754b4'),'#f8edff');
  facet(g,[-10,-7,-3,-7,-3,7,-10,7,-8,2,-8,-2],'#67439d');
  g.fillStyle='#f5e6ff';
  for(let i=-6;i<=6;i+=4) g.fillRect(-3.4,i,1.1,1.5);
  facet(g,[3,-6,5.3,-2.1,9.7,0,5.2,2.1,3,6,.7,2.1,-2,0,.8,-2.1],'#fff2bc');
  facet(g,[3,-3,4,0,3,3,1.7,0],'#a16ac9');
  g.restore();
}

export function lockSealAt(g,x,y,size,locked) {
  g.save();g.translate(x,y);g.scale(size/24,size/24);
  const light=locked?'#ffe1a2':'#87b7c2',edge=locked?'#f4ca74':'#6898a3';
  g.lineWidth=2.2;g.lineCap='round';
  g.strokeStyle=edge;
  g.beginPath();
  g.moveTo(-5,-1);g.lineTo(-5,-4);
  g.bezierCurveTo(-5,-11,5,-11,5,-4);
  if(locked) g.lineTo(5,-1);
  g.stroke();
  box(g,-8,-2,16,12,3,locked?'#a27439':'#365465',light);
  g.fillStyle=light;g.beginPath();g.arc(0,2,1.55,0,Math.PI*2);g.fill();
  g.fillRect(-.65,2,1.3,3.4);
  g.restore();
}

const WOLF_COLORS={
  shade:['#7596ad','#263b58','#c5ebfa'],
  swift:['#72cbd8','#28677c','#affffa'],
  breaker:['#e4a660','#69413b','#ffe4ac'],
  armor:['#d9e3ea','#52697d','#baf5ff'],
  howler:['#6ea3db','#29367c','#9cc6ff'],
  elite:['#e58085','#622d59','#ffc7bd'],
  boss:['#fa9a9e','#642d46','#ffe1ad'],
};
export function wolfAt(g,kind,x,y,size=23) {
  const paint=WOLF_COLORS[kind];
  if (!paint) return;
  g.save();g.translate(x,y);g.scale(size/30,size/30);g.lineWidth=.95;g.lineJoin='round';
  const [edge,fur,eyes]=paint;
  if(kind==='howler'){
    g.strokeStyle=edge;g.globalAlpha=.65;
    g.beginPath();g.arc(3,1,13,-.8,.9);g.stroke();
    g.beginPath();g.arc(4,1,17,-.65,.75);g.stroke();g.globalAlpha=1;
  }
  if(kind==='swift'){
    g.strokeStyle=edge;g.lineWidth=1.25;g.beginPath();
    g.moveTo(-17,-5);g.lineTo(-11,-5);g.moveTo(-19,1);g.lineTo(-12,1);g.stroke();
  }
  if(kind==='boss'){
    facet(g,[-12,-6,-16,-15,-10,-11,-8,-7],fur,edge);
    facet(g,[12,-6,16,-15,10,-11,8,-7],fur,edge);
  }
  facet(g,[-12,-6,-12,-13,-5,-8,0,-9,5,-8,12,-13,12,-5,14,0,10,5,6,5,4,12,-4,12,-6,6,-11,5,-14,1],fur,edge);
  facet(g,[-10,-9,-10,-5,-6,-6],'#bdc6cb');
  facet(g,[10,-9,10,-5,6,-6],'#bdc6cb');
  facet(g,[-8,4,-3,3,0,5,4,3,8,5,4,10,-4,10],edge);
  facet(g,[-9,-2,-3,-1,-4,2,-8,1],eyes);
  facet(g,[9,-2,3,-1,4,2,8,1],eyes);
  facet(g,[-2,6,2,6,0,8],'#1e2836');
  if(kind==='armor'){
    facet(g,[-8,-7,0,-9,8,-7,6,-2,0,-3,-6,-2],'#a7bac9','#f2fbfc');
    g.fillStyle='#4d6470';g.fillRect(-.7,-7.3,1.4,3.5);
  }else if(kind==='breaker'){
    facet(g,[-6,5,-3,6,-5,10],'#fff0bf');facet(g,[6,5,3,6,5,10],'#fff0bf');
  }else if(kind==='elite'||kind==='boss'){
    facet(g,[0,-13,2,-8,0,-4,-2,-8],eyes);
  }
  g.restore();
}
