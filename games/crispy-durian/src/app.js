// 主交互控制、iOS 防长按选区三层防护、三阶段 UI 同步与相册保存手势直调
(function initApp() {
  var canvas = document.getElementById('canvas');
  var bootFallback = document.getElementById('bootFallback');
  var btnSound = document.getElementById('btnSound');
  const title = document.getElementById('title');
  const subtitle = document.getElementById('subtitle');
  const playPanel = document.getElementById('playPanel');
  const resultPanel = document.getElementById('resultPanel');
  const guide = document.getElementById('guide');
  var btnComment = document.getElementById('btnComment');
  var btnSave = document.getElementById('btnSave');
  var btnAgain = document.getElementById('btnAgain');
  var btnWish = document.getElementById('btnWish');
  var btnFeedback = document.getElementById('btnFeedback');

  var feedbackModal = document.getElementById('feedbackModal');
  var modalTitle = document.getElementById('modalTitle');
  var modalTags = document.getElementById('modalTags');
  var modalInput = document.getElementById('modalInput');
  var btnModalClose = document.getElementById('btnModalClose');
  var btnModalSend = document.getElementById('btnModalSend');
  var toastEl = document.getElementById('toast');

  var toastTimer = 0;
  var modalMode = 'wish';
  var busyAction = false;

  function showToast(msg) {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.hidden = true; }, 2200);
  }

  function blockSelection(e) {
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    e.preventDefault();
  }
  document.addEventListener('selectstart', blockSelection);
  document.addEventListener('contextmenu', blockSelection);
  document.addEventListener('gesturestart', blockSelection);

  const byId = id => document.getElementById(id);
  const bookKey = 'durian-album-' + IS_RELEASE;
  const pollKey = 'durian-poll-' + IS_RELEASE;
  const {grades,edges,results} = DurianEngine;
  const keys = results.flatMap(r=>r.pods ? grades.map((_,g)=>r.id+':'+g) : [r.id]);
  let found = [];
  try {
    const old = JSON.parse(localStorage.getItem(bookKey) || '[]');
    found = keys.filter(key=>old.includes(key) || key.endsWith(':0') && old.includes(key.split(':')[0]));
  } catch (err) {}
  const E=DurianEngine;
  const skins=[...E.flavors,...E.specials,...E.gifts,...E.stars,E.mystery,E.galaxy,E.berry,E.aurora,E.blackgold,E.honey];
  const trophies=[
    ['win','第一桶金','首次盈利','100 币',100],
    ['loss','看走眼','首次亏损','手电筒 +2',2],
    ['five','满满当当','开出五房','星蜜琉璃脆','honey'],
    ['gold','史诗初现','开出史诗果肉','手电筒 +3',3],
    ['diamond','传说降临','开出传说果肉','500 币',500],
    ['pair','好事成双','一颗开出两房以上传说','手电筒 +5',5],
    ['full','满盘传说','多房全是传说','称号 · 传说收藏家','title'],
    ['rich','一夜暴富','单颗回报达到 20 倍','2000 币',2000],
    ['egg','奇遇猎人','开出隐藏物品','手电筒 +2',2],
    ['million','百万富翁','资产峰值达到百万','10000 币',10000]
  ];
  function node(parent,tag,text='',cls=''){
    const el=document.createElement(tag);
    el.textContent=text;el.className=cls;parent.appendChild(el);return el;
  }
  function ready(id){return wallet.stats[id]&&!wallet.claimed[id];}
  function badgeIcon(root,index){
    const c=node(root,'canvas','','badgeArt');
    const img=E.art.medals,w=img.width/4,h=img.height/3;
    c.width=c.height=180;
    const row=Math.floor(index/4);
    const start=[0,.99,1.94][row],end=[.99,1.94,3][row];
    c.getContext('2d').drawImage(img,w*(index%4),h*start,w,h*(end-start),0,0,180,180);
    return c;
  }
  const skinPage=key=>skins.some(s=>s.id===key)?1:0;
  function refreshAlbumUI(){
    const pending=trophies.filter(([id])=>ready(id)).length;
    const book=byId('book'),hall=byId('awards');
    if(!book.children.length){
      badgeIcon(book,11);node(book,'span','图鉴');
      badgeIcon(hall,10);node(hall,'span','荣誉');
    }
    book.classList.toggle('spark',wallet.unread.length>0);
    hall.classList.toggle('spark',pending>0);
    byId('progress').textContent=(found.length+wallet.skins.length)+' / '+(keys.length+skins.length);
    for(const b of byId('tabs').children)b.classList.toggle('spark',wallet.unread.some(key=>skinPage(key)===Number(b.dataset.page)));
  }
  function renderIcon(root,r,g){
    const c=node(root,'canvas');
    c.width=c.height=144;
    E.thumbnail(c,r,g);
    return c;
  }
  const charmCount=()=>E.charms.filter(r=>found.includes(r.id)).length;
  const charmComplete=()=>charmCount()===E.charms.length;
  function finalizeAlbum(out,flavor,fresh){
    const list=byId('discoveries');
    list.replaceChildren();
    const r=results.find(x=>x.id===out.id);
    const additions=[];
    out.newLots=[];
    for(let i=0;i<(out.pods||1);i++){
      const g=out.lots[i]?.grade||0;
      const key=out.pods?out.id+':'+g:out.id;
      if(found.includes(key))continue;
      found.push(key);
      additions.push({key,g,page:0,label:r.title+(out.pods?'·'+grades[g]:'')});
      out.newLots.push(i);
    }
    if(!wallet.skins.includes(flavor.id)){
      wallet.skins.push(flavor.id);
      additions.push({key:flavor.id,page:1,label:flavor.name});
    }
    try{localStorage.setItem(bookKey,JSON.stringify(found));}catch{}
    if(fresh){
      for(const entry of additions){
        wallet.unread.push(entry.key);
        const b=node(list,'button','','newDrop');
        if(entry.page===1)skinIcon(b,flavor);else renderIcon(b,r,entry.g);
        node(b,'span','新 '+entry.label);
        b.dataset.key=entry.key;
        b.onclick=()=>openAlbum(entry.page,entry.key);
      }
      if(out.exclusive && additions.some(a=>a.key===out.id) && charmComplete()){
        showToast('集齐 5 款！星河琉璃脆已加入普通摊位');
      }
      if(out.egg)wallet.odd[out.id]={grams:out.lots[0].grams,value:out.value};
      recordRound(out);
    }else out.newLots=[];
    saveWallet();
    refreshAlbumUI();
  }
  function recordRound(out){
    const stats=wallet.stats;
    const diamonds=out.lots.filter(p=>p.grade===3).length;
    const ratio=out.cost?out.value/out.cost:0;
    const mark={win:out.value>out.cost,loss:out.value<out.cost,five:out.pods===5,
      gold:out.lots.some(p=>p.grade===2),diamond:diamonds,pair:diamonds>=2,full:out.full,
      rich:ratio>=20,egg:out.egg,million:wallet.peak>=1e6};
    for(const k in mark)if(mark[k])stats[k]=true;
    const card={name:markets[out.market||0].variety+' · '+out.title,grams:out.lots.reduce((s,p)=>s+p.grams,0),cost:out.cost,value:out.value,ratio};
    if(!wallet.priciest||card.value>wallet.priciest.value)wallet.priciest=card;
    if(ratio>(wallet.luck?.ratio||0))wallet.luck=card;
    out.record=card===wallet.priciest||card===wallet.luck;
    if(out.record||out.egg)out.desc=(out.record?'新纪录 · ':'')+card.grams+'g'+(ratio?' · '+ratio.toFixed(2)+' 倍回报':'');
    if(IS_RELEASE)submitRanks();
  }
  // 云榜保留五位有效数字，本地记录保留精确值。
  function moneyScore(n){
    const exp=Math.max(0,Math.floor(Math.log10(Math.max(1,n)))-4);
    return exp*90000+Math.floor(n/10**exp);
  }
  function readMoney(n){
    const exp=Math.max(0,Math.floor((n-10000)/90000));
    return (n-exp*90000)*10**exp;
  }
  function scores(){return [Math.round((wallet.luck?.ratio||0)*100),wallet.rounds,trophies.filter(([id])=>wallet.stats[id]).length,moneyScore(wallet.peak),moneyScore(wallet.priciest?.value||0)];}
  async function rankingAPI(){
    const x=window.xhs,mt=x?.miniTool;
    if(!mt?.getRankList||!mt.submitScore)return null;
    const opts=x.launchOptions?.miniToolEnv?x.launchOptions:await mt.getLaunchOptions?.();
    return Number(opts?.miniToolEnv?.buildVersion)>=9510000?mt:null;
  }
  async function submitRanks(){
    try{
      const mt=await rankingAPI();
      if(mt)for(const [i,n] of scores().entries())if(n>0){
        try{await mt.submitScore({board:i+1,score:Math.min(1000000,n)});}catch{}
      }
    }catch{}
  }
  function skinIcon(root,f){
    const tile=node(root,'canvas');tile.width=160;tile.height=174;
    E.displayOffer(tile,{flavor:f,swell:.68,fresh:.7});
    return tile;
  }
  const coins=n=>n>=1e8?(n/1e8).toFixed(1)+'亿':n>=1e5?(n/1e4).toFixed(1)+'万':n.toLocaleString();
  function rankings(root){
    const s=scores();
    const tabs=node(root,'div','','rankTabs'),body=node(root,'div','','scoreList');
    const units=['倍','颗','项','币','币'];
    let selected;
    ['回报榜','开果榜','成就榜','财富榜','天价榜'].forEach((label,i)=>{
      const b=node(tabs,'button',label);
      b.onclick=async()=>{
        selected=i;
        for(const tab of tabs.children)tab.classList.toggle('chosen',b===tab);
        function formatScore(amount){
          return (i>=3?coins(readMoney(amount)):i?amount:(amount/100).toFixed(2))+units[i];
        }
        function scoreRow(rank,name,amount){
          const row=node(body,'div','','scoreRow');
          node(row,'b',rank);node(row,'span',name);
          node(row,'strong',formatScore(amount));
        }
        body.replaceChildren();
        if(s[i])scoreRow('★','我的纪录',s[i]);
        else node(body,'p',i===0?'买一颗榴莲，挑战最高回报':'还没有纪录','subtle');
        const status=node(body,'p','正在读取总榜…','subtle');
        try{
          const mt=await rankingAPI();
          if(!mt)throw Error();
          const reply=await Promise.race([mt.getRankList({board:i+1,period:'all'}),new Promise((_,reject)=>setTimeout(reject,4000))]);
          if(selected!==i)return;
          if(!Array.isArray(reply.data))throw Error();
          if(!reply.data.length){status.textContent='总榜等待首位上榜玩家';return;}
          status.remove();
          const podium=node(body,'div','','podium');
          for(const [j,p] of reply.data.entries()){
            if(j>=3){scoreRow(j+1,p.nickname||'匿名摊主',p.score);continue;}
            const el=node(podium,'div','','place place'+j);
            badgeIcon(el,[10,4,0][j]);
            node(el,'strong',p.nickname||'匿名摊主');
            node(el,'span',formatScore(p.score));
            node(el,'b',j+1);
          }
        }catch{if(selected===i)status.textContent='仅显示个人纪录';}
      };
    });
    tabs.firstChild.click();
    if(wallet.priciest||wallet.luck)node(root,'h4','我的高光时刻');
    for(const [label,c,idx] of [['天价榴莲',wallet.priciest,7],['最高回报',wallet.luck,6]]){
      if(!c)continue;
      const row=node(root,'div','','recordRow');
      badgeIcon(row,idx);
      const box=node(row,'div');node(box,'b',label);
      node(box,'small',c.name+' · '+c.grams+'g');
      node(row,'strong',idx===7?coins(c.value)+'币':c.ratio.toFixed(2)+'倍');
      row.onclick=()=>showToast('买入 '+c.cost+' 币　卖出 '+c.value+' 币');
    }
  }
  function claimPrize(id,reward,label){
    if(!ready(id))return;
    wallet.claimed[id]=true;
    if(reward==='title')wallet.title='传说收藏家';
    else if(reward==='honey')wallet.honey=true;
    else if(reward<10)wallet.scans+=reward;
    else {
      wallet.coins+=reward;
      wallet.peak=Math.max(wallet.peak,wallet.coins);
      cancelAnimationFrame(balanceFrame);showBalance(wallet.coins);
    }
    if(wallet.peak>=1e6)wallet.stats.million=true;
    if(IS_RELEASE)submitRanks();
    saveWallet();refreshAlbumUI();
    openHall(0);Sound.playGoldClink();showToast('已领取 '+label);
  }
  function openHall(page=0){
    release();
    byId('hall').hidden=false;
    const root=byId('hallContent'),tabs=byId('hallTabs');
    tabs.replaceChildren();root.replaceChildren();root.scrollTop=0;
    ['成就','排行榜'].forEach((title,i)=>{
      const b=node(tabs,'button',title,page===i?'chosen':'');
      b.onclick=()=>openHall(i);
    });
    if(page){rankings(root);return;}
    const earned=scores()[2];
    const status=node(root,'div','','statusLine');
    node(status,'b',wallet.title||E.rank(found.length).title);
    node(status,'span','已达成 '+earned+' / '+trophies.length);
    node(node(root,'div','','track'),'i').style.width=earned/trophies.length*100+'%';
    const order=id=>ready(id)?0:wallet.claimed[id]?2:1;
    const list=trophies.map((t,i)=>[...t,i]).sort((a,b)=>order(a[0])-order(b[0]));
    for(const [id,title,desc,label,reward,i] of list){
      const complete=wallet.claimed[id];
      const row=node(root,'div','','medalRow '+(ready(id)?'earned':complete?'collected':''));
      badgeIcon(row,i);
      const content=node(row,'div');
      node(content,'b',title);node(content,'small',desc);
      const action=node(row,'button',complete?'已领取':label);
      if(ready(id)){
        node(action,'small','领取');
        action.onclick=()=>claimPrize(id,reward,label);
      }else action.disabled=true;
    }
  }
  byId('awards').onclick=()=>openHall();
  byId('closeHall').onclick=()=>{byId('hall').hidden=true;};

  let watch;
  function previewItem(r,g,f){
    const dialog=byId('itemView'),box=byId('itemBody');
    dialog.hidden=false;box.replaceChildren();
    function action(text,fn){node(box,'button',text,'getItem').onclick=fn;}
    if(f){
      skinIcon(box,f);
      node(box,'h3',f.name);
      const seen=wallet.skins.includes(f.id);
      if(f===E.mystery){
        node(box,'p','发布视频笔记，免费开星愿小榴莲。首开必得套娃限定，之后有机会开出限定或三房以上果肉。');
      }else if(f===E.galaxy){
        node(box,'p',charmComplete()?'已加入普通摊位上排。':'集齐 5 款套娃限定解锁，已收集 '+charmCount()+' / 5');
      }else if(f.pack==='stars'){
        node(box,'p',wallet.stars?'星空糖衣已加入普通货架。':'首次发布视频笔记，解锁整套星空糖衣。');
      }else if(f.pack && !wallet[f.pack]){
        node(box,'p',f.pack==='vip'?'珍品礼包 · 12 款糖衣':'梦幻礼包 · 12 款糖衣');
        action('查看礼包',openFollowModal);
      }else if(f.from){
        node(box,'p','从'+markets[f.from].name+'开始出现，高级摊位更常见。');
      }else if(f.layers&&!wallet.vip){
        node(box,'p','关注解锁极光夜市，每日前 3 颗享果肉加成，另有 6 款限定彩蛋。');
        action('查看领取方式',openFollowModal);
      }else if(f===E.berry&&!wallet.berry){
        node(box,'p','去原笔记评论，领取蓝莓糖衣。');
        action('去评论区',claimBerry);
      }else if(f===E.honey&&!wallet.honey){
        node(box,'p','捏出五房，去成就里领取。');
        action('看成就',()=>{dialog.hidden=byId('album').hidden=true;openHall();});
      }else{
        node(box,'p',(f.layers?'双层糖壳，连碎两次':'薄脆糖壳，轻压开裂')+(seen?'':'。在'+(f.layers?'极光夜市':'水果摊')+'捏开即可收集'));
      }
    }else{
      renderIcon(box,r,g);
      node(box,'h3',(r.pods?grades[g]+' · ':'')+r.title);
      const history=wallet.odd[r.id];
      node(box,'p',history?history.grams+'g　'+history.value+' 币':r.desc);
    }
  }
  function openAlbum(page=0,target){
    release();
    const entries=byId('entries'),tabs=byId('tabs'),scroll=byId('albumScroll');
    byId('album').hidden=false;
    watch?.disconnect();
    entries.replaceChildren();tabs.replaceChildren();scroll.scrollTop=0;
    entries.className=page?'skinGrid':'fruitGrid';
    ['果肉','脆皮'].forEach((label,i)=>{
      const b=node(tabs,'button',label,i===page?'chosen':'');
      b.dataset.page=i;b.onclick=()=>openAlbum(i);
    });
    const next=[[4,15],[15,35],[29,60]].find(([n])=>found.length<n);
    byId('tip').textContent=page?'已收集 '+wallet.skins.length+' / '+skins.length+' 款':next?'再集齐 '+(next[0]-found.length)+' 格，卖价提升 '+next[1]+'%':'卖价已提升 60%';
    function shine(b){
      const key=b.dataset.key;
      if(!wallet.unread.includes(key))return;
      b.classList.add('gleam');
      for(const chip of Array.from(byId('discoveries').children))if(chip.dataset.key===key)chip.remove();
      wallet.unread=wallet.unread.filter(k=>k!==key);
      saveWallet();refreshAlbumUI();
    }
    if(window.IntersectionObserver)watch=new IntersectionObserver(changes=>{
      for(const ch of changes)if(ch.intersectionRatio>=.65){shine(ch.target);watch.unobserve(ch.target);}
    },{root:scroll,threshold:.65});
    let focus;
    function mark(b,key){
      b.dataset.key=key;
      if(target===key)focus=b;
      if(wallet.unread.includes(key)){
        if(watch)watch.observe(b);else shine(b);
      }
    }
    function cell(r,g){
      const key=r.pods?r.id+':'+g:r.id,seen=found.includes(key);
      const b=node(entries,'button','','collect '+(seen?'seen':'locked'));
      if(r.exclusive){
        b.classList.add('charmCell');
        if(!seen){
          if(r===E.charms[E.charms.length-1])b.textContent='?';else renderIcon(b,r,0);
          b.setAttribute('aria-label','套娃限定，查看获取方式');
          b.onclick=()=>{
            const box=byId('itemBody');
            box.replaceChildren();
            node(box,'h3','套娃限定');
            node(box,'p','开出小榴莲后发布视频笔记，就能捏开它。首开必得一款，之后每次有 35% 机会开出限定。');
            node(box,'p','集齐 5 款，解锁星河琉璃脆。');
            byId('itemView').hidden=false;
          };
          return;
        }
      }
      if(r.night){
        b.classList.add('nightCell');
        b.setAttribute('aria-label','极光夜市限定，查看获取方式');
        if(!seen){
          b.textContent='?';
          b.onclick=()=>{
            const box=byId('itemBody');
            box.replaceChildren();
            node(box,'h3','极光夜市限定');
            node(box,'p',wallet.vip?'在极光夜市开榴莲，有机会遇见这款彩蛋。':'领取关注礼包，解锁极光夜市。');
            node(box,'button',wallet.vip?'去极光夜市':'查看礼包','getItem').onclick=()=>wallet.vip?visitNight():openFollowModal();
            byId('itemView').hidden=false;
          };
          return;
        }
      }
      if(!r.pods&&!seen){b.textContent='?';b.disabled=true;return;}
      if(r.pods)b.style.setProperty('--grade',edges[g]);
      renderIcon(b,r,g);
      b.disabled=!seen;
      b.setAttribute('aria-label',r.title+(r.pods?' '+grades[g]:''));
      if(seen){mark(b,key);b.onclick=()=>previewItem(r,g);}
    }
    if(!page){
      node(entries,'b','');
      grades.forEach((v,g)=>{const label=node(entries,'b',v);label.style.setProperty('--grade',edges[g]);});
      for(const r of results.slice(5,11)){
        node(entries,'strong',r.title);grades.forEach((_,g)=>cell(r,g));
      }
      const hidden=[results[4],...results.slice(0,4),...results.filter(r=>r.night)];
      const heading=node(entries,'h4','隐藏款  '+hidden.filter(r=>found.includes(r.id)).length+' / '+hidden.length);
      node(heading,'button','✦ 极光夜市限定 ↓','nightJump').onclick=()=>entries.querySelector('.nightCell').scrollIntoView({block:'nearest'});
      for(const r of hidden)cell(r);
      const group=node(entries,'h4','套娃限定  '+charmCount()+' / 5');
      node(group,'button',charmComplete()?'已解锁星河琉璃脆':'集齐送星河琉璃脆','nightJump').onclick=()=>previewItem(null,null,E.galaxy);
      for(const r of E.charms)cell(r);
    }else{
      for(const f of skins){
        const seen=wallet.skins.includes(f.id);
        const b=node(entries,'button','','collect '+(seen?'seen':'locked'));
        skinIcon(b,f);node(b,'span',f.name);
        const gate=f===E.galaxy?'collection':f===E.mystery?'mini':f.layers?'vip':f.pack;
        if(gate){
          const label=gate==='collection'?(charmComplete()?'已解锁':'集齐套娃'):gate==='mini'?'套娃专属':gate==='stars'?(wallet.stars?'星空系列':'发布笔记'):gate==='vip'?(wallet.vip?(f.layers?'夜市限定':'关注礼包'):'关注解锁'):(wallet.social?'互动礼包':'互动解锁');
          node(b,'small',label,'skinGate');
        }
        mark(b,f.id);b.onclick=()=>previewItem(null,null,f);
      }
    }
    refreshAlbumUI();
    if(!focus)focus=Array.from(entries.children).find(b=>wallet.unread.includes(b.dataset.key));
    if(focus){focus.scrollIntoView({block:'nearest'});focus.classList.add('gleam');}
  }
  byId('book').onclick=()=>openAlbum(wallet.unread.length?skinPage(wallet.unread[0]):0);
  byId('closeBook').onclick=()=>{watch?.disconnect();byId('album').hidden=true;};
  byId('closeItem').onclick=()=>{byId('itemView').hidden=true;};
  let engine;
  let phase;
  // 仅记录本机可观察的事件，打开发布页不代表已发布。
  function track(key){
    const counts=wallet.events || (wallet.events={});
    counts[key]=(counts[key]||0)+1;
    saveWallet();
  }
  let stopReplay,previewTimer;
  const sheet=byId('replaySheet'),clip=byId('clip');
  function stopPreview(){
    clearTimeout(previewTimer);
    if(stopReplay)stopReplay();
    stopReplay=null;
  }
  let encoding,encodeTimer;
  function discardMovie(){
    clearTimeout(encodeTimer);
    if(encoding)encoding.cancel=true;
    encoding=null;
  }
  function prepareMovie(report,check){
    const key=engine.outcome.serial+':'+engine.outcome.value+':'+Sound.isEnabled();
    if(encoding?.key!==key){
      discardMovie();
      const job=encoding={key,report,check};
      function guard(){
        if(job.cancel)throw Error('cancel');
        job.check?.();
      }
      job.promise=DurianVideo.render(engine,(...args)=>{
        guard();
        if(!job.report && args[5]==='兼容')throw Error('defer');
        job.report?.(...args);
      },guard);
      job.promise.catch(()=>{if(encoding===job)encoding=null;});
    }
    encoding.report=report;
    encoding.check=check;
    return encoding.promise;
  }
  function previewResult(){
    stopPreview();
    // 等待回放首帧时保留本局实际画面，避免闪入上一颗。
    const ctx=clip.getContext('2d');
    const width=Math.min(canvas.width,canvas.height*9/16);
    ctx.drawImage(canvas,(canvas.width-width)/2,0,width,canvas.height,0,0,clip.width,clip.height);
    previewTimer=setTimeout(()=>{
      if(engine.phase!=='revealed'||busyAction||document.hidden||!byId('shop').hidden||!sheet.hidden)return;
      DurianVideo.warm(engine);
      if(typeof VideoEncoder==='function' && engine.quality>=.8){
        clearTimeout(encodeTimer);
        encodeTimer=setTimeout(()=>{
          if(!busyAction && !document.hidden && sheet.hidden && byId('shop').hidden && engine.phase==='revealed')prepareMovie();
        },1400);
      }

      track('clipStarted');
      stopReplay=DurianVideo.preview(engine,clip,true,()=>stopPreview());
    },350);
  }
  function closeReplay(){
    stopPreview();
    sheet.hidden=true;
    engine.paused=false;
    previewResult();
  }
  byId('highlight').onclick=()=>{
    if(busyAction)return;
    stopPreview();
    engine.paused=true;
    sheet.hidden=false;
    if(!Sound.isEnabled())showToast('声音已关闭，可在主界面开启');
    track('fullReplay');
    const full=byId('fullReplay');
    full.width=engine.quality<.8?720:1080;
    full.height=full.width*16/9;
    stopReplay=DurianVideo.preview(engine,full,false,()=>{});
  };
  byId('dismissReplay').onclick=closeReplay;
  byId('shareReplay').onclick=()=>{closeReplay();byId('btnMovie').click();};
  sheet.onclick=e=>{if(e.target===sheet)closeReplay();};
  function showNet(out){
    const quote=byId('quote');
    const rect=byId('balance').getBoundingClientRect();
    engine.coinTarget={x:rect.left+rect.width/2,y:rect.top+rect.height/2};
    quote.textContent=(out.cost?'买入 '+coins(out.cost):'免费领果')+
      (out.doubled?' · 翻倍后 ':' · 卖出 ')+coins(out.value)+' 币';
    quote.setAttribute('aria-label',DurianEngine.profit(out)+'，'+quote.textContent+'，查看明细');
  }
  function updateUI(st, pct) {
    if (phase !== st.phase) {
      phase = st.phase;
      if(phase!=='revealed')closeMiniStage();
      const revealed = phase === 'revealed';
      playPanel.hidden = revealed;
      resultPanel.hidden = !revealed;
      title.className = revealed ? 'reward' : '';
      title.textContent = '';
      const label = revealed ? st.outcome.title : '脆皮捏捏';
      for (const letter of label) {
        const span = document.createElement('span');
        span.textContent = letter;
        title.appendChild(span);
      }
      subtitle.textContent = revealed ? st.outcome.desc : '开榴莲 · ' + st.flavor.name;
      guide.textContent=st.outcome.peel?
        (phase==='crack'?'滑动剥脆皮，再往中间挤':'往中间揉，把果肉挤出来'):
        (phase==='crack'?'按下去，换个地方继续捏':'往中间揉，把果肉挤出来');
      if (revealed) {
        const out = st.outcome;
        title.classList.toggle('limitedTitle',!!out.exclusive);
        if(out.exclusive)subtitle.textContent=out.firstCharm?'套娃限定 · 首开惊喜':'套娃限定 · 抽中概率 '+out.chance+'%';
        const fresh=wallet.sold!==out.serial;
        if (fresh) {
          wallet.sold = out.serial;
          wallet.rounds++;
          if(out.egg==='mini')wallet.miniFound=true;
          delete wallet.pending;
          credit(out, out.value);
          track('finished');
          if(wallet.rounds===1 || wallet.rounds===3)track('finished'+wallet.rounds);
        }
        if (wallet.bonusSerial === out.serial && !out.doubled) { out.value *= 2; out.doubled = true; }
        finalizeAlbum(out,st.flavor,fresh);
        if(fresh && out.egg!=='mini' && wallet.rounds>=3 && !wallet.prompted && !(wallet.vip&&wallet.social)){
          setTimeout(()=>{
            if(engine.outcome!==out||busyAction||!sheet.hidden||!byId('shop').hidden||document.querySelector('.modal-mask:not([hidden])'))return;
            if(!wallet.prompted && !gift.hidden && !wallet.filmPending)openFollowModal();
          },3200);
        }
        const canDouble = !out.doubled && out.value > 0 && wallet.bonusSerial !== out.serial;
        btnComment.textContent = canDouble ? '评论晒图，收益翻倍' : (out.egg ? '晒彩蛋' : out.value < out.cost ? '晒翻车' : '晒收益');
        showNet(out);
        btnAgain.textContent = '下一颗 ›';
        btnAgain.disabled = false;
        showFilmReward();
        if(miniEligible()||wallet.miniReady)openMiniStage();

        if (fresh && out.full) showToast('每一房都是传说！');
        previewResult();
        Publish.saveSnapshot(engine.getSnapshot());
      }
    }
    byId('meterFill').style.transform = 'scaleX(' + (st.waitRelease ? 1 : pct/100) + ')';
    const peelReady=phase==='crack' && st.outcome.peel && pct===100 && !engine.finale;
    guide.hidden = phase === 'crack' && pct > 0 && !peelReady;
    if(peelReady)guide.textContent='轻轻一划就开壳';
    if (phase === 'squeeze') {
      const lots = st.outcome.lots.slice(0,st.count);
      if (lots.length) {

        const lot = lots[lots.length-1];
        const total = lots.reduce((sum,p) => sum+p.value,0);
        subtitle.textContent = lot.name + ' ' + lot.grams + 'g · 共 ' + total + ' 币';
      }
      guide.textContent=st.waitRelease?'两指张开再捏，或松手再按':pct>=38?'往中间推，或换个位置捏':'向内揉挤 · 双指也能捏';
    }
  }

  // 果体直接响应每根手指。
  const slots = new Map();
  let mouseDown = false;
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }
  function release() {
    slots.clear();
    mouseDown = false;
    if (engine) engine.onPointerUp();
  }
  canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    if (!engine) return;
    for (const t of Array.from(e.changedTouches)) {
      if (slots.size > 1) break;
      const slot = Array.from(slots.values()).includes(0) ? 1 : 0;
      slots.set(t.identifier, slot);
      engine.onPointerDown(...point(t), slot);
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    if (!engine) return;
    for (const t of Array.from(e.changedTouches)) {
      if (slots.has(t.identifier)) engine.onPointerMove(...point(t), slots.get(t.identifier));
    }
  }, { passive: false });
  for (const type of ['touchend', 'touchcancel']) {
    canvas.addEventListener(type, e => {
      for (const t of Array.from(e.changedTouches)) {
        if (!slots.has(t.identifier)) continue;
        const slot = slots.get(t.identifier);
        slots.delete(t.identifier);
        if (slots.size) engine.onPointerUp(slot);
        else release();
      }
    });
  }
  canvas.addEventListener('mousedown', e => {
    if (!engine || e.button !== 0) return;
    mouseDown = true;
    engine.onPointerDown(...point(e));
  });
  window.addEventListener('mousemove', e => {
    if (mouseDown) engine.onPointerMove(...point(e));
  });
  window.addEventListener('mouseup', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
  btnSound.addEventListener('click', function () {
    var next = !Sound.isEnabled();
    Sound.setEnabled(next);
    btnSound.setAttribute('aria-pressed', String(next));
    if (next) Sound.playCrunch(0.6);
  });

  const movieModal = document.getElementById('movieModal');
  const movieStatus = document.getElementById('movieStatus');
  const movieProgress = document.getElementById('movieProgress');
  const moviePreview = document.getElementById('moviePreview');
  const sendMovie = document.getElementById('sendMovie');
  const cancelMovie = document.getElementById('cancelMovie');
  let movieBlob, movieUrl, cancelled;

  function closeMovie() {
    moviePreview.pause();
    moviePreview.removeAttribute('src');
    moviePreview.load();
    if (movieUrl) URL.revokeObjectURL(movieUrl);
    movieUrl = movieBlob = null;
    movieModal.hidden = moviePreview.hidden = sendMovie.hidden = true;
    cancelMovie.disabled = false;
    engine.paused = false;
    busyAction = false;
  }

  cancelMovie.addEventListener('click', () => {
    if (movieBlob) return closeMovie();
    cancelled = true;
    movieStatus.textContent = '正在取消…';
  });

  function prizeState(){
    return {found:!!wallet.miniFound,reducedRate:wallet.miniDay===new Date().toDateString()||!!wallet.miniReady,stars:wallet.stars};
  }
  function miniEligible(){
    return engine.outcome.egg==='mini' && !wallet.miniReady && wallet.miniClaim!==engine.outcome.serial;
  }
  function playMini(){
    if(!wallet.miniReady || busyAction)return;
    if(!sheet.hidden)closeReplay();
    const fruit=wallet.miniReady;
    delete wallet.miniReady;
    startFruit(fruit);
  }
  const miniStage=byId('miniStage'),highlight=byId('highlight');
  function closeMiniStage(){
    if(miniStage.hidden)return;
    miniStage.hidden=true;
    resultPanel.prepend(highlight);
  }
  function openMiniStage(){
    if(!miniEligible()&&!wallet.miniReady)return;
    miniStage.hidden=false;
    miniStage.appendChild(highlight);
  }
  byId('miniClose').onclick=byId('miniSkip').onclick=closeMiniStage;
  byId('miniAction').onclick=()=>byId('btnMovie').click();
  function renderMiniStage(ready,confirm){
    const count=charmCount();
    const promise=!count?'首次开启必得限定':count===5?'全套集齐 · 还能开出高价值限定':
      count===4?'再集 1 款，解锁星河琉璃脆':'已集 '+count+' / 5 · 有机会开出新限定';
    byId('miniKicker').textContent=ready?'已解锁':confirm?'发布后回来开捏':'隐藏款出现';
    byId('miniPromise').textContent=promise;
    byId('miniAction').textContent=ready?'捏开星愿小榴莲':confirm?'我已发布，开小榴莲':'发布视频笔记解锁';
    byId('miniSkip').textContent=ready?'稍后再开':'暂时跳过';
    const lineup=byId('miniLineup');
    lineup.replaceChildren();
    E.charms.forEach((r,i)=>{
      const seen=found.includes(r.id),secret=!seen&&i===E.charms.length-1;
      const tile=node(lineup,'div','',secret?'secret':seen?'owned':'');
      tile.style.animationDelay=(.16+i*.075)+'s';
      renderIcon(tile,r,0);
      node(tile,'span',secret?'隐藏款':r.title);
    });
    const stars=byId('miniStars');
    if(!stars.childElementCount){
      E.thumbnail(byId('miniHero').querySelector('canvas'),E.results.find(r=>r.egg==='mini'));
      for(let i=0;i<22;i++){
        const dot=node(stars,'i','✦'),angle=i*2.4,r=43+i%5*4;
        dot.style.cssText='left:'+(50+Math.cos(angle)*r)+'%;top:'+(50+Math.sin(angle)*r)+'%;animation-delay:-'+(i*.37)+'s;font-size:'+(1+i%4*.52)+'vh';
      }
    }
    byId('miniReplayInfo').textContent=count?'星愿小榴莲 · 套娃限定 '+count+' / 5':'小榴莲首开必得 1 款限定宝贝';
  }
  function showFilmReward(){
    const ready=!!wallet.miniReady,mini=miniEligible();
    const confirm=wallet.filmPending===engine.outcome.serial && (mini||!wallet.stars);
    resultPanel.classList.toggle('miniPrize',mini||ready);
    sheet.classList.toggle('miniReplay',mini||ready);
    byId('miniReplayInfo').hidden=!(mini||ready);
    btnAgain.hidden=!!ready;
    btnAgain.textContent=confirm&&!mini?'暂时跳过':'下一颗 ›';
    if(mini||ready)renderMiniStage(ready,confirm);
    for(const button of [byId('btnMovie'),byId('shareReplay')]){
      button.classList.toggle('rewardAction',!!(ready||confirm));
      button.textContent=ready?'捏开星愿小榴莲':confirm?(mini?'我已发布，开小榴莲':'我已发布，领星空糖衣'):mini?'发布视频笔记，开小榴莲':'发布视频笔记';
    }
    for(const button of document.querySelectorAll('.filmReward')){
      button.replaceChildren();
      button.hidden=!!wallet.stars&&!mini&&!ready&&wallet.starClaim!==engine.outcome.serial;
      if(button.hidden)continue;
      if((mini||ready)&&resultPanel.contains(button)){
        button.disabled=false;
        button.classList.remove('secondaryFilm');
        renderIcon(button,E.results.find(r=>r.egg==='mini'),0);
        node(button,'span','星愿小榴莲 · 查看限定奖励 ›');
        button.onclick=openMiniStage;
        continue;
      }
      const claimed=wallet.stars&&!mini&&!ready;
      if(!confirm&&!ready)skinIcon(button,mini?E.mystery:E.stars[5]);
      node(button,'span',ready?'稍后再开':confirm?'重新发布　↗':mini?
        (wallet.stars?'集齐 5 款送星河琉璃脆':'首发再领 12 款星空糖衣'):
        claimed?'12 款星空糖衣已加入货架':'首次发布视频笔记 · 领 12 款星空糖衣');
      button.classList.toggle('secondaryFilm',!!(ready||confirm));
      button.disabled=claimed;
      button.onclick=()=>{
        if(!sheet.hidden)closeReplay();
        if(ready)openMiniStage();else makeMovie();
      };
    }
  }
  function grantFilmReward(waitForTap=false){
    delete wallet.filmPending;
    if(!wallet.stars){
      wallet.stars=true;
      wallet.starClaim=engine.outcome.serial;
      track('starsUnlocked');
    }
    if(miniEligible()){
      wallet.miniReady=E.bonusFruit(engine.outcome.priceTier??level(wallet.peak),charmCount()===0);
      wallet.miniDay=new Date().toDateString();
      wallet.miniClaim=engine.outcome.serial;
      track('miniUnlocked');
    }
    saveWallet();
    Sound.playGoldClink();
    if(wallet.miniReady&&waitForTap){
      showFilmReward();
      openMiniStage();
      previewResult();
    }else if(wallet.miniReady){
      playMini();
      showToast('小榴莲已解锁，按住开捏！');
    }else{
      showFilmReward();
      showToast('已解锁 12 款星空糖衣');
    }
  }
  function resumeFilm(){
    if(engine.phase!=='revealed'||wallet.filmPending!==engine.outcome.serial)return;
    if(busyAction && !movieModal.hidden)closeMovie();
    if(wallet.stars&&miniEligible()){
      grantFilmReward(true);
      return;
    }
    showFilmReward();
    if(miniEligible())openMiniStage();
    previewResult();
  }
  byId('miniOpen').onclick=playMini;
  byId('btnMovie').onclick=()=>{
    if(busyAction)return;
    if(wallet.miniReady)return playMini();
    if(wallet.filmPending===engine.outcome.serial && (miniEligible()||!wallet.stars))return grantFilmReward();
    makeMovie();
  };
  async function makeMovie(){
    if (busyAction) return;
    busyAction = true;
    stopPreview();
    track('videoRequested');
    cancelled = false;
    engine.paused = true;
    movieModal.hidden = movieProgress.hidden = false;
    movieProgress.value = 0;
    movieStatus.textContent = '正在准备竖屏视频…';
    cancelMovie.textContent = '取消生成';
    function check() {
      if (cancelled) throw Error('cancel');
    }
    function report(frame, count, width, height, fps, mode) {
      check();
      const stages={'准备':1,'混音':4,'编码音频':7,'封装':99};
      if(stages[mode]){
        movieProgress.value=stages[mode];
        movieStatus.textContent='正在'+mode+'…';
        return;
      }
      const pct = 8+Math.floor(90 * frame / count);
      movieProgress.value = pct;
      movieStatus.textContent =
        (mode === '兼容' ? '兼容模式 · ' : '') + '正在生成视频 ' + pct + '%';
    }
    try {
      movieBlob = await prepareMovie(report,check);
      check();
      if (window.xhs && window.xhs.miniTool) {
        movieStatus.textContent = '正在打开小红书…';
        cancelMovie.disabled = true;
        const serial=engine.outcome.serial;
        try {
          await Publish.postVideoNote(engine,movieBlob,null,()=>{
            // 打开编辑器前存本局编号，容器销毁后重进仍可自主确认。
            if(miniEligible()||!wallet.stars){
              wallet.filmPending=engine.outcome.serial;
              saveWallet();
            }
          });
          track('videoPageOpened');
          // 部分容器只回传打开编辑器成功，等待真正的返回事件再处理奖励。
        } catch (err) {
          if(engine.outcome.serial!==serial)return;
          delete wallet.filmPending;saveWallet();
          showToast(/cancel|取消/i.test(err.errMsg || err.message || '') ? '已取消发布' : '打开失败，请重试');
        } finally {
          if(engine.outcome.serial===serial){
            closeMovie();
            if(!document.hidden)showFilmReward();
            if(!document.hidden)previewResult();
          }
        }
        return;
      }
      movieUrl = URL.createObjectURL(movieBlob);
      moviePreview.src = movieUrl;
      moviePreview.poster = engine.exportPosterDataUrl('image/jpeg', 0.86);
      moviePreview.hidden = sendMovie.hidden = false;
      movieProgress.hidden = true;
      movieStatus.textContent = '成片预览 · ' + DurianVideo.seconds + ' 秒' + (Sound.isEnabled() ? '' : ' · 静音');
      sendMovie.textContent = '下载视频';
      cancelMovie.textContent = '返回结果';
      Promise.resolve(moviePreview.play()).catch(() => {});
    } catch (err) {
      closeMovie();
      if (!cancelled) {
        console.warn('视频生成失败', err);
        showToast(err.message && err.message.includes('无法混音') ? err.message : '视频生成失败，请重试');
      }
    }
  }

  sendMovie.addEventListener('click', async () => {
    if (!movieBlob || sendMovie.disabled) return;
    moviePreview.pause();
    sendMovie.disabled = cancelMovie.disabled = true;
    try {
      await Publish.postVideoNote(engine, movieBlob, movieUrl);
      if (window.xhs && window.xhs.miniTool) closeMovie();
      else showToast('已请求下载视频');
    } catch (err) {
      const msg = err && (err.errMsg || err.message) || '';
      showToast(/cancel|取消/i.test(msg) ? '已取消发布' : '发布失败，请重试');
    } finally {
      sendMovie.disabled = cancelMovie.disabled = false;
    }
  });

  function rewardComment(type,draft){
    if(busyAction)return;
    busyAction=true;
    const ticket={type,serial:engine.outcome.serial,left:false};
    Publish.postComment(engine,draft,type==='double',showToast,()=>{
      wallet.comment=ticket;
      track('commentRequested');
    }).then(ok=>{
      busyAction=false;
      if(wallet.comment!==ticket)return;
      if(!ok){
        delete wallet.comment;
        saveWallet();
        return;
      }
      if(ticket.type==='social'){
        // 部分容器只返回调用结果，页面不触发 visibilitychange。
        ticket.accepted=true;
        saveWallet();
        if(!ticket.left && !document.hidden)openFollowModal();
        else if(ticket.returned)onReturn();
        return;
      }
      settleComment();
      // 跳转后应用始终在前台，丢弃请求，避免后续无关切后台领奖。
      setTimeout(()=>{
        if(wallet.comment===ticket && !ticket.left){
          delete wallet.comment;
          saveWallet();
        }
      },1500);
    });
  }
  let snapshotReady=false;
  function settleComment(){
    const ticket=wallet.comment;
    if(!ticket?.left || document.hidden || !engine || !snapshotReady)return;
    delete wallet.comment;
    busyAction=false;
    const out=engine.outcome;
    if(ticket.type==='double' && ticket.serial===wallet.sold && out.serial===ticket.serial &&
       !out.doubled && out.value>0 && wallet.bonusSerial!==ticket.serial){
      wallet.bonusSerial=ticket.serial;
      out.value*=2;
      out.doubled=true;
      credit(out,out.value/2);
      showNet(out);
      previewResult();
      btnComment.textContent='已翻倍';
      Publish.saveSnapshot(engine.getSnapshot());
      showToast('本颗收益已翻倍');
    }else if(ticket.type==='social' && !wallet.social){
      wallet.socialReady=true;openFollowModal();
    }else if(ticket.type==='berry' && !wallet.berry){
      wallet.berry=true;
      byId('itemView').hidden=true;
      refreshAlbumUI();
      showToast('已永久解锁碎钻蓝莓釉！');
    }else if(ticket.type==='scan'){
      wallet.scans+=3;
      refreshScanButton();
      showToast('已领取 3 次鉴宝手电筒');
    }
    track('commentReturned');
  }
  let filmLeft=false;
  function onLeave(){
    if(engine?.phase==='crack' && engine.sim.peel)release();
    if(!sheet.hidden)closeReplay();
    else stopPreview();
    if(wallet.filmPending)filmLeft=true;
    if(wallet.comment){
      wallet.comment.left=true;
      saveWallet();
    }
  }
  function onReturn(){
    if(filmLeft){
      filmLeft=false;
      setTimeout(()=>{if(!document.hidden)resumeFilm();},420);
    }
    if(wallet.comment?.type==='social' && wallet.comment.left){
      wallet.comment.returned=true;
      saveWallet();
    }
    // 同一轮跳转的取消回执可能紧跟在页面恢复事件之后。
    setTimeout(settleComment,400);
  }
  document.addEventListener('visibilitychange',()=>document.hidden?onLeave():onReturn());
  window.addEventListener('pagehide',onLeave);
  window.addEventListener('pageshow',onReturn);
  window.addEventListener('focus',()=>{
    if(snapshotReady && (filmLeft||wallet.comment?.left && wallet.comment.type==='social'))onReturn();
  });
  window.xhs?.miniTool?.onHide?.(onLeave);
  window.xhs?.miniTool?.onShow?.(onReturn);
  btnComment.addEventListener('click',()=>{
    const out=engine.outcome;
    const canDouble=!out.doubled && out.value>0 && wallet.bonusSerial!==out.serial;
    rewardComment('double',Publish.pickComment('double',engine,canDouble));
  });

  // 保存相册（严格按 JS-MEDIA-001 要求，直接写在点击手势回调词法作用域内）
  btnSave.addEventListener('click', function () {
    if (busyAction) return;
    var dataUrl = engine.exportPosterDataUrl('image/png', 1);
    var mt = window.xhs && window.xhs.miniTool;
    if (!mt || typeof mt.saveImageToPhotosAlbum !== 'function') {
      Publish.triggerBrowserDownload(dataUrl, '脆皮榴莲-' + engine.outcome.serial + '.png');
      showToast('已下载成品图');
      return;
    }
    busyAction = true;
    Publish.toTempUrl(dataUrl)
      .then(function (filePath) {
        return mt.saveImageToPhotosAlbum({ filePath: filePath });
      })
      .then(function () { showToast('已保存到系统相册'); })
      .catch(function (err) {
        var msg = (err && (err.errMsg || err.message)) || '';
        showToast(/cancel|取消/i.test(msg) ? '已取消保存' : '保存失败，请检查相册权限');
      })
      .then(function () { busyAction = false; });
  });

  const walletKey = 'durian-wallet-' + IS_RELEASE;
  let wallet = { stats:{},claimed:{},odd:{},skins:[],unread:[],market:0, rounds: 0, peak:500, coins: 500, best: 0, scans: 1, vip: false, berry: false };
  try {
    const parsed = JSON.parse(localStorage.getItem(walletKey));
    if (parsed) wallet = Object.assign(wallet, parsed);
    if(wallet.odd?.egg_matryoshka)wallet.miniFound=true;
    if(wallet.claimed.full)wallet.title='传说收藏家';
    for(const card of [wallet.luck,wallet.priciest]){
      if(card?.name)card.name=card.name.replace('上等','稀有').replace('黄金','史诗').replace('钻石','传说');
    }
  } catch (err) {}
  // 只迁移一次，之后切换手感不随版本号重置。
  if(!wallet.peelDefaultApplied){
    wallet.peel=true;
    if(wallet.pending)wallet.pending.peel=true;
    wallet.peelDefaultApplied=true;
    saveWallet();
  }
  // 预览存档保留原有资产，提供一次新版放大镜体验。
  if (!IS_RELEASE && !wallet.lensTrial) {
    wallet.scans=Math.max(1,wallet.scans);
    wallet.lensTrial=true;
    saveWallet();
  }
  let balanceFrame;
  function showBalance(n) {
    byId('balance').textContent = '金币 ' + (n < 1e6 ? n.toLocaleString() : (n >= 1e8 ? (n/1e8).toFixed(2)+'亿' : (n/1e4).toFixed(1)+'万'));
  }
  function credit(out, amount) {
    const before = wallet.coins;
    wallet.coins += amount;
    const peak=wallet.peak;
    wallet.peak = Math.max(wallet.peak,wallet.coins);
    announceUnlock(peak);
    wallet.best = Math.max(wallet.best, out.value - out.cost);
    saveWallet();
    cancelAnimationFrame(balanceFrame);
    const start = performance.now();
    function tick() {
      const t = Math.min(1,(performance.now()-start)/720);
      showBalance(before + Math.round(amount*(1-(1-t)**3)));
      if (t<1) balanceFrame = requestAnimationFrame(tick);
    }
    tick();
  }
  showBalance(wallet.coins);
  function saveWallet() {
    try { localStorage.setItem(walletKey, JSON.stringify(wallet)); } catch (err) {}
  }

  byId('quote').onclick=()=>{
    const o=engine.outcome,market=markets[o.market||0];
    const root=byId('billRows');
    root.replaceChildren();
    node(root,'h4',market.variety+' · '+engine.flavor.name);
    for(const lot of o.lots){
      const row=node(root,'div','','billLine');
      node(row,'span',(o.egg?o.title:lot.name)+'　'+lot.grams+'g');
      node(row,'b',lot.value.toLocaleString()+' 币');
    }
    const base=o.value/(o.doubled?2:1);
    node(root,'p','买入 '+o.cost+' · '+(o.lots.length?'卖出':'空壳残值')+base+(o.doubled?' · 晒评 +'+base:''));
    node(root,'strong',E.profit(o));
    byId('bill').hidden=false;
  };
  byId('closeBill').onclick=()=>{byId('bill').hidden=true;};
  // 只接续本版明确打开过的引导。切前后台、关弹窗、评论返回均不能在本次会话解锁。
  delete wallet.followPending;
  const canConfirmFollow=!wallet.vip && wallet.followStep==='guide' &&
    window.performance?.getEntriesByType?.('navigation')?.[0]?.type!=='reload';
  if(!canConfirmFollow)delete wallet.followStep;
  const arrow=byId('followArrow'),guidePanel=byId('followGuide');
  async function locateMenu(){
    let buttons={};
    try{
      const info=await window.xhs?.miniTool?.getWindowInfo?.();
      buttons=info?.menuButtons||{};
    }catch{}
    if(guidePanel.hidden||giftModal.hidden)return;
    const visible=r=>r?.width>0&&r.height>0;
    const capsule=visible(buttons.capsule)||!visible(buttons.me);
    const rect=capsule?buttons.capsule:buttons.me;
    const x=visible(rect)?rect.left+rect.width*(capsule ? .25 : .5):innerWidth-76;
    arrow.style.left=Math.max(8,Math.min(innerWidth-188,x-90))+'px';
    arrow.style.top=visible(rect)?((rect.bottom||rect.top+rect.height)+30)+'px':'calc(env(safe-area-inset-top, 0px) + 84px)';
    arrow.querySelector('b').style.left=(x-parseFloat(arrow.style.left))+'px';
    arrow.querySelector('span').textContent=capsule?'点这里「···」':'点这里的头像';
    byId('guideTarget').textContent=capsule?'① 点右上角「···」，找到作者头像':'① 点右上角的作者头像';
  }
  function beginFollow(){
    wallet.followStep='guide';saveWallet();
    byId('packs').hidden=true;
    byId('packTitle').textContent='领取珍品礼包';
    guidePanel.hidden=arrow.hidden=false;
    locateMenu();
  }
  window.addEventListener('resize',()=>{if(!arrow.hidden)locateMenu();});
  const gift=byId('gift'),giftModal=byId('followModal');
  function giftState(){
    gift.hidden=!!(wallet.vip&&wallet.social);
    gift.classList.toggle('giftDot',!wallet.giftTapped);
  }
  function openFollowModal(){
    wallet.prompted=true;saveWallet();giftState();
    guidePanel.hidden=arrow.hidden=true;
    byId('packs').hidden=false;
    byId('packTitle').textContent='我的礼包';
    giftModal.hidden=false;
    const packs=byId('packs');
    packs.replaceChildren();
    for(const key of ['vip','social']){
      const vip=key==='vip',done=wallet[key];
      const card=node(packs,'article','','pack-'+key);
      node(card,'b',vip?'关注礼包 · 珍品货架＋夜市':'互动礼包 · 梦幻糖衣＋补给');
      const row=node(card,'div','','samples');
      const pool=E.gifts.filter(f=>f.pack===key);
      for(const i of [0,3,6,9,11])skinIcon(row,pool[i]);
      if(vip){
        node(card,'small','12 款糖衣 · 解锁下排 3 颗珍品');
        const night=node(card,'div','','nightPass');
        node(night,'b','极光夜市 · 每天 3 次高价收购');
        node(night,'small','双层脆皮 · 6 款限定彩蛋');
      }else node(card,'small','12 款糖衣　🔦 手电筒 ×5　↻ 免费换一批 5 次');
      const resume=!vip && wallet.comment?.type==='social' && wallet.comment.accepted;
      const confirm=vip?canConfirmFollow:wallet.socialReady;
      if(resume)node(card,'small','已回到小游戏？完成点赞、收藏和评论后请确认。');
      if(!done && (confirm||resume))card.classList.add('claimReady');
      const button=node(card,'button',done?'已领取':vip?(confirm?'我已关注':'去关注'):(confirm?'我已完成三连':resume?'我已完成三连':'点赞，收藏，评论'));
      button.disabled=!!done;
      button.onclick=()=>{
        if(wallet[key]||busyAction)return;
        if(resume){
          delete wallet.comment;
          track('commentReturned');
        }
        if(confirm||resume){
          wallet[key]=true;
          if(vip){
            delete wallet.followStep;
            wallet.newMaps=[...new Set([...(wallet.newMaps||[]),6])];
            mapNotice();
          }else{
            wallet.scans+=5;wallet.tickets=(wallet.tickets||0)+5;
            delete wallet.socialReady;
          }
          saveWallet();giftState();
          for(const {offers} of baskets.values())for(const o of offers)if(vip)o.vipOnly=false;
          byId('itemView').hidden=true;
          if(!byId('shop').hidden)openShop();
          if(!byId('atlas').hidden)byId('chooseMarket').click();
          revealPack(vip,pool);
        }else if(vip){
          beginFollow();
        }else {
          if(!canConfirmFollow)delete wallet.followStep;
          rewardComment('social',Publish.pickComment('social',engine));
        }
      };
    }
  }
  gift.onclick=()=>{wallet.giftTapped=true;openFollowModal();};
  function visitNight(){
    if(!wallet.vip)return;
    wallet.market=6;
    wallet.newMaps=wallet.newMaps.filter(id=>id!==6);
    saveWallet();mapNotice();
    for(const id of ['album','itemView','atlas','followModal'])byId(id).hidden=true;
    if(engine.phase==='revealed'||!byId('shop').hidden)openShop();
    else showToast('下一颗去极光夜市挑选');
  }
  function revealPack(vip,pool){
    const packs=byId('packs');
    packs.replaceChildren();
    giftModal.querySelector('.modal-card').scrollTop=0;
    byId('packTitle').textContent=vip?'珍品货架已解锁':'梦幻糖衣已解锁';
    const card=node(packs,'article','','claimedPack');
    const row=node(card,'div','','prizeGrid');
    pool.forEach((f,i)=>{skinIcon(row,f).style.animationDelay=i*45+'ms';});
    if(vip){
      const view=node(card,'canvas','','prizeMap');
      view.width=540;view.height=146;
      paintMarket(view,markets[6]);
    }
    node(card,'b',vip?'✦ 极光夜市已点亮':'🔦 手电筒 +5　↻ 免费换一批 5 次','prizeGlow');
    node(card,'small',vip?'下排 3 个货位已开放 · 新增 12 款糖衣':'12 款新糖衣已加入货架');
    Sound.playSquishPop(1.3);
    node(card,'button',vip?'去极光夜市':'去挑榴莲').onclick=()=>{
      giftModal.hidden=byId('album').hidden=byId('atlas').hidden=true;
      if(vip)visitNight();
      else if(engine.phase==='revealed'||!byId('shop').hidden)openShop();
      else showToast('开完这颗就能挑选新糖衣');
    };
  }
  function closeGift(){
    if(!guidePanel.hidden){
      delete wallet.followStep;saveWallet();openFollowModal();return;
    }
    giftModal.hidden=true;
  }
  byId('btnFollowClose').onclick=closeGift;
  giftModal.onclick=e=>{if(e.target===giftModal)closeGift();};

  function claimBerry() {
    if(!wallet.berry)rewardComment('berry',Publish.pickComment('berry',engine));
  }

  const feelButtons=Array.from(byId('feel').children);
  function showFeel(){
    feelButtons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(!!wallet.peel===!!i)));
  }
  showFeel();
  feelButtons.forEach((btn,i)=>btn.onclick=()=>{
    wallet.peel=!!i;
    showFeel();
    saveWallet();
    showToast(i?'滑动剥脆皮，果身保持饱满':'长按压出坑，双指往里捏');
  });

  function startFruit(offer) {
    closeMiniStage();
    discardMovie();
    stopPreview();
    delete wallet.filmPending;
    delete wallet.comment;
    const rk = DurianEngine.rank(found.length);
    const payload = offer ? Object.assign({}, offer, { albumMult: rk.mult }) : { cost: 0, quality: 0, albumMult: rk.mult };
    baskets.clear();lens.hidden=true;
    payload.rounds = wallet.rounds;
    payload.state=prizeState();
    payload.peel=!!wallet.peel;
    if(payload.presetOutcome?.market===6){
      payload.bonus=nightLeft()?1.6:1;
      if(payload.bonus>1)wallet.nightUsed++;
    }
    wallet.pending = payload;
    wallet.coins -= payload.cost || 0;
    cancelAnimationFrame(balanceFrame);
    showBalance(wallet.coins);
    saveWallet();
    byId('shop').hidden = true;
    Publish.clearSnapshot();
    release();
    engine.reset(payload);
    track('started');
    Sound.playSquishPop(1.2);
  }

  let currentOffers = [];
  let scannedCurrent = false;

  const shelf=byId('shelf'),lens=byId('lens');
  let lensTimer,drag;
  function magnify(e){
    const tiles=Array.from(shelf.querySelectorAll('canvas'));
    const index=tiles.findIndex(tile=>{
      const box=tile.getBoundingClientRect();
      return e.clientX>=box.left-3 && e.clientX<=box.right+3 && e.clientY>=box.top-4 && e.clientY<=box.bottom+23;
    });
    if(index<0)return;
    const tile=tiles[index],box=tile.getBoundingClientRect();
    const x=Math.max(32,Math.min(128,(e.clientX-box.left)*160/box.width));
    const y=Math.max(52,Math.min(148,(e.clientY-box.top)*174/box.height));
    DurianEngine.flashlight(lens,tile,currentOffers[index],x,y);
    lens.style.left=Math.max(5,Math.min(innerWidth-117,e.clientX-56))+'px';
    lens.style.top=Math.max(4,e.clientY-162)+'px';
    lens.hidden=false;
    drag.index=index;
  }
  shelf.onpointerdown=e=>{
    if(!scannedCurrent)return;
    clearTimeout(lensTimer);
    drag={id:e.pointerId};
    shelf.setPointerCapture(e.pointerId);
    magnify(e);
  };
  shelf.onpointermove=e=>{if(drag?.id===e.pointerId)magnify(e);};
  shelf.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const button=shelf.children[drag.index];
    drag=null;
    lensTimer=setTimeout(()=>{lens.hidden=true;},750);
    if(button)button.click();
  };
  shelf.onpointercancel=()=>{drag=null;lens.hidden=true;};

  function renderShelfItems() {
    lens.hidden=true;
    shelf.textContent = '';
    for (const offer of currentOffers) {
      const item = document.createElement('button');
      const tile = document.createElement('canvas');
      tile.width = 160;
      tile.height = 174;
      DurianEngine.displayOffer(tile, offer);
      item.appendChild(tile);
      item.appendChild(document.createTextNode(offer.flavor.name));

      shelf.appendChild(item);
      item.onclick = e => {
        if(scannedCurrent && e.detail)return;

        for (const other of shelf.children) other.classList.remove('selected');
        item.className = 'selected';
        const echo = offer.hollow;
        Sound.playSquishPop(echo ? 0.76 : 1.35);
        byId('clue').textContent = offer.flavor.name + (echo ? ' · 咚咚空响' : ' · 笃笃实响');
        if(offer.vipOnly){
          const buy=byId('buy');
          buy.disabled=false;
          buy.textContent='关注解锁这颗榴莲';
          buy.onclick=openFollowModal;
          return;
        }
        byId('buy').disabled = wallet.coins < offer.cost + 100;
        byId('buy').textContent = byId('buy').disabled ? '需留 100 币周转' : '花 ' + offer.cost + ' 币开捏';
        byId('buy').onclick = () => startFruit(offer);
      };
    }
  }

  function refreshScanButton() {
    byId('btnScan').textContent = scannedCurrent ? '已开启 · 滑动照果' : wallet.scans > 0
      ? ('🔦 鉴宝手电筒（余 ' + wallet.scans + ' 次）')
      : '🔦 去原笔记评论，领 3 次手电筒';
  }

  byId('btnScan').onclick = () => {
    if (scannedCurrent) {
      showToast('白普通 · 绿稀有 · 蓝史诗 · 金传说 · 彩色隐藏');
      return;
    }
    if (wallet.scans > 0) {
      wallet.scans--;
      saveWallet();
      scannedCurrent = true;
      baskets.get(wallet.market).scanned=true;
      refreshScanButton();
      byId('buy').disabled=true;
      renderShelfItems();
      Sound.playGoldClink();
      byId('clue').textContent = '按住滑动，看上方放大镜';
      return;
    }
    if (busyAction) return;
    rewardComment('scan',Publish.pickComment('scan',engine));
  };

  const {markets,level} = DurianEngine;
  const baskets = new Map();
  function unlocked(m) {
    return m.exclusive ? wallet.vip : wallet.peak>=m.unlock;
  }
  function paintMarket(canvas,m) {
    const photo=DurianEngine.art.markets, ctx=canvas.getContext('2d');
    const w=photo.width/2,h=photo.height/3;
    const id=m.exclusive ? 0 : m.id;
    const crop=Math.min(h-6,(w-6)*canvas.height/canvas.width);
    ctx.drawImage(photo,(id%2)*w+3,Math.floor(id/2)*h+(h-crop)*.5,w-6,crop,0,0,canvas.width,canvas.height);
    if(m.exclusive){
      const sky=ctx.createLinearGradient(0,0,canvas.width,canvas.height);
      sky.addColorStop(0,'#13105bd9');sky.addColorStop(.55,'#007f99a1');sky.addColorStop(1,'#49298acc');
      ctx.fillStyle=sky;ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='white';
      for(let i=0;i<39;i++)ctx.fillRect(i*139%canvas.width,i*37%canvas.height,1+i%4,1+i%4);
    }
  }
  function mapNotice(){
    byId('chooseMarket').classList.toggle('unseenMap',!!wallet.newMaps?.length);
  }
  wallet.newMaps=wallet.newMaps||(wallet.newPlace?[wallet.newPlace]:[]);
  delete wallet.newPlace;
  mapNotice();
  function nightLeft(){
    const day=new Date().toDateString();
    if(wallet.nightDay!==day){wallet.nightDay=day;wallet.nightUsed=0;saveWallet();}
    return Math.max(0,3-wallet.nightUsed);
  }
  const priceOf=m=>m.exclusive?markets[level(wallet.peak)].price:m.price;
  function announceUnlock(before) {
    if(level(before)===level(wallet.peak))return;
    const m=markets[level(wallet.peak)];
    for(let i=level(before)+1;i<=m.id;i++)wallet.newMaps.push(i);
    mapNotice();
    showToast('解锁「'+m.name+'」· 下一颗可换地图');
    Sound.playGoldClink();
  }
  // 本轮新地图合并展示，卡片提示与逐张清红点独立。夜市由礼包页单独介绍。
  const marketIntro=byId('marketIntro'),marketTicket=byId('marketTicket'),marketButton=byId('chooseMarket');
  function introduceMarket(){
    if(!marketIntro.hidden || !giftModal.hidden || !byId('atlas').hidden)return;
    const fresh=wallet.newMaps.filter(id=>id>(wallet.mapGuideLevel||0) && !markets[id].exclusive);
    if(!fresh.length)return;
    const m=markets[Math.max(...fresh)];
    wallet.mapGuideLevel=m.id;
    saveWallet();
    paintMarket(byId('marketPhoto'),m);
    byId('marketBadge').textContent=fresh.length>1?'新解锁 '+fresh.length+' 张地图':'新地图解锁';
    byId('marketIntroName').textContent=m.name;
    byId('marketIntroPrice').textContent=m.variety+'榴莲　'+priceOf(m).toLocaleString()+' 币 / 颗';
    byId('shop').querySelector('.modal-card').scrollTop=0;
    marketIntro.hidden=false;
    Sound.playGoldClink();
  }
  async function foldMarket(visit){
    if(marketIntro.classList.contains('folding'))return;
    marketIntro.classList.add('folding');
    const motion=marketTicket.animate && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if(motion){
      const a=marketTicket.getBoundingClientRect(),b=marketButton.getBoundingClientRect();
      const x=b.left+b.width/2-a.left-a.width/2,y=b.top+b.height/2-a.top-a.height/2;
      const flight=marketTicket.animate([
        {transform:'none'},
        {transform:'translate('+x*.28+'px,'+y*.55+'px) scale(.75) rotate(-6deg)',offset:.48},
        {transform:'translate('+x+'px,'+y+'px) scale(.09)',opacity:.45}
      ],{duration:510,easing:'cubic-bezier(.45,0,.32,1)',fill:'forwards'});
      await flight.finished.catch(()=>{});
      flight.cancel();
    }
    marketIntro.hidden=true;
    marketIntro.classList.remove('folding');
    if(motion){
      const pulse=marketButton.animate([
        {transform:'scale(1)'},{transform:'scale(1.16)',background:'#ffe16b',boxShadow:'0 0 15px 4px #ffbf38'},
        {transform:'scale(1)'}
      ],{duration:440});
      if(visit)await pulse.finished.catch(()=>{});
    }
    if(visit && !byId('shop').hidden && byId('atlas').hidden)marketButton.click();
  }
  byId('marketVisit').onclick=()=>foldMarket(true);
  byId('marketLater').onclick=()=>foldMarket(false);
  marketIntro.onclick=e=>{if(e.target===marketIntro)foldMarket(false);};
  marketButton.onclick=()=>{
    byId('atlas').hidden=false;
    const list=byId('places');
    list.replaceChildren();
    byId('journey').textContent='资产峰值 '+wallet.peak.toLocaleString()+' 币 · 已开通 '+markets.filter(unlocked).length+' / '+markets.length;
    for (const m of markets) {
      const card=document.createElement('button');
      const cover=document.createElement('canvas');
      cover.width=320;cover.height=m.exclusive?108:216;
      paintMarket(cover,m);
      const name=document.createElement('strong'),hint=document.createElement('small');
      const current=wallet.market===m.id;
      card.disabled=!unlocked(m) && !m.exclusive;
      if(current)card.className='active';
      if(wallet.newMaps.includes(m.id))node(card,'span','','mapDot').setAttribute('aria-label','新解锁');
      name.textContent=(current?'✓ ':'')+m.name;
      hint.textContent=m.exclusive?(wallet.vip?'高价收购剩 '+nightLeft()+' 次 · 双层脆皮 · 6 款彩蛋':'关注解锁 · 每天 3 次高价收购 · 6 款限定彩蛋'):unlocked(m)?m.variety+' '+priceOf(m).toLocaleString()+' 币'+(current?' · 当前':''):
        '峰值 '+m.unlock.toLocaleString()+' 币解锁';
      card.append(cover,name,hint);
      list.appendChild(card);
      card.onclick=()=>{
        if(!unlocked(m)){openFollowModal();return;}
        wallet.market=m.id;
        wallet.newMaps=wallet.newMaps.filter(id=>id!==m.id);mapNotice();
        saveWallet();
        byId('atlas').hidden=true;
        openShop();
      };
    }

    byId('chooseMarket').textContent='换地图 ›';
  };
  byId('closeAtlas').onclick=()=>{byId('atlas').hidden=true;};

  function openShop() {
    stopPreview();
    const m=markets[wallet.market] || markets[0];
    const shop=byId('shop');
    shop.style.setProperty('--ink',m.ink);
    shop.style.setProperty('--tint',m.tint);
    paintMarket(byId('panorama'),m);
    const balance=byId('coins');
    balance.textContent=coins(wallet.coins);
    balance.setAttribute('aria-label',wallet.coins.toLocaleString()+' 金币');
    byId('marketName').textContent=m.name+' · '+m.variety+' '+priceOf(m).toLocaleString()+' 币/颗';
    mapNotice();
    const next=markets[level(wallet.peak)+1];
    byId('record').textContent=m.exclusive ? (nightLeft()?'高价收购剩 '+nightLeft()+' 次 · 果肉 ×1.6':'今日加成已用完 · 常规售价') :
      wallet.newMaps.length ? '新解锁 · '+markets[wallet.newMaps[0]].name :
      next && !next.exclusive ? '再赚 '+(next.unlock-wallet.coins).toLocaleString()+' 币解锁'+next.name :
      DurianEngine.rank(found.length).title+' · 采购之旅已通关';
    byId('miniOpen').hidden=!wallet.miniReady;
    byId('free').hidden = wallet.coins >= 200;
    byId('closeShop').hidden=engine.phase!=='revealed';
    shop.hidden=false;
    byId('buy').disabled=true;
    byId('buy').textContent='点榴莲挑选下一颗';
    const fee=Math.max(5,Math.round(priceOf(m)*.05));
    const reroll=byId('reroll');
    reroll.textContent='↻ 换一批 · '+(!wallet.rolled?'免费':wallet.tickets?'免费 '+wallet.tickets+' 次':'🪙 '+coins(fee));
    reroll.onclick=()=>{
      if(!wallet.rolled)wallet.rolled=true;
      else if(wallet.tickets)wallet.tickets--;
      else if(wallet.coins>=fee+priceOf(m)+100){
        wallet.coins-=fee;cancelAnimationFrame(balanceFrame);showBalance(wallet.coins);
      }else {showToast('留点金币买果，换个摊位试试');return;}
      saveWallet();baskets.delete(m.id);openShop();
    };
    if(m.exclusive && baskets.get(m.id)?.offers[0].cost!==priceOf(m))baskets.delete(m.id);
    if(!baskets.has(m.id)){
      const offers=DurianEngine.offers(!!wallet.vip,m.id,wallet.rounds,wallet.social,level(wallet.peak),nightLeft()>0,prizeState());
      if(wallet.berry && !m.exclusive && Math.random()<.4)offers[Math.floor(Math.random()*3)].flavor=DurianEngine.berry;
      if(wallet.honey && !m.exclusive && Math.random()<.4)offers[Math.floor(Math.random()*3)].flavor=DurianEngine.honey;
      if(charmComplete()&&!m.exclusive){
        const slot=offers.slice(0,3).find(o=>o.flavor!==E.berry&&o.flavor!==E.honey);
        slot.flavor=E.galaxy;
      }
      baskets.set(m.id,{offers,scanned:false});
    }
    const basket=baskets.get(m.id);
    currentOffers=basket.offers;
    scannedCurrent=basket.scanned;
    byId('clue').textContent=scannedCurrent?'按住滑动，看上方放大镜':'轻敲听声 · 用手电筒照一照';
    refreshScanButton();
    renderShelfItems();
    introduceMarket();
  }
  function backToFruit(){
    if(engine.phase!=='revealed')return;
    byId('shop').hidden=lens.hidden=true;
    drag=null;
    previewResult();
  }
  byId('closeShop').onclick=backToFruit;
  byId('shop').onclick=e=>{if(e.target===byId('shop'))backToFruit();};
  byId('free').onclick = () => startFruit(wallet.berry ? { cost:0, quality:0, flavor:DurianEngine.berry } : null);
  btnAgain.onclick = () => { if (!busyAction) openShop(); };

  var WISH_TAGS = ['想加更多脑洞彩蛋（比如烤地瓜/小狗）', '想要一颗星空脆皮榴莲', '想加自己藏一句祝福给朋友捏', '想要更夸张的流心爆浆效果'];
  var FEEDBACK_TAGS = ['脆壳碎得太快了想多捏几下', '脆皮的声音可以更清脆一点', '希望挤爆的时候震感更强', '还想捏更多种糖衣'];

  function openFeedbackModal(mode) {
    modalMode = mode;
    modalTitle.textContent = mode === 'wish' ? '我要许愿' : '我要吐槽';
    modalInput.value = '';
    modalTags.innerHTML = '';
    var list = mode === 'wish' ? WISH_TAGS : FEEDBACK_TAGS;
    for (var t = 0; t < list.length; t++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'modal-tag';
      btn.textContent = list[t];
      btn.addEventListener('click', function () {
        var all = modalTags.querySelectorAll('.modal-tag');
        for (var j = 0; j < all.length; j++) all[j].classList.remove('is-picked');
        this.classList.add('is-picked');
        modalInput.value = this.textContent;
      });
      modalTags.appendChild(btn);
    }
    feedbackModal.hidden = false;
  }

  btnWish.addEventListener('click', function () { openFeedbackModal('wish'); });
  btnFeedback.addEventListener('click', function () { openFeedbackModal('feedback'); });
  btnModalClose.addEventListener('click', function () { feedbackModal.hidden = true; });
  feedbackModal.addEventListener('click', function (e) {
    if (e.target === feedbackModal) feedbackModal.hidden = true;
  });

  btnModalSend.addEventListener('click', function () {
    var txt = (modalInput.value || '').trim();
    if (!txt) {
      showToast('先选一项或写一句想法吧');
      return;
    }
    feedbackModal.hidden = true;
    var prefix = modalMode === 'wish' ? '【脆皮榴莲许愿】' : '【脆皮榴莲建议】';
    Publish.postComment(engine, prefix + txt, false, showToast);
  });

  // 玩家在结算页主动点击许愿时展示。
  const POLL_WORDS = [
    { label: '发财', lines: ['2027 愿望很实在，只想顺顺利利发财，顺便沾点报恩榴莲的喜气', '新的一年先接个发财，2027 钱包鼓鼓、事事顺心'] },
    { label: '平安健康', lines: ['2027 最希望家人和自己都平安健康，顺遂无忧就很好了', '新年不求别的，2027 平平安安、健健康康最重要'] },
    { label: '幸福开心', lines: ['希望 2027 每天都能幸福开心，烦恼少一点，快乐多一点', '2027 想多攒点开心和好心情，天天像开出五房榴莲一样爽'] },
    { label: '睡个好觉', lines: ['2027 最大的愿望就是每天能沾枕头就睡，踏踏实实睡个好觉', '新的一年不熬夜不内耗，2027 祝我每天都能睡个安稳好觉'] }
  ];
  const ALL_WISH_TEMPLATES = [
    (a, b, c, d) => '新的一年，' + a + '、' + b + '、' + c + '、' + d + '，我全都要',
    (a, b, c, d) => '2027 不做选择了，' + a + '、' + b + '、' + c + '、' + d + ' 全都要',
    (a, b, c, d) => '小孩子才做选择，2027 我要' + a + '、' + b + '，也要' + c + '和' + d,
    (a, b, c, d) => '2027 想要的都安排上：' + a + '、' + b + '、' + c + '、' + d + ' 一个都不能少',
    (a, b, c, d) => '希望 2027 能' + a + '、' + b + '，顺便把' + c + '和' + d + '也一起实现',
    (a, b, c, d) => '今年愿望不多，' + a + '、' + b + '、' + c + '、' + d + ' 全给我安排上'
  ];
  let pollCloseTimer = 0;
  function markPollDone() {
    window.clearTimeout(pollCloseTimer);
    byId('pollModal').hidden = true;
    try { localStorage.setItem(pollKey, '1'); } catch (e) {}
  }
  function maybeShowPoll() {
    try { if (localStorage.getItem(pollKey)) return; } catch (e) {}
    const grid = byId('pollGrid');
    grid.textContent = '';
    for (const opt of POLL_WORDS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'poll-opt';
      b.textContent = opt.label;
      b.onclick = () => {
        markPollDone();
        const text = opt.lines[Math.floor(Math.random() * opt.lines.length)];
        Publish.postComment(engine, text, false, showToast);
      };
      grid.appendChild(b);
    }
    byId('btnPollSkip').hidden = true;
    byId('pollModal').hidden = false;
    window.clearTimeout(pollCloseTimer);
    pollCloseTimer = window.setTimeout(() => { byId('btnPollSkip').hidden = false; }, 3200);
    return true;
  }
  byId('btnPollSkip').onclick = markPollDone;
  byId('pollModal').onclick = e => { if (e.target === byId('pollModal')) markPollDone(); };
  byId('btnPollAll').onclick = () => {
    const words = POLL_WORDS.map(w => w.label);
    for (let i = words.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = words[i]; words[i] = words[j]; words[j] = tmp;
    }
    const tpl = ALL_WISH_TEMPLATES[Math.floor(Math.random() * ALL_WISH_TEMPLATES.length)];
    markPollDone();
    Publish.postComment(engine, tpl(words[0], words[1], words[2], words[3]), false, showToast);
  };
  byId('btnPollSend').onclick = () => {
    const val = (byId('pollInput').value || '').trim();
    if (!val) { showToast('先写一句或直接点上方选项吧'); return; }
    markPollDone();
    Publish.postComment(engine, '2027 我最希望：' + val, false, showToast);
  };

  let bootStage='素材';
  DurianEngine.loadArt().then(() => {
    bootStage='果身';
    engine = new DurianEngine.Engine(canvas, updateUI, null, {peel:wallet.peel});
    bootStage='图鉴';
    refreshAlbumUI();
    byId('book').hidden = byId('awards').hidden = false;
    bootStage='启动';
    engine.start();
    if(window.requestIdleCallback) window.requestIdleCallback(DurianVideo.preload,{timeout:2400});
    else setTimeout(DurianVideo.preload,1100);
    window.addEventListener('resize', () => engine.resize());
    bootFallback.hidden = true;
    Publish.loadSnapshot().then(saved => {
      if (wallet.pending) engine.reset(wallet.pending);
      else if (!wallet.sold || saved && saved.outcome && saved.outcome.serial === wallet.sold) engine.restoreResult(saved);
      if (wallet.rounds && !wallet.pending && engine.phase !== 'revealed') openShop();
      // 评论区可能直接销毁页面，新的文档启动即是一次返回。
      if(wallet.comment?.type==='social' && window.performance?.getEntriesByType?.('navigation')?.[0]?.type!=='reload')wallet.comment.left=true;
      if(wallet.comment && !wallet.comment.left){delete wallet.comment;saveWallet();}
      snapshotReady=true;
      if(wallet.filmPending)resumeFilm();
      if(!wallet.rounds && !wallet.events?.started)track('started');
      settleComment();
      giftState();
      const pollShown = !wallet.rounds && !wallet.filmPending && !wallet.pending && engine.phase !== 'revealed' ? maybeShowPoll() : false;
      if(!pollShown && !wallet.filmPending && !wallet.pending && (canConfirmFollow || wallet.socialReady) && !gift.hidden)openFollowModal();
    });
  }).catch(err => {
    console.error('榴莲加载失败',bootStage,err);
    const detail=bootStage==='素材'?err.message:bootStage;
    bootFallback.textContent = '加载失败（'+detail+'），点这里重试';
    bootFallback.addEventListener('click', () => window.location.reload());
  });
})();
