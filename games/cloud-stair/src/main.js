import { makeCourse, predict, chargeFor, clamp, mix, ease, CLOUD_GATE } from './course.js';
import { createStage } from './stage.js';
import { createSound } from './audio.js';
import { loadArtKit } from './art-kit.js';

const steps=makeCourse();
const terminal=steps.length-1;
const U=(id)=>document.getElementById(id);
const html={
  game:U('game'),scene:U('scene'),intro:U('intro'),start:U('start'),retry:U('retry'),
  score:U('score'), height:U('height'),total:U('total'), streak:U('streak'),hint:U('hint'),
  sound:U('sound'), controls:U('controls'), banner:U('banner'), title:U('banner-title'),
  overline:U('banner-overline'),realm:U('realm-name'),result:U('result'),resultMark:U('result-mark'),
  resultTitle:U('result-title'),resultDetail:U('result-detail'),resultScore:U('result-score'),
  resultBest:U('result-best'),resultPerfect:U('result-perfect'),meter:U('meter-fill'),version:U('version'),
};
html.version.textContent='Demo '+__CLOUD_STAIR_VERSION__;
html.total.textContent=terminal;
const sound=createSound();
html.sound.setAttribute('aria-pressed','false');
html.sound.addEventListener('click',()=>{
  sound.toggle();
  html.sound.setAttribute('aria-pressed',String(sound.muted));
  html.sound.setAttribute('aria-label',sound.muted?'开启声音':'静音');
  html.sound.title=sound.muted?'开启声音':'静音';
});

async function boot(){
  html.start.disabled=true;
  html.start.textContent='云海正在展开…';
  try {
    const kit=await loadArtKit();
    const drawStage=createStage(html.scene,steps,kit);
    play(drawStage);
    html.start.innerHTML='踏上天梯 <span aria-hidden="true">↑</span>';
    html.start.disabled=false;
  } catch(error){
    console.warn('Cloud Stair could not initialize WebGL',error);
    html.start.textContent='此环境无法启动 3D';
    html.intro.querySelector('small').textContent='可以用支持 WebGL 2 的浏览器重新打开试玩文件。';
  }
}
boot();

function play(stage){
  const now=()=>performance.now()/1000;
  const inputTime=(event)=>{
    // Measure the actual pointer interval, even if a busy frame delayed delivery.
    const t=event.timeStamp/1000, current=now();
    return Number.isFinite(t)&&t>=0&&Math.abs(t-current)<12?Math.min(t,current):current;
  };
  const storeKey='cloud-stair.demo.best.v1';
  const point={x:0,y:0,s:0};
  let best=0;
  try{best=clamp(Number(localStorage.getItem(storeKey))||0,0,terminal);}catch{}
  let mode='intro',index=0,chain=0,perfects=0,jump=null,bannerEnd=0,started=0,input=null,last=now();
  const tile=()=>steps[index];
  const next=()=>steps[index+1];
  const inFlight=()=>mode==='leap'||mode==='fall'||mode==='clear';
  const announce=(overline,title,seconds)=>{
    html.overline.textContent=overline;
    html.title.textContent=title;
    html.banner.classList.add('show');
    bannerEnd=now()+seconds;
  };
  const clearBanner=()=>{
    html.banner.classList.remove('show');
    bannerEnd=0;
  };
  const setScore=()=>{
    html.height.textContent=index;
    html.streak.textContent=chain>1?'连踏 '+chain:'';
    html.realm.textContent=index<CLOUD_GATE?'青岚山门':'破云赤霞';
    html.hint.textContent=index===0?'按住蓄力 · 松开迈步':index<4?'看准落点，再松手':index<CLOUD_GATE?'距离变了 · 别照抄上一步':'台面变窄 · 踩中连踏';
  };
  function remember(){
    if(index<=best)return;
    best=index;
    try{localStorage.setItem(storeKey,String(best));}catch{}
  }
  function result(kind='win'){
    mode='result';
    clearBanner();
    input=null;
    html.controls.hidden=true;
    html.result.hidden=false;
    html.resultMark.textContent=kind==='win'?'云上有光':'云间一跤';
    html.resultTitle.textContent=kind==='win'?'踏过云门':kind==='short'?'迈短了':'迈过头了';
    html.resultDetail.textContent=kind==='win'
      ? '走完两重天。下一次试试多踩几步台心。'
      : kind==='short'
        ? '下次多按一小会儿，落脚点就能迈上台阶。'
        : '下次早点松手，别让脚尖越过台阶。';
    html.resultScore.textContent=index+' 阶';
    html.resultBest.textContent=best+' 阶';
    html.resultPerfect.textContent=perfects+' 次';
    html.retry.focus({preventScroll:true});
  }
  function restart(){
    index=0;chain=0;perfects=0;jump=null;input=null;mode='ready';started=now();
    point.x=0;point.y=0;point.s=0;
    stage.reset();
    clearBanner();
    setScore();
    html.intro.hidden=true;
    html.result.hidden=true;
    html.score.hidden=false;
    html.controls.hidden=false;
    html.retry.blur();
    html.start.blur();
    sound.activate();
  }
  function begin(id,stamp=now()){
    if(mode!=='ready'||input!==null||!next())return false;
    input=id;
    started=stamp;
    mode='charge';
    clearBanner();
    sound.activate();
    return true;
  }
  function release(id,stamp=now()){
    if(mode!=='charge'||input!==id||!next())return;
    const at=now();
    const q=chargeFor((stamp-started)*1000);
    const estimate=predict(point,next(),q);
    const distance=Math.abs(estimate.s-point.s);
    const duration=.35+.047*distance;
    const gathered=estimate.kind==='perfect'||estimate.kind==='land';
    const finishY=gathered ? estimate.y : estimate.kind==='short'
      ? Math.max(tile().y-.22,estimate.y-.17-Math.abs(estimate.offset)*.16)
      : estimate.y-.015;
    jump={
      from:{...point}, to:estimate, at, q, finishY,gathered,duration,
      target:next(), forward:next().i%2===0?1:-1,
    };
    input=null;
    mode='leap';
    sound.leap(q);
  }
  function cancel(){
    if(mode!=='charge')return;
    input=null;
    mode='ready';
    html.meter.style.transform='scaleX(0)';
  }
  function land(time){
    const { to }=jump;
    const target=jump.target;
    const perfect=to.kind==='perfect';
    if(perfect){chain++;perfects++;}else chain=0;
    index=target.i;
    point.x=target.x;
    point.y=target.y;
    point.s=to.s;
    setScore();
    remember();
    stage.land(time,target,point.x,point.s,perfect);
    sound.land(perfect);
    if(index===CLOUD_GATE){
      sound.vista();
      announce('第二重天','破云赤霞',2.8);
    }else if(perfect && index<terminal && (chain===1 || chain % 3===0)){
      announce(chain>1?'连踏 '+chain:'落在台心','踏云步',.76);
    }
    if(index===terminal){
      announce('越过云线','赤霞观',1.35);
      sound.vista();
      mode='clear';
      jump={...jump,clearedAt:time};
    }else{
      jump=null;
      mode='ready';
    }
  }

  function frame(stamp){
    const time=stamp/1000;
    const dt=clamp(time-last,0,.16);
    last=time;
    let phase=0,tumble=0,miss;
    if(mode==='leap'){
      phase=clamp((time-jump.at)/jump.duration,0,1);
      const { from,to,finishY,gathered }=jump;
      point.s=mix(from.s,to.s,phase);
      point.x=mix(from.x,to.x,ease(phase));
      const arc=.50+jump.q*.52;
      point.y=mix(from.y,finishY,phase)+Math.sin(phase*Math.PI)*arc;
      if(phase>=1){
        if(gathered)land(time);
        else{
          jump.dropAt=time;
          jump.drop={...point};
          mode='fall';
          sound.fall(to.kind);
        }
      }
    }
    if(mode==='fall'){
      miss=jump.to.kind;
      phase=1;
      tumble=clamp((time-jump.dropAt)/.66,0,1);
      const p=jump.drop;
      point.s=p.s+(miss==='long'?.49:-.31)*tumble;
      point.x=p.x+(miss==='long'?.15:-.12)*tumble*tumble;
      const bump=miss==='short'?Math.sin(Math.PI*tumble)*.09:0;
      point.y=p.y+bump-.42*tumble-3.25*tumble*tumble;
      if(tumble>=1)result(miss);
    }else if(mode==='clear' && time-jump.clearedAt>1.12){
      result();
    }else if(mode==='result' && jump?.dropAt!==undefined){
      tumble=1;
      miss=jump.to.kind;
      phase=1;
    }
    const charge=mode==='charge'?chargeFor((time-started)*1000):0;
    html.meter.style.transform='scaleX('+charge.toFixed(4)+')';
    if(bannerEnd&&time>bannerEnd)clearBanner();
    stage.draw({
      time,dt,point,tile:tile(),next:next(),
      probable:mode==='charge'&&next()?predict(point,next(),charge):null,
      charge,moving:inFlight()||tumble>0,phase,
      forward:jump?.forward||(next()?.i%2===0?1:-1),
      tumble,miss,intro:mode==='intro',end:mode==='result',
    });
    requestAnimationFrame(frame);
  }

  html.start.addEventListener('click',restart);
  html.retry.addEventListener('click',restart);
  html.game.addEventListener('pointerdown',(event)=>{
    if(event.target.closest('button')||!event.isPrimary||event.button!==0)return;
    if(begin(event.pointerId,inputTime(event))){
      event.preventDefault();
      try{html.game.setPointerCapture(event.pointerId);}catch{}
    }
  });
  html.game.addEventListener('pointerup',(event)=>release(event.pointerId,inputTime(event)));
  html.game.addEventListener('pointercancel',(event)=>{if(input===event.pointerId)cancel();});
  html.game.addEventListener('lostpointercapture',(event)=>{if(input===event.pointerId)cancel();});
  html.game.addEventListener('contextmenu',(event)=>event.preventDefault());
  window.addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  document.addEventListener('keydown',(event)=>{
    if(event.repeat || (event.code!=='Space'&&event.code!=='Enter'))return;
    if(event.code==='Enter'&&(mode==='intro'||mode==='result')){
      event.preventDefault();
      restart();
    }else if(event.code==='Space'&&(!event.target.closest?.('button')||event.target===html.retry)){
      if(mode==='intro'||mode==='result'){event.preventDefault();restart();}
      else if(begin('space',inputTime(event)))event.preventDefault();
    }
  });
  document.addEventListener('keyup',(event)=>{
    if(event.code!=='Space'||input!=='space')return;
    event.preventDefault();
    release('space',inputTime(event));
  });
  requestAnimationFrame(frame);
}
