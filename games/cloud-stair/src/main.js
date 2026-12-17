import { makeCourse, predict, chargeFor, clamp, mix, ease, CLOUD_GATE, GUIDE_STEPS, realmAt } from './course.js';
import { createStage } from './stage.js';
import { createSound } from './audio.js';
import { loadArtKit } from './art-kit.js';
import { buildSharePoster } from './poster.js';
import {
  readStorage,
  writeStorage,
  consumeReviveSnapshot,
  triggerCommentRevive,
  triggerNoteRevive,
  hasFollowBonus,
  unlockFollowBonus,
} from './xhs-bridge.js';

const steps=makeCourse();
const terminal=steps.length-1;
const U=(id)=>document.getElementById(id);
const html={
  game:U('game'),scene:U('scene'),intro:U('intro'),start:U('start'),retry:U('retry'),
  score:U('score'), height:U('height'),total:U('total'), streak:U('streak'),hint:U('hint'),
  sound:U('sound'), controls:U('controls'), banner:U('banner'), title:U('banner-title'),
  overline:U('banner-overline'),realm:U('realm-name'),
  revive:U('revive'),reviveMark:U('revive-mark'),reviveTitle:U('revive-title'),
  reviveDetail:U('revive-detail'),reviveComment:U('revive-comment'),reviveNote:U('revive-note'),
  reviveFollow:U('revive-follow'),reviveFollowSub:U('revive-follow-sub'),
  reviveTip:U('revive-tip'),reviveSkip:U('revive-skip'),
  result:U('result'),resultMark:U('result-mark'),
  resultTitle:U('result-title'),resultDetail:U('result-detail'),resultScore:U('result-score'),
  resultBest:U('result-best'),resultPerfect:U('result-perfect'),meter:U('meter-fill'),version:U('version'),
};
html.version.textContent='v'+__CLOUD_STAIR_VERSION__;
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
    await play(drawStage);
    html.start.innerHTML='踏上天梯 <span aria-hidden="true">↑</span>';
    html.start.disabled=false;
  } catch(error){
    console.warn('Cloud Stair could not initialize WebGL',error);
    html.start.textContent='此环境无法启动 3D';
    html.intro.querySelector('small').textContent='当前设备或浏览器暂不支持 WebGL 渲染。';
  }
}
boot();

async function play(stage){
  const now=()=>performance.now()/1000;
  const inputTime=(event)=>{
    // Measure the actual pointer interval, even if a busy frame delayed delivery.
    const t=event.timeStamp/1000, current=now();
    return Number.isFinite(t)&&t>=0&&Math.abs(t-current)<12?Math.min(t,current):current;
  };
  const storeKey='cloud-stair.demo.best.v1';
  const point={x:0,y:0,s:0};
  let best=0;
  let followUnlocked=false;
  try {
    const [savedBest, savedFollow] = await Promise.all([readStorage(storeKey), hasFollowBonus()]);
    best=clamp(Number(savedBest)||0,0,terminal);
    followUnlocked=!!savedFollow;
  } catch {}

  let mode='intro',index=0,chain=0,perfects=0,jump=null,bannerEnd=0,started=0,input=null,last=now();
  let commentUsed=false,noteUsed=false,followUsed=false,pendingMiss='short',lastCapture='',reviveBusy=false;
  let rafId=0;

  const tile=()=>steps[index];
  const next=()=>steps[index+1];
  const realmName=()=>realmAt(index).name;
  const inFlight=()=>mode==='leap'||mode==='fall'||mode==='clear';
  const canRevive=()=>index>=1 && (!commentUsed || !noteUsed || !followUsed);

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
    html.realm.textContent=realmName();
    html.hint.textContent=index===0
      ? '按住蓄力 · 松开迈步'
      : index<GUIDE_STEPS
        ? '看准落点，感受蓄力节奏'
        : index<CLOUD_GATE
          ? '引导已隐去 · 凭手感估距'
          : '台面变窄 · 踩中台心连踏';
  };
  function remember(){
    if(index<=best)return;
    best=index;
    writeStorage(storeKey,String(best));
  }
  function updateReviveButtons(){
    html.reviveComment.disabled=commentUsed || reviveBusy;
    html.reviveNote.disabled=noteUsed || reviveBusy;
    html.reviveFollow.disabled=followUsed || reviveBusy;
    if(followUnlocked){
      html.reviveFollow.firstChild.textContent=followUsed?'仙缘护体已使用':'仙缘护体 · 立即复活';
      html.reviveFollowSub.textContent=followUsed?'本局已使用额外复活机会':'已解锁关注福利（本局剩余 1 次）';
    }else{
      html.reviveFollow.firstChild.textContent='关注作者 · 每局多 1 次复活';
      html.reviveFollowSub.textContent='点击右上角「···」关注作者后，点此开启仙缘护体';
    }
  }
  function openRevive(kind){
    mode='revive';
    pendingMiss=kind;
    clearBanner();
    input=null;
    reviveBusy=false;
    lastCapture=stage.captureScenic();
    html.controls.hidden=true;
    html.result.hidden=true;
    html.revive.hidden=false;
    html.reviveTip.hidden=true;
    html.reviveMark.textContent=kind==='short'?'差半寸踏阶':'一步迈过头';
    html.reviveTitle.textContent='第 '+index+' 阶 · 原阶续命';
    html.reviveDetail.textContent='已行至「'+realmName()+'」第 '+index+' 阶，选一种方式立即回到当前玉阶继续攀登。';
    updateReviveButtons();
  }
  function applyRevive(label){
    const cur=tile();
    point.x=cur.x;
    point.y=cur.y;
    point.s=cur.s;
    jump=null;
    input=null;
    reviveBusy=false;
    mode='ready';
    html.revive.hidden=true;
    html.result.hidden=true;
    html.intro.hidden=true;
    html.score.hidden=false;
    html.controls.hidden=false;
    setScore();
    sound.activate();
    sound.revive();
    announce(label,'踏云续命',1.5);
  }
  function result(kind='win'){
    mode='result';
    clearBanner();
    input=null;
    html.controls.hidden=true;
    html.revive.hidden=true;
    html.result.hidden=false;
    html.resultMark.textContent=kind==='win'?'云上有光':'云间一跤';
    html.resultTitle.textContent=kind==='win'?'踏过云门':kind==='short'?'迈短了':'迈过头了';
    html.resultDetail.textContent=kind==='win'
      ? '四十阶走过五重天。下一次试试多踩几步台心。'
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
    commentUsed=false;noteUsed=false;followUsed=false;reviveBusy=false;lastCapture='';
    point.x=0;point.y=0;point.s=0;
    stage.reset();
    clearBanner();
    setScore();
    html.intro.hidden=true;
    html.revive.hidden=true;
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
    sound.startCharge();
    return true;
  }
  function release(id,stamp=now()){
    if(mode!=='charge'||input!==id||!next())return;
    const at=now();
    const q=chargeFor((stamp-started)*1000);
    const estimate=predict(point,tile(),next(),q);
    const distance=Math.abs(estimate.s-point.s);
    const duration=.32+.047*distance;
    const gathered=estimate.kind==='perfect'||estimate.kind==='land'||estimate.kind==='stay';
    const finishY=gathered ? estimate.y : estimate.kind==='short'
      ? estimate.y-.12
      : estimate.y-.02;
    jump={
      from:{...point}, to:estimate, at, q, finishY, gathered, duration,
      stay:!!estimate.stay,
      target:estimate.stay ? tile() : next(),
      forward:next().i%2===0?1:-1,
    };
    input=null;
    mode='leap';
    sound.leap(q);
  }
  function cancel(){
    if(mode!=='charge')return;
    input=null;
    mode='ready';
    sound.stopCharge();
    html.meter.style.transform='scaleX(0)';
  }
  function land(time){
    const { to, stay }=jump;
    if(stay){
      point.x=tile().x;
      point.y=tile().y;
      point.s=to.s;
      sound.stay();
      jump=null;
      mode='ready';
      return;
    }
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
    const realm=realmAt(index);
    if(realm.start===index&&index>0){
      sound.vista();
      announce(realm.chapter,realm.name,2.8);
    }else if(perfect && index<terminal && (chain===1 || chain % 3===0)){
      announce(chain>1?'连踏 '+chain:'落在台心','踏云步',.76);
    }
    if(index===terminal){
      announce('四十阶 · 登顶','凌霄之上',1.35);
      sound.vista();
      mode='clear';
      jump={...jump,clearedAt:time};
    }else{
      jump=null;
      mode='ready';
    }
  }

  function frame(stamp){
    if(document.hidden){rafId=0;return;}
    const time=stamp/1000;
    const dt=clamp(time-last,0,.16);
    last=time;
    let phase=0,tumble=0,miss;
    if(mode==='leap'){
      phase=clamp((time-jump.at)/jump.duration,0,1);
      const { from,to,finishY,gathered,stay }=jump;
      point.s=mix(from.s,to.s,phase);
      point.x=mix(from.x,to.x,ease(phase));
      const arc=stay ? .22+jump.q*.18 : .50+jump.q*.52;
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
      const long=miss==='long';
      point.s=p.s+(long ? 1.26 : -.38)*ease(tumble);
      point.x=p.x+(long ? .48 : -.22)*tumble*tumble;
      const bump=long ? .24*Math.sin(Math.PI*tumble) : .13*Math.sin(Math.PI*clamp(tumble/.55,0,1));
      point.y=p.y+bump-(long ? .36*tumble+3.65*tumble*tumble : .24*tumble+2.8*tumble*tumble);
      if(tumble>=1){
        if(canRevive())openRevive(miss);
        else result(miss);
      }
    }else if(mode==='clear' && time-jump.clearedAt>1.12){
      result();
    }else if((mode==='result'||mode==='revive') && jump && jump.dropAt!==undefined){
      tumble=1;
      miss=jump.to.kind;
      phase=1;
    }
    const charge=mode==='charge'?chargeFor((time-started)*1000):0;
    if(mode==='charge')sound.updateCharge(charge);
    html.meter.style.transform='scaleX('+charge.toFixed(4)+')';
    if(bannerEnd&&time>bannerEnd)clearBanner();
    stage.draw({
      time,dt,point,tile:tile(),next:next(),
      probable:mode==='charge'&&next()?predict(point,tile(),next(),charge):null,
      charge,launchCharge:jump&&mode!=='clear'?jump.q:0,moving:mode==='leap'||mode==='fall'||tumble>0,phase,
      forward:(jump && jump.forward) || (next() && next().i%2===0 ? 1 : -1),
      tumble,miss,intro:mode==='intro',end:mode==='result'||mode==='revive',
    });
    rafId=requestAnimationFrame(frame);
  }

  function startLoop(){
    if(rafId || document.hidden)return;
    last=now();
    rafId=requestAnimationFrame(frame);
  }
  function stopLoop(){
    if(!rafId)return;
    cancelAnimationFrame(rafId);
    rafId=0;
  }

  // Revive handlers
  html.reviveComment.addEventListener('click',async()=>{
    if(reviveBusy||commentUsed)return;
    reviveBusy=true;
    updateReviveButtons();
    const poster=await buildSharePoster({
      snapshotDataUrl:lastCapture,stepIndex:index,realmName:realmName(),missKind:pendingMiss,perfects,
    });
    const caption='我在《踏云天梯》冲到第 '+index+' 阶（'+realmName()+'）一脚踩空了😭 谁能过我？';
    const res=await triggerCommentRevive({
      snapshot:{index,chain,perfects,noteUsed,followUsed},
      posterDataUrl:poster,
      caption,
    });
    if(res.ok && res.closedByContainer){
      html.reviveTip.textContent='已打开评论区，发完评论点卡片回来即刻原阶复活！';
      html.reviveTip.hidden=false;
      reviveBusy=false;
      updateReviveButtons();
    }else if(res.ok){
      commentUsed=true;
      applyRevive('评论打卡');
    }else{
      html.reviveTip.textContent='评论区唤起未完成，可重试或换其他方式复活。';
      html.reviveTip.hidden=false;
      reviveBusy=false;
      updateReviveButtons();
    }
  });

  html.reviveNote.addEventListener('click',async()=>{
    if(reviveBusy||noteUsed)return;
    reviveBusy=true;
    updateReviveButtons();
    const poster=await buildSharePoster({
      snapshotDataUrl:lastCapture,stepIndex:index,realmName:realmName(),missKind:pendingMiss,perfects,
    });
    const title='踏云天梯冲到第'+index+'阶！';
    const content='在《踏云天梯》爬到「'+realmName()+'」第 '+index+' 阶，结果差半步一脚踩空坠回凡间😭 #踏云天梯 #小红书小工具';
    const res=await triggerNoteRevive({posterDataUrl:poster,title,content});
    if(res.ok){
      noteUsed=true;
      applyRevive('分享绝景');
    }else{
      html.reviveTip.textContent='发布未完成，发完笔记即可立即原阶续命。';
      html.reviveTip.hidden=false;
      reviveBusy=false;
      updateReviveButtons();
    }
  });

  html.reviveFollow.addEventListener('click',async()=>{
    if(reviveBusy||followUsed)return;
    reviveBusy=true;
    updateReviveButtons();
    if(!followUnlocked){
      await unlockFollowBonus();
      followUnlocked=true;
    }
    followUsed=true;
    applyRevive('仙缘护体');
  });

  html.reviveSkip.addEventListener('click',()=>result(pendingMiss));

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
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      cancel();
      sound.stopCharge();
      stopLoop();
    }else{
      startLoop();
    }
  });
  document.addEventListener('keydown',(event)=>{
    if(event.repeat || (event.code!=='Space'&&event.code!=='Enter'))return;
    if(event.code==='Enter'&&(mode==='intro'||mode==='result')){
      event.preventDefault();
      restart();
    }else if(event.code==='Space'&&(!event.target.closest||!event.target.closest('button')||event.target===html.retry)){
      if(mode==='intro'||mode==='result'){event.preventDefault();restart();}
      else if(begin('space',inputTime(event)))event.preventDefault();
    }
  });
  document.addEventListener('keyup',(event)=>{
    if(event.code!=='Space'||input!=='space')return;
    event.preventDefault();
    release('space',inputTime(event));
  });

  // Restore snapshot automatically when returning from comment-revive
  const pendingSnap=await consumeReviveSnapshot();
  if(pendingSnap && pendingSnap.index>0 && pendingSnap.index<terminal){
    index=pendingSnap.index;
    chain=pendingSnap.chain||0;
    perfects=pendingSnap.perfects||0;
    commentUsed=!!pendingSnap.commentUsed;
    noteUsed=!!pendingSnap.noteUsed;
    followUsed=!!pendingSnap.followUsed;
    applyRevive('评论区归来');
  }

  startLoop();
}
