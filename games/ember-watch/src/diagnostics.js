// Explicitly allowlisted diagnostics only. Never accept a raw stack, message, identity, or payload.
const KEY = 'ember_watch_diagnostics_enabled_v1';
let enabled=false;
try { enabled=localStorage.getItem(KEY)==='1'; } catch {}
const entries=[];
const limit=24;
const safeText={
  '排行榜': /^(无回调|调用异常|缺少读取接口|回包榜单不符|反复换期 500000|(接口拒绝|上报失败|分页失败|个人排名失败) (无错误码|-?\d{1,9})|回包不符（(文本|数组|空值|数据在 data|数据在 result|对象无列表)）)$/,
  '平台成就': /^(同步失败|初始化失败) (无错误码|-?\d{1,9})$/,
  '分享': /^(打开面板失败|分享结果未确认) (无错误码|-?\d{1,9})$|^分享结果超时$/,
  '设置': /^(读取失败|保存失败)$/,
  '运行': /^(脚本|异步操作|画面帧|恢复画面|图形上下文丢失)$/,
  '存档': /^(读取局外存档失败|写入局外存档失败|读取本局断点失败|写入本局断点失败|清除本局断点失败|读取成就档失败|写入成就档失败)$/,
};
export function diagnosticErrorCode(error){
  const value=error?.errno ?? error?.errCode ?? error?.errNo ?? error?.code ?? error;
  const code=typeof value==='number'||typeof value==='string' ? String(value) : '';
  return /^-?\d{1,9}$/.test(code) ? code : '无错误码';
}
export function diagnosticsEnabled(){ return enabled; }
export function setDiagnosticsEnabled(value){
  enabled=Boolean(value);
  if (!enabled) entries.length=0;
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
  return entries.slice().reverse().map(({at,kind,detail})=>{
    const time=new Date(at);
    const two=n=>String(n).padStart(2,'0');
    return two(time.getHours())+':'+two(time.getMinutes())+':'+two(time.getSeconds())+'  '+kind+'：'+detail;
  });
}
