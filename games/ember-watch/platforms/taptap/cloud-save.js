// The cloud protocol never updates or deletes a TapTap archive. Each revision
// is immutable; concurrent saves can only create siblings.
const PREFIX='ew_progress_v2_', LINK='ember_watch_cloud_link_v2', GAP=65000;
const token=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const nonempty=v=>typeof v==='string'&&v.length>0&&v.length<=200;
const freshId=()=>Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
function invoke(api,name,args={},limit=3200){
  return new Promise((resolve,reject)=>{
    if(typeof api?.[name]!=='function'){reject(new Error('unsupported'));return;}
    const timer=setTimeout(()=>reject(new Error('timeout')),limit);
    const finish=f=>v=>{clearTimeout(timer);f(v);};
    const pass=finish(resolve), fail=finish(e=>reject(new Error(String(e?.errCode??e?.code??'unavailable'))));
    try{api[name]({...args,success:pass,fail})?.then?.(pass,fail);}catch{fail();}
  });
}
const nameOf=s=>s.name??s.archiveMetaData?.name;
function packMeta(account,rev,parents){return JSON.stringify({account,rev,parents});}
function archiveIndex(list){
  if(!Array.isArray(list?.saves))throw new Error('invalid list');
  const revisions=new Map();
  for(const row of list.saves){
    const name=nameOf(row);
    if(typeof name!=='string'||!name.startsWith(PREFIX))continue;
    const meta=JSON.parse(row.extra??row.archiveMetaData?.extra??'');
    if(!token(meta.account)||!token(meta.rev)||name!==PREFIX+meta.rev||!Array.isArray(meta.parents)||
      meta.parents.length>12||meta.parents.some(x=>!token(x))||!nonempty(row.uuid)||!nonempty(row.fileId)||
      meta.parents.includes(meta.rev))throw new Error('invalid cloud revision');
    const old=revisions.get(meta.rev);
    if(old&&(old.account!==meta.account||JSON.stringify(old.parents)!==JSON.stringify(meta.parents)))throw new Error('duplicate cloud revision');
    revisions.set(meta.rev,{...meta,uuid:row.uuid,fileId:row.fileId});
  }
  const others=list.saves.some(row=>nameOf(row)==='ember_watch_main_v1');
  const ancestors=new Set();
  for(const r of revisions.values())for(const p of r.parents){
    const parent=revisions.get(p);
    if(!parent||parent.account!==r.account)throw new Error('unverified history');
    ancestors.add(p);
  }
  const heads=[...revisions.values()].filter(r=>!ancestors.has(r.rev));
  if(revisions.size&&!heads.length)throw new Error('invalid revision graph');
  return {revisions,heads,others};
}
function playable(p){
  return Number.isInteger(p?.cleared)&&p.cleared>=0&&p.cleared<=10&&
    (p.cleared>0||Number(p.battleSeconds)>0||Number(p.gold)>0||Number(p.tickets)>0);
}
export function createCloudSync(sdk,storage=localStorage,clock=Date.now){
  let busy=false,lastAttempt=-Infinity;
  const loadLink=()=>{
    const raw=storage.getItem(LINK);
    if(raw===null)return null;
    const link=JSON.parse(raw);
    if(!token(link?.account)||!token(link?.rev)||typeof link?.local!=='string')throw new Error('unverified local cloud history');
    return link;
  };
  const signature=async p=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(p)))),v=>v.toString(16).padStart(2,'0')).join('');
  const setLink=async(n,p)=>{const raw=JSON.stringify({account:n.account,rev:n.rev,local:await signature(p)});storage.setItem(LINK,raw);if(storage.getItem(LINK)!==raw)throw new Error('link not written');};
  function host(intent){
    const api=sdk(), manager=api?.getCloudSaveManager?.(), fs=api?.getFileSystemManager?.(), base=api?.env?.TEMP_DATA_PATH||api?.env?.USER_DATA_PATH;
    if(!manager||!fs||!base)throw new Error('unsupported');
    const path=base+'/ew_cloud_'+intent+'_'+freshId()+'.json';
    return {manager,fs,path,list:async()=>archiveIndex(await invoke(manager,'getArchiveList')),
      clean:()=>{if(typeof fs.unlink==='function')void invoke(fs,'unlink',{filePath:path}).catch(()=>{});}};
  }
  async function read(h,row){
    const res=await invoke(h.manager,'getArchiveData',{archiveUUID:row.uuid,archiveFileId:row.fileId,targetFilePath:h.path});
    if(res?.filePath!==h.path)throw new Error('wrong staging file');
    const body=JSON.parse((await invoke(h.fs,'readFile',{filePath:h.path,encoding:'utf8'})).data);
    if(body?.schema!==2||body.account!==row.account||body.rev!==row.rev||
      JSON.stringify(body.parents)!==JSON.stringify(row.parents)||!playable(body.profile))throw new Error('invalid cloud save');
    return body.profile;
  }
  const reportFailure=e=>e.message==='400003'||e.message==='400005'?'quota':e.message==='400001'?'rate':'offline';
  return {
    async restoreFresh({apply,stillEmpty}){
      if(busy)return 'busy';
      busy=true;let h;
      try{
        if(!stillEmpty()||loadLink())return 'none';
        h=host('down');const first=await h.list();
        if(first.others||first.heads.length>1)return 'conflict';
        const row=first.heads[0];if(!row)return 'none';
        const profile=await read(h,row), again=await h.list();
        if(again.others||again.heads.length!==1||again.heads[0].rev!==row.rev||again.heads[0].fileId!==row.fileId||!stillEmpty())return 'conflict';
        const confirmed=apply(profile);if(!confirmed)return 'conflict';
        try{await setLink(row,confirmed);}catch{return 'restored-unlinked';}
        return 'restored';
      }catch(e){return reportFailure(e);}
      finally{h?.clean();busy=false;}
    },
    async sync(readCurrent,{bind=false,resolveHeads=null}={}){
      if(busy)return 'busy';
      if(clock()-lastAttempt<GAP)return 'rate';
      busy=true;let h;
      try{
        const local=readCurrent();if(!playable(local))return 'none';
        const link=loadLink();if(!link&&!bind)return 'bind-required';
        if(link&&!resolveHeads&&link.local===await signature(local))return 'current';
        h=host('up');const first=await h.list();
        if(first.others)return 'legacy';
        let account,parents;
        if(!link){
          if(first.heads.length)return 'conflict';
          account=freshId();parents=[];
        }else{
          account=link.account;
          if(!first.revisions.has(link.rev)||first.heads.some(x=>x.account!==account))return 'account-changed';
          if(resolveHeads){
            const supplied=[...resolveHeads].sort(), actual=first.heads.map(x=>x.rev).sort();
            if(!actual.length||actual.length>12||JSON.stringify(supplied)!==JSON.stringify(actual))return 'conflict';
            parents=actual;
          }else{
            if(first.heads.length!==1||first.heads[0].rev!==link.rev)return 'conflict';
            parents=[link.rev];
          }
        }
        const rev=freshId(), name=PREFIX+rev, meta=packMeta(account,rev,parents);
        await invoke(h.fs,'writeFile',{filePath:h.path,encoding:'utf8',data:JSON.stringify({schema:2,account,rev,parents,profile:local})});
        const second=await h.list();
        if(second.others||JSON.stringify(second.heads.map(x=>x.rev).sort())!==JSON.stringify(first.heads.map(x=>x.rev).sort())||
          await signature(readCurrent())!==await signature(local))return 'conflict';
        lastAttempt=clock();
        const reply=await invoke(h.manager,'createArchive',{archiveMetaData:{name,summary:'Ember Watch progress',extra:meta},archiveFilePath:h.path});
        const check=await h.list(), saved=check.revisions.get(rev);
        if(!saved||saved.uuid!==reply?.uuid||saved.fileId!==reply?.fileId)return 'unconfirmed';
        await setLink(saved,local);
        return check.heads.length===1&&check.heads[0].rev===rev?'synced':'conflict';
      }catch(e){return reportFailure(e);}
      finally{h?.clean();busy=false;}
    },
    async chooseCloudRevision(rev,expectedHeads,apply){
      if(busy)return 'busy';busy=true;let h;
      try{
        const link=loadLink();if(!link)return 'account-changed';
        h=host('choose');const list=await h.list(), expected=[...expectedHeads].sort();
        const match=x=>!x.others&&x.heads.every(r=>r.account===link.account)&&
          JSON.stringify(x.heads.map(r=>r.rev).sort())===JSON.stringify(expected);
        const chosen=list.heads.find(x=>x.rev===rev);
        if(!chosen||!match(list))return 'conflict';
        const profile=await read(h,chosen);
        if(!match(await h.list()))return 'conflict';
        const confirmed=apply(profile);
        if(!confirmed)return 'conflict';
        // Keep the original link until a resolution snapshot is appended;
        // append creates a new joined head and preserves every source archive.
        return 'restored';
      }catch(e){return reportFailure(e);}
      finally{h?.clean();busy=false;}
    },
    async inspectConflict(){
      if(busy)return null;busy=true;let h;
      try{
        const link=loadLink();if(!link)return null;
        h=host('inspect');const first=await h.list();
        if(first.others||!first.revisions.has(link.rev)||first.heads.some(x=>x.account!==link.account))return null;
        const branches=[];
        for(const head of first.heads)branches.push({rev:head.rev,cleared:(await read(h,head)).cleared});
        return branches;
      }catch{return null;}finally{h?.clean();busy=false;}
    },
  };
}
