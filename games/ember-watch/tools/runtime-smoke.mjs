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
 await click('#dev-badge');await wait('#dev-modal input');
 await evaluate(`(()=>{document.querySelector('#dev-modal input').value=${JSON.stringify(process.env.EMBER_DEV_CODE||'ew')};document.querySelector('#dev-modal [data-ok]').click();})()`);
 await wait('#dev-modal [data-check="tier0"]');await click('#dev-modal [data-check="tier0"]');
 const open=async()=>{if(!await exists('#dev-modal:not(.hidden) [data-ui]'))await click('#dev-badge');await wait('#dev-modal:not(.hidden) [data-ui]');};
 const route=async(kind,settle)=>{
   stage=kind;await open();await click('#dev-modal [data-ui="'+kind+'"]');
   await until(()=>exists('#dev-modal.hidden'),'沙盒浮层收起');
   if(kind==='map'||kind==='pack'||kind==='supply')await wait('body.view-map');
   await quiet(settle);
   console.log('✓ '+kind);
 };
 for(const id of ['tier0','tier1','tier2','tier3','armor','camp','wallet','reward','training','torch']){
   stage='验收存档 '+id;await open();await click('#dev-modal [data-check="'+id+'"]');
   await wait('#dev-modal.hidden');
   if(id.startsWith('tier')||id==='wallet')await wait('body.view-map');
   if(id==='wallet')await wait('.gacha-pull-row');
   await quiet(530);console.log('✓ '+stage);
 }
 await route('map',850);await route('pack',700);await route('supply',700);
 await route('camp',950);
 await route('battle',600);
 stage='战斗连续帧、披甲／嚎叫／狼王';
 await open();
 await click('#dev-modal [data-spawn="armor"]');await open();
 await click('#dev-modal [data-spawn="howler"]');await open();
 await click('#dev-modal [data-spawn="boss"]');
 if(await exists('#dev-modal:not(.hidden) [data-close]'))await click('#dev-modal [data-close]');
 await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:181,y:428});
 await pause(920);
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:181,y:428});
 await quiet(3300);console.log('✓ '+stage);
 await route('reward',1900);await route('choice',1250);await route('map',900);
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
