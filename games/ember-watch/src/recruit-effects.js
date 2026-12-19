import { sound } from './audio.js';
import { triggerHaptic } from './platform.js';
import { ITEM_NAMES } from './expedition.js';
import { box, coinAt, coinPaint, gradient, iconAt, sans } from './canvas-art.js';

const chargeMs = 420;
const tau = Math.PI * 2;
const clamp = t => Math.max(0, Math.min(t, 1));

// Results have already been saved. The animation only controls their presentation.
export function startRecruitReveal(stage, result, onDone) {
  const ids = result.newItems;
  const rare = ids.length > 0;
  const duration = rare ? (ids.length>1 ? 2290 : 1540) : 580;
  const start = performance.now();
  let frame, closed = false, revealed = false;
  stage.recruitFx = { ids, start, total:result.totalGold };
  stage.onclick = finish;
  stage.classList.remove('compact');
  stage.dataset.unopened = 'false';
  sound.unlock();
  sound.playGachaCharge();
  triggerHaptic('light');
  function announce() {
    if (revealed) return;
    revealed = true;
    sound.playGachaReveal(rare);
    triggerHaptic(rare ? 'heavy' : 'medium');
  }
  function cancel() {
    closed = true;
    cancelAnimationFrame(frame);
    stage.onclick = null;
    stage.recruitFx = null;
  }
  function finish() {
    if (closed) return;
    cancel();
    announce();
    onDone();
  }
  function step() {
    if (closed) return;
    const elapsed = performance.now() - start;
    if (elapsed >= chargeMs) announce();
    if (elapsed >= duration) finish();
    else frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
  return { finish, cancel };
}

function sparkle(g,x,y,r) {
  g.beginPath();
  g.moveTo(x,y-r);
  for (let i=1;i<8;i++) {
    const a=i*tau/8, size=i%2 ? r*.26 : r;
    g.lineTo(x+Math.sin(a)*size,y-Math.cos(a)*size);
  }
  g.closePath(); g.fill();
}

// Draw directly in the panel's device-scaled coordinate space.
export function drawRecruitReveal(g,fx,x,y,w,h,now) {
  const t=now-fx.start, charge=clamp(t/chargeMs), shown=t>=chargeMs;
  const burst=clamp((t-chargeMs)/950), rare=fx.ids.length>0;
  const eased=1-Math.pow(1-burst,3);
  const cx=x+w/2, cy=y+h/2-(rare ? 9 : 0);
  const r=Math.min(h*.46,w*.55);
  g.save();
  g.beginPath(); g.rect(x,y,w,h); g.clip();
  const glow=g.createRadialGradient(cx,cy,0,cx,cy,r*1.2);
  glow.addColorStop(0,rare ? '#fff5b9' : '#ffe9af');
  glow.addColorStop(.36,rare ? '#f59121b0' : '#ffd36a55');
  glow.addColorStop(1,'rgba(255,138,21,0)');
  g.globalAlpha=shown ? 1 : charge*.8;
  g.fillStyle=glow; g.fillRect(x,y,w,h);
  if (rare && shown) {
    g.save(); g.translate(cx,cy); g.rotate(t*.00034);
    for (let i=0;i<20;i++) {
      const len=r*(i%2 ? 1.5 : 1.08);
      const ray=gradient(g,0,len,'#ffe5a3','rgba(253,166,53,0)');
      g.globalAlpha=.55-burst*.32;
      g.fillStyle=ray;
      g.beginPath(); g.moveTo(0,0); g.lineTo(-11,len); g.lineTo(11,len); g.fill();
      g.rotate(tau/20);
    }
    g.restore();
  }
  g.globalAlpha=shown ? 1-burst : .9;
  g.strokeStyle='#ffe59c'; g.lineWidth=shown ? 4-3*burst : 2;
  g.beginPath(); g.arc(cx,cy,shown ? 29+eased*r : 28+(1-charge)*r*.48,0,tau); g.stroke();
  for (let i=0;i<(rare ? 56 : 24);i++) {
    const v=(i*37%61)/61;
    const a=i*2.4+(shown ? .26*burst : (charge-1)*3);
    const d=shown ? 22+eased*r*(.38+v) : 15+(1-charge)*r*(.5+v);
    g.globalAlpha=shown ? 1-burst*.7 : .2+charge*.7;
    g.fillStyle=i%3 ? '#ffbb41' : '#fff5c3';
    sparkle(g,cx+Math.cos(a)*d,cy+Math.sin(a)*d,1.3+v*3.8);
  }
  g.globalAlpha=1;
  g.textAlign='center'; g.textBaseline='middle';
  if (!shown) {
    g.fillStyle='#ffdf7a';
    sparkle(g,cx,cy,9+charge*13);
  } else if (rare) {
    const pop=clamp((t-chargeMs)/420);
    const scale=1+2.7*(pop-1)**3+1.7*(pop-1)**2;
    g.font='700 14px '+sans; g.fillStyle='#ffe6a1';
    g.fillText('✦  传说降临  ✦',cx,Math.max(y+17,cy-115));
    const chosen=fx.ids.length>1&&t-chargeMs>=830?1:0;
    fx.ids.slice(chosen,chosen+1).forEach(id=>{
      const mid=cx, power=clamp((t-chargeMs-chosen*830)/290);
      g.globalAlpha=.4+.6*power;
      g.save();g.translate(mid,cy);
      if(id==='crow_scout'){
        g.strokeStyle='#ffbb61';g.lineWidth=2;
        for(const dir of [-1,1]){
          g.beginPath();g.moveTo(dir*18,8);
          g.quadraticCurveTo(dir*(46+35*power),-26,dir*(53+66*power),-42);g.stroke();
        }
      }else if(id==='triple_volley'){
        for(let i=-1;i<=1;i++) {
          g.save();g.translate(i*(35+35*power),0);g.rotate(i*.22-.62);
          g.fillStyle='#ffe19a';g.fillRect(-1.5,-37,3,74);sparkle(g,0,-40,6);g.restore();
        }
      }
      g.restore();
      g.save(); g.translate(mid,cy); g.scale(scale,scale);
      g.shadowColor='#ffae2a'; g.shadowBlur=12+6*Math.sin(t/170);
      box(g,-41,-41,82,82,41,gradient(g,-41,82,'#985017','#3b200c'),'#ffdc7c');
      g.shadowBlur=0;
      iconAt(g,id,0,0,80);
      g.restore();
      g.font='800 19px '+sans; g.fillStyle='#fff1be';
      g.fillText(ITEM_NAMES[id],mid,cy+65,w/fx.ids.length-12);
    });
  } else {
    coinAt(g,cx,cy,52);
    g.font='700 15px '+sans; g.fillStyle=coinPaint.bright;
    g.fillText('金币 +'+fx.total,cx,cy+42);
  }
  g.restore();
}
