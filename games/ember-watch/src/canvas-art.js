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
