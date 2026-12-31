// 在游戏目录运行 node simulate.mjs。固定种子复现经济与收集路径。
import {readFileSync} from 'node:fs';
let seed=8729;
const math=Object.create(Math);
math.random=()=> (seed=seed*16807%2147483647)/2147483647;
const source=readFileSync(new URL('src/durian.js',import.meta.url),'utf8');
const game=Function('Math','ART_URLS',source.replace('return { grades,','return { appraise, rollOutcome, grades,')+';return DurianEngine')(math,{});
const runs=200;
for(const m of game.markets){
  let loss=0,solo=0,total=0;
  for(let i=0;i<500;i++){
    const offers=game.offers(true,m.id,10,true,2,true);
    if(offers.length!==6 || offers.some(o=>o.cost!==(m.exclusive?game.markets[2]:m).price))throw Error('同价失败');
    for(const o of offers){
      const out=o.presetOutcome;
      out.cost=o.cost;
      for(const boost of [1,m.exclusive?o.bonus:1.6*(o.flavor.premium||1)]){
        game.appraise(out,o.quality,boost,10);
        if(out.pods===1 && out.top===0){
          solo++;
          if(out.value>=out.cost || out.value<.8*out.cost)throw Error('独苗价格错误');
        }
        if(out.value<out.cost)loss++;
        total+=out.value/out.cost;
      }
    }
  }
  console.log(m.name,{solo,loss:loss/6000,return:total/6000});
}
for(const choice of ['随机','挑饱满','听敲声'])for(const bonus of [false,true]){
  let streak=0,first=0,third=0,end=0,floor=Infinity;
  for(let i=0;i<runs;i++){
    let coins=500,bad=0;
    const seen=new Set();
    for(let n=0;n<100;n++){
      const shelf=game.offers(false,game.level(coins),n).filter(o=>!o.vipOnly);
      const offer=choice==='随机'?shelf[0]:choice==='挑饱满'?shelf.sort((a,b)=>b.swell-a.swell)[0]:shelf.find(o=>!o.hollow)||shelf[0];
      const out=offer.presetOutcome;
      out.cost=n?offer.cost:0;
      coins-=out.cost;
      floor=Math.min(floor,coins);
      game.appraise(out,offer.quality,bonus?game.rank(seen.size).mult:1,n);
      if(n<3 && out.value<=out.cost)throw Error('新手亏损');
      if(!n && (out.top||![4,5].includes(out.pods)))throw Error('首颗错误');
      if(out.pods)out.lots.forEach(p=>seen.add(out.id+p.grade));else seen.add(out.id);
      bad=out.value<out.cost?bad+1:0;
      streak=Math.max(bad,streak);
      coins+=out.value*(bonus&&n%5===4?2:1);
      if(!n)first+=coins;
      if(n===2)third+=coins;
    }
    end+=coins;
  }
  console.log(choice,bonus,{first:first/runs,third:third/runs,end:end/runs,streak,floor});
}
for(let q=0;q<3;q++){
  const total=new Map();
  let finish=0;
  for(let i=0;i<runs;i++){
    const seen=new Set();
    for(let n=1;n<=10000;n++){
      const out=game.rollOutcome(q,n-1);
      const keys=out.pods?out.lots.map(p=>out.id+p.grade):[out.id];
      for(const key of keys)if(!seen.has(key)){seen.add(key);total.set(key,(total.get(key)||0)+n);}
      if(seen.size===29){finish+=n;break;}
      if(n===10000)throw Error('收集停滞');
    }
  }
  console.log(q,'集齐',finish/runs,'各款普通到传说首次点亮',game.results.slice(5,11).map(o=>game.grades.map((_,g)=>Math.round(total.get(o.id+g)/runs)).join('/')));
}
