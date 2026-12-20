// Each installation rotates two slots. Never overwrite the other device's copy.
const PREFIX='ew_auto_v3_', LINK='ember_watch_cloud_link_v3', GAP=65000;
const id=v=>typeof v==='string' && /^[a-f0-9]{32}$/.test(v);
function freshId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
}
function invoke(api,name,args={}){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('timeout')),4500);
    const finish=f=>v=>{clearTimeout(timer);f(v);};
    const success=finish(resolve),fail=finish(reject);
    try{api[name]({...args,success,fail})?.then?.(success,fail);}catch(e){fail(e);}
  });
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Compare whole snapshots. Currency and consumable rewards must never be added together.
function rank({profile:p,checkpoint:cp}){
  return [p.cleared,(p.stars||[]).reduce((n,x)=>n+x,0),p.challengeClearedTier||0,
    p.bestEndlessNight||0,(p.battleSeconds||0)+(cp?.runBattleSec||0),Math.max(p.updated||0,cp?.savedAt||0)];
}
function compare(a,b){
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];
  return 0;
}
function validRank(v){
  return Array.isArray(v)&&v.length===6&&v.every(n=>Number.isSafeInteger(n)&&n>=0)&&v[0]<=10&&v[1]<=30;
}
function parseList(reply){
  if(!Array.isArray(reply?.saves))throw Error('missing list');
  const rows=[];
  for(const item of reply.saves){
    const meta=item.archiveMetaData||item;
    if(typeof meta.name!=='string')throw Error('unknown archive');
    if(!meta.name.startsWith(PREFIX))continue;
    const {account,rev,rank}=JSON.parse(meta.extra);
    if(!id(account)||!id(rev)||!validRank(rank)||!item.uuid||!item.fileId||
      rows.some(r=>r.name===meta.name||r.account!==account))throw Error('ambiguous archive');
    rows.push({name:meta.name,uuid:item.uuid,fileId:item.fileId,account,rev,rank});
  }
  return rows.sort((a,b)=>compare(b.rank,a.rank)||a.rev.localeCompare(b.rev));
}
export function createCloudSync(sdk){
  let busy=false,lastAttempt=-Infinity;
  function link(){
    const raw=localStorage.getItem(LINK);
    if(raw===null)return null;
    const data=JSON.parse(raw);
    if(!id(data?.account)||!id(data.device)||!id(data.rev))throw Error('invalid binding');
    return data;
  }
  function remember(row,device,slot){
    localStorage.setItem(LINK,JSON.stringify({account:row.account,device,slot,rev:row.rev}));
  }
  async function run(task){
    if(busy)return 'retry';
    busy=true;
    let fs,path;
    try{
      const tap=sdk(),manager=tap?.getCloudSaveManager?.();
      fs=tap?.getFileSystemManager?.();
      const dir=tap?.env?.USER_DATA_PATH||tap?.env?.TEMP_DATA_PATH;
      if(!manager||!fs||!dir)return 'retry';
      path=dir.replace(/\/$/,'')+'/ew_'+freshId()+'.json';
      const prior=link();
      const list=async()=>parseList(await invoke(manager,'getArchiveList'));
      const rows=await list(),best=rows[0];
      if(prior&&prior.account!==best?.account)return 'different-account';
      return await task({fs,path,manager,prior,rows,best,list});
    }catch{return 'retry';}
    finally{
      busy=false;
      if(path&&fs?.unlink)void invoke(fs,'unlink',{filePath:path}).catch(()=>{});
    }
  }
  return {
    restore(readCurrent,apply){
      return run(async({fs,path,manager,prior,best,list})=>{
        if(!best)return 'current';
        const local=readCurrent();
        if(!local||local.checkpoint||local.profile&&compare(rank(local),best.rank)>=0)return 'local';
        const reply=await invoke(manager,'getArchiveData',{archiveUUID:best.uuid,archiveFileId:best.fileId,targetFilePath:path});
        if(reply?.filePath!==path)return 'retry';
        const body=JSON.parse((await invoke(fs,'readFile',{filePath:path,encoding:'utf8'})).data);
        if(body?.schema!==3||body.account!==best.account||body.rev!==best.rev||
          !same(rank(body),best.rank)||!same((await list())[0],best)||!same(readCurrent(),local))return 'retry';
        if(!apply(body,local))return 'deferred';
        remember(best,prior?.device||freshId(),prior?.slot??1);
        return 'restored';
      });
    },
    sync(readCurrent){
      if(Date.now()-lastAttempt<GAP)return 'retry';
      return run(async({fs,path,manager,prior,rows,best,list})=>{
        const local=readCurrent();
        if(!local?.profile)return 'none';
        const score=rank(local);
        if(!validRank(score))return 'invalid';
        if(best){
          const order=compare(score,best.rank);
          if(order<0)return 'remote';
          if(order===0)return 'current';
        }
        const account=best?.account||freshId(),device=prior?.device||freshId();
        const slot=best?.name===PREFIX+device+'_0'?1:best?.name===PREFIX+device+'_1'?0:prior?.slot===0?1:0;
        const name=PREFIX+device+'_'+slot;
        const target=rows.find(r=>r.name===name);
        if(target&&target===best)return 'retry';
        const rev=freshId(), extra=JSON.stringify({account,rev,rank:score});
        const data=JSON.stringify({schema:3,account,rev,...local});
        await invoke(fs,'writeFile',{filePath:path,encoding:'utf8',data});
        const again=await list();
        if(!same(rows,again)||!same(local,readCurrent())||!same(prior,link()))return 'retry';
        const args={archiveMetaData:{name,summary:'Ember Watch',extra},archiveFilePath:path};
        if(target)args.archiveUUID=target.uuid;
        lastAttempt=Date.now();
        const reply=await invoke(manager,target?'updateArchive':'createArchive',args);
        const saved=(await list()).find(r=>r.rev===rev);
        if(!saved||saved.uuid!==reply?.uuid||saved.fileId!==reply?.fileId)return 'retry';
        remember(saved,device,slot);
        return 'synced';
      });
    },
  };
}
