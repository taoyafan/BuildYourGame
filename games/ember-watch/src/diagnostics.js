import {devSaveKey} from './dev-save-case.js';
// Explicitly allowlisted diagnostics only. Never accept a raw stack, message, identity, or payload.
const KEY = devSaveKey('ember_watch_diagnostics_enabled_v1');
const BOOT_KEY=devSaveKey('ember_watch_diagnostics_boot_v1');
const keepBoot=8, isTap=globalThis.__EMBER_TAPTAP__===true;
const states=new Set(['已读到存档','已读到原生备份','启动读档未确认','未找到存档','本地读取失败','本地数据无效','备用读取失败']);
const errorCode='(?:-?\\d{1,9}|ENOENT|EACCES|EPERM|EIO|timeout|no-code|listed)';
const field='(?:errMsg|errCode|code|errno|errNo)';
const bits='\\[(?:none|'+field+'(?:\\+'+field+'){0,4}),(?:not-found|permission|timeout|generic|unclassified|none)\\]';
const failure=errorCode+bits;
const slot='(?:found|missing|error|corrupt)(?::'+errorCode+'(?:'+bits+')?)?';
const details=new RegExp('^attempt [1-4] · web (valid|missing|read-error|invalid) · native (unsupported|open:'+errorCode+'(?:'+bits+')?|'+slot+'/'+slot+'(?: · list (?:not-needed|unsupported|invalid|ok|error:'+failure+'))?) · known [01]$');
const singleMainDetail=/^attempt [1-4] · web (?:valid|missing|read-error|invalid)(?: · history (?:none|marker|achievements|checkpoint|unreadable))?$/;
const safeDetail=value=>typeof value==='string'&&(details.test(value)||singleMainDetail.test(value))?value:'';
let enabled=isTap, boot=[];
try {
  const setting=localStorage.getItem(KEY);
  if(setting!==null) enabled=setting==='1';
} catch {}
try {
  if(enabled&&isTap) {
    const parsed=JSON.parse(localStorage.getItem(BOOT_KEY));
    if(Array.isArray(parsed)) boot=parsed.slice(-keepBoot).filter(row=>row &&
      states.has(row.state) && Number.isSafeInteger(row.at) && row.at>0 && row.at<=8640000000000000 &&
      Number.isSafeInteger(row.ms) && row.ms>=0 && row.ms<=120000).map(row=>({at:row.at,state:row.state,ms:row.ms,detail:safeDetail(row.detail)}));
  }
} catch {}
export function noteBootSave(state,ms,detail){
  if (!enabled || !isTap || !states.has(state) || !Number.isFinite(ms)) return;
  boot.push({at:Date.now(),state,detail:safeDetail(detail),ms:Math.min(120000,Math.max(0,Math.round(ms)))});
  boot=boot.slice(-keepBoot);
  try {localStorage.setItem(BOOT_KEY,JSON.stringify(boot));} catch {}
}
const entries=[];
const limit=24;
const safeText={
  '排行榜': /^(无回调|调用异常|缺少读取接口|回包榜单不符|反复换期 500000|(接口拒绝|上报失败|分页失败|个人排名失败) (无错误码|-?\d{1,9})|回包不符（(文本|数组|空值|数据在 data|数据在 result|对象无列表)）)$/,
  '平台成就': /^(同步失败|初始化失败) (无错误码|-?\d{1,9})$/,
  '分享': /^(打开面板失败|分享结果未确认) (无错误码|-?\d{1,9})$|^分享结果超时$/,
  '设置': /^(读取失败|保存失败)$/,
  '页面': /^(网页切到后台|网页回到前台|TapTap 报告回到前台)$/,
  '运行': /^(脚本|异步操作|画面帧|恢复画面|图形上下文丢失)$/,
  '存档': new RegExp('^(当前进度未能保存 · (?:主档未确认|发现已有进度，未覆盖|主档已变动，未覆盖|写入后读回不一致|本地写入或确认失败)|读取局外存档失败|写入局外存档失败|读取本局断点失败|写入本局断点失败|清除本局断点失败|读取成就档失败|写入成就档失败|备用写入已暂停|备用可写性未确认|备用比待写档更新，已跳过|备用回读校验不符|另有进度，已保留备份|备用未确认，继续使用主档|备用 (?:writeFile|verifyRead|open) '+failure+')$'),
};
export function diagnosticErrorCode(error){
  const value=error?.errno ?? error?.errCode ?? error?.errNo ?? error?.code ?? error;
  const code=typeof value==='number'||typeof value==='string' ? String(value) : '';
  return /^-?\d{1,9}$/.test(code) ? code : '无错误码';
}
export function diagnosticsEnabled(){ return enabled; }
export function setDiagnosticsEnabled(value){
  enabled=Boolean(value);
  if (!enabled) {
    entries.length=0;
    boot=[];
    try { localStorage.removeItem(BOOT_KEY); } catch {}
  }
  try { localStorage.setItem(KEY,enabled?'1':'0'); } catch {}
}
export function noteDiagnostic(kind,detail) {
  if (!enabled || !safeText[kind]?.test(detail)) return;
  const now=Date.now(), prev=entries[entries.length-1];
  if (prev?.kind===kind && prev.detail===detail && now-prev.at<1000) return;
  entries.push({at:now,kind,detail});
  if (entries.length>limit) entries.shift();
}
export function readDiagnostics() {
  const startup=boot.map((r,i)=>{
    const previous=boot[i-1];
    const recovered=['已读到存档','已读到原生备份'].includes(r.state) && previous && !['已读到存档','已读到原生备份'].includes(previous.state);
    return {at:r.at,kind:'启动读档',detail:r.state+' · 页面启动至读档 '+r.ms+' 毫秒'+(r.detail?' · '+r.detail:'')+(recovered?' · 上次未成功':'')};
  });
  return [...entries,...startup].sort((a,b)=>b.at-a.at).map(({at,kind,detail})=>{
    const time=new Date(at);
    const two=n=>String(n).padStart(2,'0');
    return two(time.getMonth()+1)+'-'+two(time.getDate())+' '+two(time.getHours())+':'+two(time.getMinutes())+':'+two(time.getSeconds())+'  '+kind+'：'+detail;
  });
}
