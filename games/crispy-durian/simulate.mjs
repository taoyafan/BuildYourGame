// 在游戏目录运行 node simulate.mjs。固定种子复现经济与收集路径。
import {readFileSync} from 'node:fs';
let seed=8729;
const math=Object.create(Math);
math.random=()=> (seed=seed*16807%2147483647)/2147483647;
const source=readFileSync(new URL('src/durian.js',import.meta.url),'utf8');
const game=Function('Math','ART_URLS',source.replace('return { grades,','return { appraise, rollOutcome, grades,')+';return DurianEngine')(math,{});
const runs=200;
for(const choice of [0,1,2]) for(const album of [false,true]) for(const auction of [false,true]){
  let floor=Infinity,streak=0,loss=0,first=0,end=0,upgrade=0;
  for(let i=0;i<runs;i++){
    let coins=500,peak=500,bad=0;
    const seen=new Set();
    for(let n=0;n<100;n++){
      const shelf=game.offers(choice===2,game.level(peak),n);
      const offer=n && shelf.filter(o=>o.quality<=choice && o.cost<=coins-100).pop();
      const out=offer ? offer.presetOutcome : game.rollOutcome(0,n);
      out.cost=offer ? offer.cost : 0;
      coins-=out.cost;
      floor=Math.min(floor,coins);
      game.appraise(out,offer.quality||0,(album?game.rank(seen.size).mult:1)*(offer.flavor?.premium||1),n);
      if(!n && (out.top || ![4,5].includes(out.pods))) throw Error("首颗异常");
      if(out.pods) out.lots.forEach(p=>seen.add(out.id+p.grade)); else seen.add(out.id);
      const net=out.value*(auction?2:1)-out.cost;
      if(net<0){bad++;loss++;}else bad=0;
      streak=Math.max(streak,bad);
      coins+=net+out.cost;
      if(game.level(peak)===0 && game.level(coins)>0) upgrade+=n+1;
      peak=Math.max(peak,coins);
      if(n===2)first+=coins;
    }
    end+=coins;
  }
  console.log(choice,album,auction,'第三局/升档/百局/周转底线/连亏/亏损率%',Math.round(first/runs),upgrade/runs,Math.round(end/runs),floor,streak,loss/runs);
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
  console.log(q,'集齐',finish/runs,'各款普通到钻石首次点亮',game.results.slice(5).map(o=>game.grades.map((_,g)=>Math.round(total.get(o.id+g)/runs)).join('/')));
}
