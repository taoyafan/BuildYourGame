import { box, sans } from './canvas-art.js';

function aimLesson(g,width,height,age) {
  const mid=width/2, top=height*.55;
  const p=age%2200/2200;
  const t=Math.max(0,Math.min(1,(p-.12)/.43));
  const travel=68*t*t*(3-2*t);
  const x=mid+34-travel, y=top+29+travel;
  g.save();
  g.globalAlpha=Math.min(1,age/400);
  g.fillStyle='#ffd98a99';
  for (let i=0;i<68;i+=7) g.fillRect(mid+33-i,top+28+i,2,4);
  g.font='600 15px '+sans;
  const message='按住拖动，让光圈套住狼身，松手投矛';
  const w=Math.min(width-24,g.measureText(message).width+32);
  box(g,mid-w/2,top+134,w,40,14,'rgba(8,16,30,.9)','#d6ac60');
  g.fillStyle='#fff1cd'; g.fillText(message,mid,top+154,w-20);
  g.globalAlpha*=Math.max(0,Math.min(1,p/.12,(.68-p)/.13));
  const radius=29*(p<.12 ? .7+.3*p/.12 : 1+.4*Math.max(0,(p-.55)/.13));
  const halo=g.createRadialGradient(x,y,0,x,y,radius);
  halo.addColorStop(0,'#ffe8aaf0'); halo.addColorStop(.55,'#ffbe508c'); halo.addColorStop(1,'#ffbe5000');
  g.fillStyle=halo; g.lineWidth=2; g.strokeStyle='#fff4d2'; g.shadowBlur=18; g.shadowColor='#ffc85a';
  g.beginPath(); g.arc(x,y,radius,0,2*Math.PI); g.fill(); g.stroke();
  if (p>.1 && p<.42) {
    g.globalAlpha*=Math.min((p-.1)/.12,(.42-p)/.2);
    g.beginPath(); g.arc(x,y,30+(p-.1)*102,0,2*Math.PI); g.stroke();
  }
  g.restore();
}

function crystalLesson(g,view,crystal,now) {
  const {x,y}=crystal, pulse=(1-Math.cos(now*Math.PI/550))/2;
  g.save();
  g.lineWidth=3; g.strokeStyle='#ffe8a0'; g.shadowColor='#ffbc55'; g.shadowBlur=14;
  g.beginPath(); g.arc(x,y,30+10*pulse,0,Math.PI*2); g.stroke();
  g.shadowBlur=0;
  const tx=Math.min(view.width-66,Math.max(66,x)),ty=Math.max(view.top+24,y-68);
  box(g,tx-60,ty-16,120,32,16,'#ffd98a');
  g.font='700 15px '+sans; g.fillStyle='#241708'; g.fillText(crystal.magnet?'轻点吸取周围':'轻点这颗晶石',tx,ty);
  g.translate(x,y+6+13*pulse);
  g.beginPath(); g.moveTo(-4,14); g.lineTo(-4,0);
  g.bezierCurveTo(-4,-6,3,-6,3,0); g.lineTo(3,7); g.lineTo(13,10);
  g.quadraticCurveTo(18,12,15,24); g.lineTo(13,29); g.lineTo(-3,29);
  g.lineTo(-13,16); g.quadraticCurveTo(-15,10,-9,11); g.closePath();
  g.fillStyle='#ffedc2'; g.lineWidth=2; g.strokeStyle='#392f24'; g.fill(); g.stroke();
  g.restore();
}

// Transient text and HUD use the same logical coordinates and pixel density.
export function createBattleEffects(layer) {
  const popups = [];
  let banner = null, toast = null, previous = '';
  function expire(now){
    for(let i=popups.length-1;i>=0;i--)if(popups[i].until<=now)popups.splice(i,1);
  }
  function priority(text,kind){
    if(/打断|破甲|弱点命中|空中绝杀|一矛[0-9]+杀|多杀/.test(text))return 4;
    if(/正在呼援|啃咬|拒马断裂|援军抵达/.test(text))return 3;
    if(kind==='headshot'||kind==='pierce'||kind==='air'||kind==='weakspot')return 2;
    return 1;
  }
  function popup(x,y,text,kind,intensity=0,shotTag=null){
    if(shotTag){
      const old=popups.findIndex(p=>p.shotTag===shotTag);
      if(old>=0)popups.splice(old,1);
    }
    const now=performance.now();expire(now);
    const rank=priority(text,kind);
    const bucket=text.replace(/^(拾晶鸦 )?\+[0-9]+(?: 晶石)?$/,'$1晶石').replace(/^一矛[0-9]+杀!?$/,'一矛多杀');
    const similar=popups.find(p=>p.bucket===bucket&&now-p.start<190&&Math.abs(p.x-x)<95&&Math.abs(p.y-y)<32);
    if(similar){
      if(bucket==='一矛多杀')similar.text=text;
      else if(text.match(/\+[0-9]+/)&&similar.text.match(/\+[0-9]+/)&&bucket.includes('晶石')){
        const total=Number(similar.text.match(/\+([0-9]+)/)[1])+Number(text.match(/\+([0-9]+)/)[1]);
        similar.text=text.replace(/\+[0-9]+/,'+'+total);
      } else {
        similar.count++;
        similar.text=similar.base+' ×'+similar.count;
      }
      return 'merged';
    }
    const nearby=popups.filter(p=>Math.abs(p.x-x)<Math.min(126,16+8*Math.max(text.length,p.text.length))&&Math.abs(p.y-y)<33);
    const budget=4;
    const candidates=nearby.length?nearby:(popups.length>=budget?popups:[]);
    if(candidates.length){
      const victim=candidates.slice().sort((a,b)=>a.rank-b.rank||a.start-b.start)[0];
      if(rank<=victim.rank)return 'suppressed';
      popups.splice(popups.indexOf(victim),1);
    }
    popups.push({x,y,text,base:text,count:1,bucket,kind,rank,intensity,shotTag,start:now,until:now+750});
    return candidates.length?'replaced':'shown';
  }
  function paint(view, state, now, hudBottom) {
    const { width, height, top } = view;
    if (banner && banner.until <= now) banner = null;
    if (toast && toast.until <= now) toast = null;
    expire(now);
    const { tutorial, crystal, intel, bars, flash } = state;
    const animated = state.combo>=2 || tutorial || popups.length || bars.length || crystal || flash;
    const key = [width, height, view.ratio, view.bottom, top, hudBottom, banner?.title, toast?.title, intel].join('|');
    if (!animated && key === previous) return;
    previous = animated ? '' : key;
    layer.visible(!!(animated || banner || toast || intel));
    const canvas = layer.canvas;
    if (canvas.width !== Math.round(width * view.ratio)) canvas.width = Math.round(width * view.ratio);
    if (canvas.height !== Math.round(height * view.ratio)) canvas.height = Math.round(height * view.ratio);
    const g = canvas.getContext('2d');
    g.setTransform(view.ratio,0,0,view.ratio,0,0);
    g.clearRect(0, 0, width, height);
    if (flash > 0) {
      const grad = g.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width,height) / 2);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(1, 'rgba(230,52,40,' + Math.min(.7, flash) + ')');
      g.fillStyle = grad;
      g.fillRect(0, 0, width, height);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    function note(text, y, color, size = 14, x = width / 2) {
      g.font = '600 ' + size + 'px system-ui, sans-serif';
      const w = Math.min(width - 24, g.measureText(text).width + 26);
      x = Math.min(width - 12 - w / 2, Math.max(w / 2 + 12, x));
      y = Math.max(top + 14, Math.min(height - view.bottom - 20, y));
      g.fillStyle = 'rgba(10,25,33,.90)';
      g.fillRect(x - w / 2, y - size, w, size * 2);
      g.fillStyle = color;
      g.fillText(text, x, y, w - 16);
    }
    for (const bar of bars) {
      if (bar.y < top + 50) continue;
      g.fillStyle = '#14232a';
      g.fillRect(bar.x - 19, bar.y, 38, 5);
      g.fillStyle = '#eea967';
      if (bar.ratio > 0) g.fillRect(bar.x - 18, bar.y + 1, Math.max(2, 36 * bar.ratio), 3);
    }
    const y = Math.max(top + 98, height * .2, hudBottom + 21);
    if (toast) note(toast.title, y, '#ffde9f');
    else if (banner) {
      g.save();
      g.shadowColor = '#101726';
      g.shadowBlur = 7;
      g.shadowOffsetY = 2;
      g.fillStyle = '#ffe2a2';
      g.font = 'bold 23px system-ui, "PingFang SC", sans-serif';
      g.fillText(banner.title,width/2,y,width-36);
      g.restore();
      if (banner.sub) note(banner.sub, y + 33, '#d5eeed', 12);
    }
    if(state.combo>=2){
      const pulse=Math.max(0,(state.comboTime-2.28)/.22);
      g.save(); g.textAlign='right';
      g.shadowColor='#081524'; g.shadowBlur=5;
      g.globalAlpha=Math.min(1,state.comboTime*3);
      g.fillStyle=state.combo>=5?'#ffc465':'#fff4ca';
      g.font='italic 800 '+Math.round(22+5*pulse)+'px system-ui';
      g.fillText(state.combo,width-49,y+55);
      g.font='bold 13px system-ui'; g.fillText('连杀',width-18,y+57);
      g.fillRect(width-18-60*state.comboTime/2.5,y+72,60*state.comboTime/2.5,2);
      g.restore();
    }
    if (intel) note(intel,height-view.bottom-94,'#ffde9f');
    if (tutorial) aimLesson(g,width,height,state.lessonAge);
    if (crystal) crystalLesson(g,view,crystal,now);
    for (const p of popups) {
      const t = (p.until - now) / 750;
      g.globalAlpha = Math.min(1, t * 3);
      const pierce=p.kind==='pierce', size=pierce?18+p.intensity*3:16;
      g.font = 'bold '+size+'px system-ui, sans-serif';
      g.fillStyle = pierce?['#ffe6a3','#ffd780','#fff4d1'][p.intensity]:p.kind === 'normal' ? '#ffffff' : '#ffdb82';
      g.strokeStyle = '#14212a';
      g.lineWidth = pierce?4:3;
      const y = Math.max(top + size+3, p.y - (pierce?30:0) - 43 * (1 - t));
      const x=pierce?Math.min(width-46,Math.max(46,p.x)):p.x;
      g.strokeText(p.text,x,y);g.fillText(p.text,x,y);
    }
    g.globalAlpha = 1;
    layer.dirty();
  }
  return {
    paint,
    clear() { previous = ''; popups.length = 0; banner = null; layer.visible(false); },
    showBanner(title, sub) { banner = { title, sub, until: performance.now() + 3200 }; },
    toast(title) { toast = { title, until: performance.now() + 2600 }; },
    popup,
  };
}
