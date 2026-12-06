import { OUTPOSTS } from './campaign.js';
import { ITEM_NAMES, availableItems, slotCount, saveExpedition, claimArmory, THIRD_SLOT_PRICE, ARMORY_PRICE } from './expedition.js';

export function routePanel(p,select,launch) {
  const panel=document.querySelector('#route-panel');
  let selected=0, busy=false, expanded=false, message='';
  function render(index=selected) {
    selected=index;
    const post=OUTPOSTS[index], items=availableItems(p);
    const isOpen=index<=p.cleared;
    panel.replaceChildren();
    const el=(tag,txt,parent=panel)=>{
      const node=document.createElement(tag); node.textContent=txt; parent.appendChild(node); return node;
    };
    const row=(cls='route-row')=>{ const node=el('div',''); node.className=cls; return node; };
    const btn=(parent,text,run,disabled=false)=>{
      const b=el('button',text,parent); b.type='button'; b.disabled=disabled || busy; b.onclick=run; return b;
    };
    const heading=row();
    btn(heading,'‹',()=>select(index-1),index===0);
    el('h2',post.name,heading);
    btn(heading,'›',()=>select(index+1),index===OUTPOSTS.length-1);
    el('p','据点 '+post.id+' / 10　·　共 '+post.nights.length+' 夜　·　金币 '+p.gold);
    el('p',(p.cleared>index?'已点亮　':'首通　')+post.reward);
    if(message) el('small',message);
    if(p.cleared>=7 && !p.armory.length) {
      el('p','旧矿道首通 · 选择永久奖励');
      const choices=row();
      for(const id of ['lance','arbalest']) btn(choices,ITEM_NAMES[id],()=>{claimArmory(p,id,0); message='已解锁 '+ITEM_NAMES[id]; render();});
    } else {
      const actions=row();
      btn(actions,isOpen?'出征':'守住前一据点后开放',()=>begin(false),!isOpen).className='route-primary';
      if(p.cleared) btn(actions,expanded?'收起配队':'战前配队',()=>{expanded=!expanded; render();});
      if(p.cleared>=5) btn(actions,'每日挑战',()=>begin(true));
    }
    if(expanded && p.cleared) {
      const dropdown=(label,options,value,change)=>{
        const line=el('label',label);
        const input=el('select','',line);
        for(const id of options) {const o=el('option',ITEM_NAMES[id],input); o.value=id;}
        input.value=value;
        input.onchange=()=>{change(input.value); saveExpedition(p); render();};
      };
      dropdown('主武器',items.weapons,p.weapon,id=>{p.weapon=id;});
      dropdown('副具',items.tools,p.tool,id=>{p.tool=id;});
      p.party.forEach((ally,i)=>dropdown(i===0?'首发同伴':'携带同伴 '+(i+1),items.allies,ally,id=>{
        const other=p.party.indexOf(id);
        if(other>=0) p.party[other]=ally;
        p.party[i]=id;
      }));
      if(p.cleared>=4 && !p.thirdSlot) btn(panel,'开启第三同伴位 · '+THIRD_SLOT_PRICE+' 金币',()=>{
        if(p.gold<THIRD_SLOT_PRICE || p.thirdSlot) return;
        p.thirdSlot=true; p.gold-=THIRD_SLOT_PRICE;
        p.party=[...new Set([...p.party,...items.allies])].slice(0,slotCount(p));
        saveExpedition(p); render();
      },p.gold<THIRD_SLOT_PRICE);
      if(p.cleared>=7 && p.armory.length===1) {
        const missing=['lance','arbalest'].find(id=>!p.armory.includes(id));
        btn(panel,'兑换'+ITEM_NAMES[missing]+' · '+ARMORY_PRICE+' 金币',()=>{
          if(claimArmory(p,missing,ARMORY_PRICE)) render();
        },p.gold<ARMORY_PRICE);
        const today=new Date().toLocaleDateString('en-CA');
        btn(panel,'每日招募',()=>{
          if(p.lastDraw===today) return;
          p.lastDraw=today;
          if(Math.random()<0.35) {claimArmory(p,missing,0); message='招募奖励 · '+ITEM_NAMES[missing];}
          else {p.gold+=8; message='招募奖励 · 8 金币';}
          saveExpedition(p); render();
        },p.lastDraw===today);
      }
    }
  }
  function begin(daily) {
    if(busy || (!daily && selected>p.cleared)) return;
    busy=true; panel.hidden=true;
    launch(selected,daily);
  }
  return {
    show(){busy=false; expanded=false; message=''; panel.hidden=false;},
    render
  };
}
