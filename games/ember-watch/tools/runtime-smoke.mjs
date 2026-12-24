// Opt-in end-to-end smoke for a real Dev H5 package. No game hooks, test dependencies
// or fixtures in shipping bundles. Requires Node 22+ and a local Chromium binary.
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
import {once} from 'node:events';

const root=resolve(process.env.EMBER_SMOKE_PACKAGE||'dist/taptap/pkg');
const chrome=process.env.CHROMIUM||'chromium';
const timeout=Number(process.env.EMBER_SMOKE_TIMEOUT||25000);
const prove=process.argv.includes('--prove-detector');
const pause=t=>new Promise(r=>setTimeout(r,t));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.json':'application/json'};
const tmp=await mkdtemp(join(tmpdir(),'ember-smoke-'));
let browser,server,ws,browserError='',stage='启动';
const faults=[];
function fail(message){throw Error(stage+': '+message);}
async function until(predicate, description){
  const stop=Date.now()+timeout;
  while(Date.now()<stop){
    if(faults.length) fail(faults[0]);
    if(await predicate())return;
    await pause(110);
  }
  fail('未进入 '+description);
}

try{
 await readFile(join(root,'index.html'));
 server=createServer((req,res)=>{
   const relative=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/+/, '')||'index.html';
   const file=resolve(root,relative);
   if(!file.startsWith(root+sep)){res.writeHead(403).end();return;}
   const stream=createReadStream(file);
   stream.on('error',()=>res.writeHead(404).end());
   stream.on('open',()=>{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});stream.pipe(res);});
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 browser=spawn(chrome,['--headless','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader',
   '--remote-debugging-port=0','--user-data-dir='+tmp,...(process.env.CHROMIUM_NO_SANDBOX==='1'?['--no-sandbox']:[]),'about:blank'],{stdio:['ignore','ignore','pipe']});
 browser.stderr.on('data',b=>{browserError=(browserError+b).slice(-4000);});
 browser.on('error',e=>{faults.push('无法启动 Chromium：'+e.message);});
 let port;
 await until(async()=>{try{port=(await readFile(join(tmp,'DevToolsActivePort'),'utf8')).split('\n')[0];return !!port;}catch{return false;}},'浏览器调试入口');
 const targets=await(await fetch('http://127.0.0.1:'+port+'/json')).json();
 ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await Promise.race([once(ws,'open'),pause(5000).then(()=>{if(ws.readyState!==1)fail('无法连接 Chromium');})]);
 let n=0;const pending=new Map();
 ws.addEventListener('message',event=>{
   const m=JSON.parse(event.data);
   if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);return;}
   if(m.method==='Runtime.exceptionThrown')faults.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
   if(m.method==='Runtime.consoleAPICalled'&&(m.params.type==='error'||m.params.type==='assert'))
     faults.push(m.params.args.map(a=>a.description||a.value||'').join(' '));
   if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'&&m.params.entry.source!=='network')faults.push(m.params.entry.text);
 });
 async function send(method,params={}){
   const id=++n;
   const m=await new Promise((done,bad)=>{
     const alarm=setTimeout(()=>{pending.delete(id);bad(Error('CDP timeout '+method));},12000);
     pending.set(id,m=>{clearTimeout(alarm);done(m);});
     ws.send(JSON.stringify({id,method,params}));
   });
   if(m.error)fail(m.error.message);return m.result;
 }
 async function evaluate(expression){
   const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
   if(r.exceptionDetails)fail(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
   return r.result.value;
 }
 const exists=s=>evaluate('Boolean(document.querySelector('+JSON.stringify(s)+'))');
 const click=s=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)return false;e.click();return true;})()`);
 const wait=s=>until(()=>exists(s),s);
 const quiet=async(ms=700)=>{
   const end=Date.now()+ms;
   do{
     if(faults.length)fail(faults[0]);
     if(await exists('#error-banner')) fail(await evaluate("document.querySelector('#error-banner').textContent"));
     await pause(100);
   }while(Date.now()<end);
   if(faults.length)fail(faults[0]);
 };
 await send('Runtime.enable');await send('Page.enable');await send('Log.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await send('Emulation.setTouchEmulationEnabled',{enabled:true});
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
 await wait('canvas');await wait('#dev-badge');
 // 读档完成前角标不响应
 await until(async()=>{await click('#dev-badge');return exists('#dev-modal input');},'Dev 暗号框');
 await evaluate(`(()=>{document.querySelector('#dev-modal input').value=${JSON.stringify(process.env.EMBER_DEV_CODE||'ew')};document.querySelector('#dev-modal [data-ok]').click();})()`);
 await wait('#dev-modal [data-check]');
 const stored=await evaluate("localStorage.getItem('ember_watch_expedition_1')");
 const phase=()=>evaluate('__emberDev.run.phase');
 const playing=()=>until(async()=>await phase()==='playing','战斗');
 const open=async()=>{if(!await exists('#dev-modal:not(.hidden) [data-check]'))await click('#dev-badge');await wait('#dev-modal:not(.hidden) [data-check]');};
 const press=async selector=>{await open();if(!await click('#dev-modal '+selector))fail('面板上没有 '+selector);await wait('#dev-modal.hidden');};
 const jump=async(post,night)=>{
   await open();
   await evaluate(`(()=>{const p=document.querySelector('[data-post]'),n=document.querySelector('[data-night]');p.value='${post-1}';p.onchange();n.value='${night-1}';})()`);
   await press('[data-jump-main]');await playing();
 };
 const pass=()=>console.log('✓ '+stage);

 // 面板上有什么预设就点什么；两个读档预设会重新载入页面，留给人工检查
 const presets=await evaluate("[...document.querySelectorAll('#dev-modal [data-check]')].map(b=>b.dataset.check).filter(id=>!id.startsWith('save-'))");
 for(const id of presets){
   stage='预设 '+id;await press('[data-check="'+id+'"]');await quiet(650);
   if(id==='fresh'&&await evaluate("localStorage.getItem('ember_watch_expedition_1')")!==stored)fail('白板试用写入了真实进度');
   pass();
 }

 stage='火把命中';
 await press('[data-check="max"]');await jump(2,1);
 if(!await evaluate("__emberDev.run.allies.has('torch_thrower')"))fail('首发里没有火把掷手');
 await until(()=>evaluate("(__emberDev.run.damage.torch_thrower||0)>=1&&__emberDev.run.kills>=1"),'火把击杀');
 if(await evaluate('__emberDev.run.spearsThrown'))fail('没有操作却投出了标枪');
 pass();

 stage='扑中后立即扣心';
 // 记下 HUD 每次收到的心数，扣血的那一帧两边必须一致
 await evaluate(`(()=>{const d=window.__emberDev,show=d.panels.updateHud;d.restore=()=>{d.panels.updateHud=show;};
   d.panels.updateHud=function(hud){d.shown=hud.hp;return show.call(this,hud);};})()`);
 await press('[data-check="finish-face"]');await playing();
 await evaluate(`(()=>{const d=window.__emberDev;d.hearts=d.run.fenceHp;d.seen=null;const look=()=>{
   if(d.run.fenceHp<d.hearts)d.seen=[d.run.fenceHp,d.shown];else requestAnimationFrame(look);};requestAnimationFrame(look);})()`);
 await until(()=>evaluate('Boolean(__emberDev.seen)'),'狼扑中');
 const [real,shown]=await evaluate('__emberDev.seen');
 if(real!==shown)fail('实际 '+real+' 颗心，HUD 仍显示 '+shown);
 await evaluate('__emberDev.restore()');
 await quiet(300);pass();

 stage='竖屏末击特写';
 await press('[data-check="finish-final"]');await playing();
 // 每帧量一次狼身投影占画面的比例，只取镜头完全推近的一段
 await evaluate(`(()=>{const d=window.__emberDev;d.frames=[];const look=()=>{
   const {lens,slowMotion}=d.view;
   if(lens&&slowMotion>0){const t=1-slowMotion/lens.duration;
     if(t>.2&&t<.7){let x0=9,x1=-9,y0=9,y1=-9;for(const p of lens.cached){const q=p.clone().project(d.camera);x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);}
       d.frames.push({size:Math.max(x1-x0,y1-y0)/2,edge:Math.max(-x0,x1,-y0,y1),aspect:d.camera.aspect});}}
   if(d.frames)requestAnimationFrame(look);};requestAnimationFrame(look);})()`);
 await wait('#dev-finish-shot');await click('#dev-finish-shot');
 await until(async()=>await phase()==='victory'||await evaluate('__emberDev.view.slowMotion===0&&__emberDev.frames.length>0'),'慢动作结束');
 const frames=await evaluate('(()=>{const f=__emberDev.frames;__emberDev.frames=null;return f;})()');
 if(frames.length<3)fail('慢动作只采到 '+frames.length+' 帧');
 const sizes=frames.map(f=>f.size),edge=Math.max(...frames.map(f=>f.edge));
 console.log('主体占比 '+Math.min(...sizes).toFixed(2)+'～'+Math.max(...sizes).toFixed(2)+'，最靠边 '+edge.toFixed(2)+'，'+frames.length+' 帧');
 if(Math.min(...sizes)<.55||Math.max(...sizes)>.75||edge>.8||frames[0].aspect>=1)fail('末击主体比例或越界不合格');
 pass();

 stage='跳夜收回快过期的晶石并进入营地';
 await jump(6,1);
 await evaluate('(()=>{const d=window.__emberDev;d.loot.clear();d.picked=d.run.nightPickedCrystals;d.loot.spawnCrystal(0,-6,7,{life:.2});})()');
 await press('[data-act="clear"]');
 await until(async()=>await phase()==='shop','营地');
 if(await evaluate('__emberDev.run.nightPickedCrystals-__emberDev.picked')!==7)fail('快过期的晶石没有收回');
 await quiet(500);pass();

 stage='投矛与特殊狼同场';
 await jump(6,1);
 for(const wolf of ['armor','howler','breaker','boss'])await press('[data-spawn="'+wolf+'"]');
 await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:181,y:428});
 await pause(920);
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:181,y:428});
 await until(()=>evaluate('__emberDev.run.spearsThrown>0'),'标枪出手');
 await quiet(3300);pass();
 if(prove){
   stage='异常检测负对照';
   await evaluate("setTimeout(()=>{throw Error('EMBER_SMOKE_NEGATIVE_CONTROL')},10);true");
   try{await quiet(1000);}catch(e){if(String(e).includes('EMBER_SMOKE_NEGATIVE_CONTROL')){console.log('✓ 确认真实页面报错会失败');}else throw e;}
   if(!faults.some(f=>f.includes('EMBER_SMOKE_NEGATIVE_CONTROL')))fail('没有收到注入的异常');
 }
 console.log('TapTap Dev 本地浏览器烟测完成（不覆盖原生 TapTap SDK）。');
}catch(e){
 console.error(e.message);
 if(stage==='启动'&&browserError)console.error(browserError);
 process.exitCode=1;
}finally{
 ws?.close();browser?.kill();server?.close();server?.closeAllConnections?.();
 await pause(150);await rm(tmp,{recursive:true,force:true}).catch(()=>{});
}
