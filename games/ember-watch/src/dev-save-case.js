// Only explicit Dev scenarios use this isolated namespace and a simulated host.
const param='ember-save-case';
const selected=globalThis.__EMBER_DEV__===true&&typeof location!=='undefined'?new URL(location.href).searchParams.get(param):null;
export const devSaveCase=selected==='save-probe'||selected==='save-empty'?selected:null;
export const devSaveKey=key=>devSaveCase?'__ew0867_test_'+devSaveCase+'_'+key:key;
export function devSaveSdk(){
 const fail=o=>o.fail({errMsg:'readFile:fail'});
 return {env:{USER_DATA_PATH:'dev-test-only'},getFileSystemManager:()=>({
    readFile:fail,readdir:o=>o.fail({errMsg:'readdir:fail'}),writeFile:fail
 })};
}
export function startDevSaveCase(kind){
 if(globalThis.__EMBER_DEV__!==true||(kind!=='save-probe'&&kind!=='save-empty'))return;
 const prefix='__ew0867_test_'+kind+'_',key=prefix+'ember_watch_expedition_1';
 for(const k of [key,key+'_known_progress',key+'_backup_paused_v1',prefix+'ember_watch_run_checkpoint_1',prefix+'ember_watch_profile_v1',prefix+'ember_watch_diagnostics_boot_v1'])localStorage.removeItem(k);
 if(kind==='save-empty')localStorage.setItem(key+'_known_progress','1');
 if(kind==='save-probe')localStorage.setItem(key,JSON.stringify({
   cleared:5,gold:123,tickets:12,updated:100,supplyLessonDone:true,guide:'',guideQueue:[]
 }));
 const url=new URL(location.href);url.searchParams.set(param,kind);location.assign(url.href);
}
export function installDevSaveBar(){
 const bar=document.createElement('div');
 bar.id='save-probe-toolbar';
 bar.style.cssText='position:fixed;z-index:995;top:calc(46px + env(safe-area-inset-top));left:6px;right:6px;display:flex;gap:6px;align-items:center;justify-content:center;padding:6px;background:#233e4b;color:#fff;border-radius:8px;font:12px sans-serif';
 const status=document.createElement('span');status.id='save-probe-result';
 status.textContent=devSaveCase==='save-probe'?'测试档 · 初始 123 金币。免费十连后点重开。':'正在检查：读不清时不自动新建。';
 bar.append(status);
 const button=(id,label,fn)=>{const b=document.createElement('button');b.id=id;b.textContent=label;b.onclick=fn;bar.appendChild(b);};
 button('save-probe-reload','重开复验',()=>location.reload());
 button('save-probe-exit','退出模拟',()=>{const url=new URL(location.href);url.searchParams.delete(param);location.assign(url.href);});
 document.body.appendChild(bar);
}

export function showDevSaveResult(value){
 const el=document.getElementById('save-probe-result');
 if(el)el.textContent=value;
}
