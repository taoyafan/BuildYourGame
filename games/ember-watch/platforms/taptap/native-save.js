import { noteDiagnostic } from '../../src/diagnostics.js';
const KEY='ember_watch_expedition_1';
const limit=650;
function safeCode(e) {
  const code=String(e?.errno ?? e?.errCode ?? e?.errNo ?? e?.code ?? '');
  return /^-?\d{1,9}$|^(ENOENT|EACCES|EPERM|EIO|timeout)$/.test(code)?code:'no-code';
}
function safeFailure(e) {
  const flags=['errMsg','errCode','code','errno','errNo'].filter(k=>e&&Object.hasOwn(e,k)).join('+')||'none';
  const msg=typeof e==='string'?e:typeof e?.errMsg==='string'?e.errMsg:typeof e?.message==='string'?e.message:'';
  const reason=/no such file or directory|文件不存在/i.test(msg)?'not-found':
    /permission denied|无权|权限/i.test(msg)?'permission':
    /timeout|timed out|超时/i.test(msg)?'timeout':
    /^(?:readFile|readdir|writeFile):fail\s*$/.test(msg)?'generic':msg?'unclassified':'none';
  return {flags,reason};
}
function failureDetail(error) {
  const {flags,reason}=safeFailure(error);
  return safeCode(error)+'['+flags+','+reason+']';
}
function ask(fs,method,options) {
  return new Promise((resolve,reject)=>{
    const done=cb=>value=>{clearTimeout(timer);cb(value);};
    const timer=setTimeout(()=>reject({code:'timeout'}),limit);
    try {
      const pending=fs[method]({...options,success:done(resolve),fail:done(reject)});
      pending?.then?.(done(resolve),done(reject));
    } catch(error) {done(reject)(error);}
  });
}
const valid=data=>Number.isInteger(data?.cleared)&&data.cleared>=0&&data.cleared<=10;
const progress=p=>Boolean(p.cleared>0||p.gold>0||p.tickets>0||p.battleSeconds>0||p.armory?.length||p.supplyOwned?.length);
const compare=(a,b)=>Number(progress(a))-Number(progress(b))||a.cleared-b.cleared||(Number(a.updated)||0)-(Number(b.updated)||0);
export function createNativeSaves(getSdk, saveKey=KEY) {
  let pending=Promise.resolve(), uncertainWrite=false;
  async function open(key) {
    if(key!==saveKey) return null;
    const sdk=getSdk(), dir=sdk?.env?.USER_DATA_PATH, fs=sdk?.getFileSystemManager?.();
    if (typeof dir!=='string'||!dir||typeof fs?.readFile!=='function'||typeof fs?.writeFile!=='function')return null;
    const files=await Promise.all([0,1].map(async i=>{
      const path=dir.replace(/\/$/,'')+'/'+key+'_'+i+'.json';
      let raw;
      try {raw=(await ask(fs,'readFile',{filePath:path,encoding:'utf8'}))?.data;}
      catch(e) {
        const code=safeCode(e);
        const failure=safeFailure(e);
        return {path,code,failure,state:code==='1300002'||code==='ENOENT'||failure.reason==='not-found'?'missing':'error'};
      }
      try {const data=JSON.parse(raw);if(typeof raw==='string'&&valid(data))return {path,data,state:'found'};} catch {}
      return {path,state:'corrupt'};
    }));
    // Some hosts omit the file error number. A successful directory list can
    // prove absence without treating a bare read failure as absence.
    const ambiguous=files.filter(f=>f.state==='error'&&f.code==='no-code'&&!['permission','timeout'].includes(f.failure.reason));
    let list=ambiguous.length?'unsupported':'not-needed';
    if(ambiguous.length&&typeof fs.readdir==='function'){
      try {
        const listing=(await ask(fs,'readdir',{dirPath:dir}))?.files;
        list='invalid';
        if(Array.isArray(listing)&&listing.every(name=>typeof name==='string'&&!/[\\/]/.test(name))){
          list='ok';
          for(const f of ambiguous) if(!listing.includes(f.path.split('/').pop())){
            f.state='missing';f.code='listed';
          }
        }
      }catch(e){list='error:'+failureDetail(e);}
    }
    const best=files.filter(f=>f.data).sort((a,b)=>compare(b.data,a.data))[0];
    return {fs,files,best,list,blocked:files.some(f=>f.state==='error'||f.state==='corrupt')};
  }
  return {
    async load(key) {
      try {
        const s=await open(key);
        return {ok:!!s,data:s?.best?.data||null,detail:s?s.files.map(f=>f.state+(f.code?':'+f.code:'')+(f.failure?'['+f.failure.flags+','+f.failure.reason+']':'')).join('/')+' · list '+s.list:'unsupported',blocked:!!s?.blocked,inaccessible:!!s?.files.some(f=>f.state==='error')};
      } catch(e) {return {ok:false,data:null,detail:'open:'+failureDetail(e),blocked:true,inaccessible:true};}
    },
    save(key,data) {
      if(key!==saveKey||!valid(data))return Promise.resolve(false);
      const once=async()=>{
        if(uncertainWrite){noteDiagnostic('存档','备用写入已暂停');return false;}
        try {
          const s=await open(key);
          if(!s||s.files.some(f=>f.state==='error')||(!s.best&&s.blocked)){noteDiagnostic('存档','备用可写性未确认');return false;}
          if(s.best&&compare(s.best.data,data)>0){noteDiagnostic('存档','备用比待写档更新，已跳过');return false;}
          const target=s.files.find(f=>f.path!==s.best?.path).path, raw=JSON.stringify(data);
          try {await ask(s.fs,'writeFile',{filePath:target,data:raw,encoding:'utf8'});}
          catch(error){if(error?.code==='timeout')uncertainWrite=true;noteDiagnostic('存档','备用 writeFile '+failureDetail(error));return false;}
          try{
            const read=(await ask(s.fs,'readFile',{filePath:target,encoding:'utf8'}))?.data;
            if(read!==raw)noteDiagnostic('存档','备用回读校验不符');
            return read===raw;
          }catch(error){noteDiagnostic('存档','备用 verifyRead '+failureDetail(error));return false;}
        } catch(e) {noteDiagnostic('存档','备用 open '+failureDetail(e));return false;}
      };
      pending=pending.then(once,once);
      return pending;
    },
  };
}
