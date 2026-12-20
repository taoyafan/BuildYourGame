import { buildStripHeight, drawBuildStrip } from './battle-hud.js';
import { drawRecruitReveal } from './recruit-effects.js';
import { waveMarkers, box, iconAt, gradient, gem, coinAt, recruitTicketAt, coinPaint, ticketPaint, lockSealAt, wolfAt, serif, sans, supplyLandscape, campBackdrop, campWagon } from './canvas-art.js';
import { ITEM_RARITY } from './expedition.js';
import { buildSketch } from './build-visuals.js';

const ink = '#eef1e9';
const muted = '#b8c8c8';
const priceWidth = 64;
const priceInset = 10;
const drawHeight = 46;
const gold = '#edc980';

// Group quantities with their units and keep closing punctuation off the next line.
const offerTokens = /(?:[+-]?\d+(?:\.\d+)?%?(?: ?[秒次支只颗枚名])?|.)[，。！？、：）]*/gu;

function wrap(ctx, text, width, tokens) {
  const lines = [];
  for (const paragraph of String(text || '').split('\n')) {
    let line = '';
    for (const part of tokens ? paragraph.match(tokens) || [] : paragraph) {
      if (line && ctx.measureText(line + part).width > width) {
        lines.push(line.trimEnd());
        line = '';
      }
      line += line ? part : part.trimStart();
    }
    if (line) lines.push(line.trimEnd());
  }
  return lines;
}

// All dimensions and hit regions use logical screen pixels.
export function createPanelSurface(canvas, onPaint = () => {}, style = {}) {
  const g = canvas.getContext('2d');
  const { buttonSize = 14, slotSize = 13, progressSize = 12 } = style;
  const outlineFill = style.outlineOnly ? null : 'transparent';
  const guideLayout = style.guide ?? { size: 14, lineHeight: 21, inset: 24, buttonWidth: 144, buttonHeight: 35 };
  let view = { width: 1, height: 1, ratio: 1, top: 0, bottom: 0 };
  let model = null, offset = 0, limit = 0, gesture = null, hits = [];
  let clipTop = 0, clipBottom = 0;

  let panelFontFallback;
  function type(size, weight = 400) {
    g.font = model?.dock ? weight+' '+size+'px '+serif : style.font ? style.font(size, weight) : weight + ' ' + size + 'px ' + sans;
    if(model?.page==='supply'||model?.page==='pack'||model?.key?.startsWith('build-detail-modal')||model?.key==='shop'||model?.key==='camp-interest'||model?.showcase){
      panelFontFallback ??= g.measureText('1抽').width===0;
      if(panelFontFallback) g.font=weight+' '+size+'px "Noto Sans CJK SC", '+serif;
    }
  }
  function label(value, x, y, color, size, weight, maxWidth) {
    type(size, weight);
    g.fillStyle = color;
    g.fillText(value, x, y, maxWidth);
  }
  let animation = null, reveal = false, unlockAt = null, locatePending = false;
  function glint(row,x,y,w,h) {
    if(!row.unlocked || unlockAt===null) return;
    const elapsed=(performance.now()-unlockAt)/1000;
    if(elapsed>=2.15) return;
    const k=Math.min(1,elapsed/.92);
    const alpha=Math.min(1,(2.15-elapsed)*1.9);
    const color=ITEM_RARITY[row.icon]==='rare'?'#8cddff':'#ffda82';
    g.save();
    g.globalAlpha=alpha;
    g.lineWidth=1.6;
    box(g,x+1,y+1,w-2,h-2,7,outlineFill,color);
    g.clip();
    if(k<1){
      const cx=x-52+k*(w+104);
      const shine=g.createLinearGradient(cx-32,y,cx+32,y+20);
      shine.addColorStop(0,'#fff2ba00');shine.addColorStop(.5,'#fff8d654');shine.addColorStop(1,'#fff2ba00');
      g.fillStyle=shine;g.fillRect(x,y,w,h);
    }
    for(const [dx,dy,phase] of [[.84,.23,0],[.93,.68,1.3],[.1,.16,2.6]]){
      const cx=x+w*dx, cy=y+h*dy, r=2.7+2.4*Math.sin(phase+elapsed*5);
      g.fillStyle='#fff4cd';
      g.beginPath();
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4, l=(i%2 ? .27 : 1)*r;
        g.lineTo(cx+Math.cos(a)*l,cy+Math.sin(a)*l*1.35);
      }
      g.fill();
    }
    g.restore();
    if(animation===null) animation=requestAnimationFrame(paint);
  }
  function sigil(row,y,h,base) {
    if (ITEM_RARITY[row.icon]==='legendary') return gradient(g,y,h,'#99511b','#49260e');
    if (ITEM_RARITY[row.icon]==='rare') return gradient(g,y,h,'#204a66','#102538');
    return base;
  }
  function edge(row) {
    if (row.focus || row.selected) return gold;
    const rarity = ITEM_RARITY[row.icon];
    return rarity === 'legendary' ? '#ffad3b' : rarity === 'rare' ? '#629aba' : '#43595e';
  }
  function fill(row) {
    if (row.disabled) return '#1a2b32';
    if (gesture?.target && gesture.target === row.run && !gesture.drag) return '#50666a';
    if (row.focus || row.selected) return '#42453d';
    return '#263b42';
  }
  function register(row, x, y, w, h) {
    if (row.run && !row.disabled) hits.push({ x, y:Math.max(y,clipTop), right:x+w,
      bottom:Math.min(y+h,clipBottom), run:row.run });
  }

  let dockTop = 0, spotlight = null, showcaseRect=null, bottomPending=false;
  function focusArea(x,y,w,h) {
    const right=x+w, bottom=y+h;
    if (!spotlight) spotlight={x,y,right,bottom};
    else {
      spotlight.x=Math.min(x,spotlight.x);
      spotlight.y=Math.min(y,spotlight.y);
      spotlight.right=Math.max(right,spotlight.right);
      spotlight.bottom=Math.max(bottom,spotlight.bottom);
    }
  }

  function paintFollow({follow,actions}) {
    const {width,height,top,bottom,followAnchor:rect}=view;
    const anchored=rect?.width>0 && rect.height>0 && Number.isFinite(rect.left) && Number.isFinite(rect.top);
    const pulse=(1-Math.cos(performance.now()*Math.PI/600))/2;
    const pointer=anchored ? rect.left+rect.width*(follow.mode==='capsule' ? .25 : .5) : width-54;
    const anchorBottom=anchored ? rect.top+rect.height : top;
    g.fillStyle='rgba(3,10,19,.78)';
    g.fillRect(0,0,width,height);
    if (anchored) {
      const pad=3+2*pulse;
      g.save();
      g.lineWidth=2;
      g.shadowColor='#ffbc47'; g.shadowBlur=9+pulse*8;
      box(g,rect.left-pad,rect.top-pad,rect.width+2*pad,rect.height+2*pad,99,outlineFill,'#ffda85');
      g.restore();
    }
    const w=Math.min(300,width-32), x=Math.min(width-w-16,Math.max(16,pointer-w/2));
    const y=Math.max(top+16,anchorBottom+32);
    const arrowY=y-21-4*pulse;
    g.fillStyle='#ffda85';
    g.beginPath(); g.moveTo(pointer,arrowY); g.lineTo(pointer-9,arrowY+12); g.lineTo(pointer+9,arrowY+12); g.fill();
    type(13);
    const lines=wrap(g,follow.detail,w-28,offerTokens);
    box(g,x,y,w,49+lines.length*19,12,gradient(g,y,80,'#243d47','#142530'),'#dfb772');
    label(follow.title,x+14,y+25,'#ffe4a4',15,700,w-28);
    lines.forEach((line,i)=>label(line,x+14,y+48+i*19,'#cddfe8',13,400,w-28));

    const claim=actions.find(a=>a.primary), close=actions[actions.length-1];
    const cardW=Math.min(width-32,340), cardX=(width-cardW)/2;
    const cardH=claim ? 157 : 110, cardY=height-bottom-22-cardH;
    box(g,cardX,cardY,cardW,cardH,13,gradient(g,cardY,cardH,'#223945','#152530'),'#987e50');
    g.textAlign='center';
    label(follow.gift,width/2,cardY+27,'#ffe1a3',16,700,cardW-28);
    label(follow.description,width/2,cardY+50,'#bdd2de',12,400,cardW-28);
    g.textAlign='left';
    if (claim) button(claim,cardX+14,cardY+65,cardW-28,40,'primary');
    button(close,cardX+14,cardY+cardH-45,cardW-28,34);
    hits.push({x:0,y:y+49+lines.length*19,right:width,bottom:cardY,run:close.run});
    if (anchored && typeof requestAnimationFrame==='function') animation=requestAnimationFrame(paint);
  }

  function paintGuide(guide) {
    if (!spotlight) return;
    const {width,height,top,bottom}=view;
    const a=spotlight;
    const l=a.x-3, r=a.right+3, t=a.y-3, b=a.bottom+3;
    dockTop=0;
    g.fillStyle='rgba(4,10,16,.73)';
    g.fillRect(0,0,width,t); g.fillRect(0,b,width,height-b);
    g.fillRect(0,t,l,b-t); g.fillRect(r,t,width-r,b-t);
    g.save();
    if (style.outlineOnly) {
      g.lineWidth=5;
      box(g,l,t,r-l,b-t,8,null,'rgba(255,185,64,.28)');
    }
    g.lineWidth=2;
    if (!style.outlineOnly) {
      g.shadowColor='#ffc04c'; g.shadowBlur=12;
    }
    box(g,l,t,r-l,b-t,8,outlineFill,'#ffda85');
    g.restore();
    const mid=(l+r)/2, w=Math.min(305,width-32);
    const {size,lineHeight,inset,buttonWidth,buttonHeight}=guideLayout;
    type(size,500);
    const lines=wrap(g,guide.text,w-28,offerTokens);
    const h=lines.length*lineHeight+23+(guide.action ? buttonHeight+9 : 0);
    const above=b+h+40>height-bottom && t-top>h+30;
    const x=Math.min(width-w-14,Math.max(14,mid-w/2));
    const y=above ? t-31-h : Math.min(height-bottom-h-6,b+31);
    const tipY=above ? t-7 : b+7;
    g.fillStyle='#ffda85'; g.beginPath(); g.moveTo(mid,tipY);
    g.lineTo(mid-8,tipY+(above ? -12 : 12)); g.lineTo(mid+8,tipY+(above ? -12 : 12)); g.fill();
    box(g,x,y,w,h,10,'#1d3138','#deb971');
    g.textAlign='center';
    lines.forEach((line,i)=>label(line,x+w/2,y+26+i*lineHeight,'#ffedcb',size,500,w-inset));
    g.textAlign='left';
    hits=guide.action && !guide.optional ? [] : hits.filter(hit=>hit.x>=l && hit.right<=r && hit.y>=t && hit.bottom<=b);
    if (guide.action) button(guide.action,x+(w-buttonWidth)/2,y+h-buttonHeight-10,buttonWidth,buttonHeight,'primary');
  }
  function redDot(x,y) {
    g.beginPath();
    g.arc(x,y,4,0,Math.PI*2);
    g.fillStyle='#ff5952'; g.fill();
    g.strokeStyle='#591f25'; g.lineWidth=1; g.stroke();
  }
  function button(row,x,y,w,h,kind='normal',title=row.title,scrolls=false) {
    if (model.guide && row.focus && model.dock) focusArea(x,y,w,h);
    const pressed = gesture?.target === row.run && !gesture?.drag;
    const active = !row.disabled && (row.selected || row.focus);
    const primary = !row.disabled && (kind === 'primary' || kind === 'drawTen');
    const hot = !row.disabled && kind === 'fire';
    const islandPrimary=primary&&model?.challenge;
    const secondary = kind === 'free' || kind === 'gift';
    const border = islandPrimary?'#97e9f3':row.disabled ? '#34474c' : hot ? '#ffb35e' : primary || active ? '#efc97e'
      : kind === 'free' ? '#63c6b4' : kind === 'gift' ? '#a78349' : '#526563';
    const color = islandPrimary?'#11233f':row.disabled ? '#849696' : hot || primary ? '#35200c' : active || kind === 'gift' ? '#ffe3a6' : ink;
    const paint = islandPrimary ? gradient(g,y,h,'#c0f4ff','#839fd2') : pressed ? '#56706b' : row.disabled ? '#16282e' :
      hot ? gradient(g,y,h,'#ffae53','#fb742f') :
      primary ? gradient(g,y,h,'#f9dfa0','#d8a551') :
      active ? gradient(g,y,h,'#465441','#303e34') :
      secondary ? kind === 'free' ? '#164844' : '#3b3020' :
      gradient(g,y,h,'#2a4344','#203637');
    box(g,x+.5,y+.5,w-1,h-1,kind === 'tab' ? 5 : 7,paint,border);
    const arrow = kind === 'step';
    g.textAlign='center';
    if(model.dock && style.mapButtons){
      const cx=x+w/2, cy=y+h/2;
      if(arrow){
        const dx=title==='‹' ? -4.5 : 4.5;
        g.save();
        g.strokeStyle=pressed ? ink : color;
        g.lineWidth=3;g.lineCap='round';g.lineJoin='round';
        g.beginPath();g.moveTo(cx-dx,cy-9);g.lineTo(cx+dx,cy);g.lineTo(cx-dx,cy+9);g.stroke();
        g.restore();
      }else{
        const size=kind==='tab' ? style.mapButtons.tab : style.mapButtons.primary;
        g.font=style.font(size,700);
        g.fillStyle=pressed ? ink : color;
        g.fillText(title,cx,cy+Math.round(size*.35),w-10);
      }
    }else if(row.recruitCost){
      const baseline=y+h/2+5, iconSize=16, costGap=3, actionGap=10;
      const cost='×'+row.recruitCost;
      type(12,650);
      const costWidth=g.measureText(cost).width;
      type(14,780);
      const actionWidth=g.measureText(title).width;
      const actionX=x+(w-actionWidth-actionGap-iconSize-costGap-costWidth)/2;
      const iconX=actionX+actionWidth+actionGap+iconSize/2;
      g.textAlign='left';
      label(title,actionX,baseline,color,14,780,actionWidth+1);
      recruitTicketAt(g,iconX,y+h/2,iconSize);
      label(cost,iconX+iconSize/2+costGap,baseline,color,12,650,costWidth+1);
    }else
    label(title,x+w/2,y+h/2+(arrow ? 7 : 5),pressed ? ink : color,
      arrow ? 25 : kind === 'drawTen' || secondary ? 14 : primary || hot ? buttonSize+2 : kind === 'tab' ? buttonSize-1 : buttonSize,650,w-10);
    g.textAlign='left';
    if (row.dot) redDot(x+w-10,y+9);
    if (scrolls) register(row,x,y,w,h);
    else if (row.run && !row.disabled) hits.push({x,y,right:x+w,bottom:y+h,run:row.run});
  }

  function strip(cells,x,y,w,h) {
    const gap = 6, cw = (w+gap)/cells.length-gap;
    cells.forEach((cell,i)=>button(cell,x+i*(cw+gap),y,cw,h,'tab'));
  }

  function frame(x,y,w,h) {
    const camp=model.key==='shop';
    const mat = g.createLinearGradient(x,y,camp ? x : x+w,y+h);
    mat.addColorStop(0,camp ? '#42392e' : '#243d3d');
    mat.addColorStop(.5,camp ? '#202f39' : '#192f32');
    mat.addColorStop(1,camp ? '#152330' : '#10252a');
    g.save();
    g.shadowColor = 'rgba(0,9,13,.52)'; g.shadowBlur = 14; g.shadowOffsetY = 4;
    box(g,x,y,w,h,12,mat,'#aa905c');
    g.restore();
    box(g,x+4,y+4,w-8,h-8,9,outlineFill,'rgba(220,191,124,.19)');
    const cx = x+w/2;
    g.fillStyle = gold;
    g.beginPath(); g.moveTo(cx,y+1); g.lineTo(cx+5,y+4);
    g.lineTo(cx,y+7); g.lineTo(cx-5,y+4); g.fill();
  }

  function heading(title,x,y,max) {
    g.font='bold 21px '+serif;
    g.fillStyle='#fff0cf';
    g.fillText(title,x,y,max);
  }

  function balance(value,right,baseline) {
    type(15,700);
    const w = Math.min(85,g.measureText(value).width);
    const coins=value.endsWith('金币'), tickets=value.endsWith('招募券');
    if (coins) coinAt(g,right-w-13,baseline-5,16);
    else if (tickets) recruitTicketAt(g,right-w-14,baseline-5,20);
    else gem(g,right-w-14,baseline-5,18);
    g.textAlign='right';
    label(value,right,baseline,coins ? coinPaint.bright : tickets?ticketPaint.ink:'#adebff',15,700,85);
    g.textAlign='left';
  }


  function supplyTabs(cells, x, y, w, h) {
    const cw = w / cells.length;
    box(g,x,y,w,h,9,'#10252a','#46605c');
    cells.forEach((cell,i)=>{
      const bx=x+i*cw, mid=bx+cw/2;
      const active=cell.selected;
      if (active || gesture?.target===cell.run) {
        box(g,bx+3,y+3,cw-6,h-6,6,gradient(g,y,h,'#4c5141','#313c32'),'#c9ac70');
      }
      g.textAlign='center';
      label(cell.title,mid,y+h/2+5,active ? '#ffe1a0' : '#bfd0cb',15,650,cw-32);
      g.textAlign='left';
      if (cell.dot) redDot(mid+25,y+13);
      hits.push({x:bx,y,right:bx+cw,bottom:y+h,run:cell.run});
    });
  }

  function drawActionRow(row,left,y,w,h) {
    const gap=8, cw=(w-gap)/2;
    const start=row.cells.length===1 ? left+(w-cw)/2 : left;
    row.cells.forEach((cell,i)=>{
      const kind=row.gifts ? 'gift' : i===1 ? 'drawTen' : 'free';
      button(cell,start+i*(cw+gap),y,cw,h,kind);
    });
  }

  let loadAt=0, cargoStart=null, wagon=null;
  const arrivals=new Map(), flights=[];
  const turnMs=130, deliverySpeed=.6, glintMs=200;
  let arrivalFrame=0;
  function syncArrivals(next) {
    if(next?.key!=='shop') {
      // A choice sheet or confirmation sits over the same stock. Finish any old flight;
      // re-entering these rows is not evidence of a fresh delivery.
      for (const arrival of arrivals.values()) arrival.done=true;
      return;
    }
    const ids=(next.rows||[]).filter(row=>row.reserve&&!row.sold&&row.deliveryId!=null)
      .map(row=>row.deliveryId);
    const live=new Set(ids);
    for(const id of arrivals.keys()) if(!live.has(id)) arrivals.delete(id);
    arrivalFrame=performance.now();
    let order=0;
    for(const id of ids.reverse()) {
      if(arrivals.has(id)) continue;
      arrivals.set(id,{elapsed:-115*order});
      order++;
    }
  }

  function drawDelivery({id,x,elapsed,duration}) {
    // Travel down the gutter, turning into this item's slot only in the last bend.
    const lane=Math.max(19,x-39);
    const launch=Math.max(0,1-elapsed/turnMs);
    const land=Math.max(0,1-(duration-elapsed)/turnMs);
    const cx=lane+(wagon.x-lane)*launch**2+(x-lane)*land**2;
    const cy=wagon.y+deliverySpeed*(elapsed-turnMs/2*(1-launch**2+land**2));
    const size=34-14*launch+11*land;
    g.save();
    g.globalAlpha=Math.min(1,elapsed/45);
    g.shadowColor='#ffcf78';g.shadowBlur=7;
    g.lineWidth=1;
    box(g,cx-size/2,cy-size/2,size,size,8,'#10232b','#f6d492');
    g.shadowBlur=0;
    iconAt(g,id,cx,cy,size);
    g.restore();
  }
  function campHeadingBase() {
    return 117+(model.income && model.interestTip?22:0)+(model.threats?.length?28:0);
  }
  function campHeading(left,y,w) {
    // A slow first 3D frame must not consume the entire delivery animation.
    const now=performance.now(), dt=Math.min(50,now-arrivalFrame);
    arrivalFrame=now;
    for(const arrival of arrivals.values()) arrival.elapsed+=dt;
    const {ground}=campBackdrop(g,left,y+10,w);
    wagon={x:left+51,y:ground-22};
    campWagon(g,wagon.x,wagon.y,76);
    g.save();
    g.shadowColor='#0b1320';g.shadowBlur=6;

    const mid=left+w/2;
    g.textAlign='center';
    label(model.title,mid,y+36,'#ffe2a5',22,800,w);
    const amount=model.balance.replace(/\s*晶石$/, '');
    type(21,800);
    const digits=g.measureText(amount).width;
    gem(g,mid-digits/2-5,y+60,23);
    label(amount,mid+16,y+68,'#ffdb86',21,800,w-44);
    g.restore();
    g.textAlign='center';
    box(g,left+.5,y+78,w-1,27,8,'rgba(10,24,32,.58)','rgba(211,177,108,.27)');
    label(model.income || model.interestTip,mid-(model.showInterest?12:0),y+96,'#bfd1da',12,400,w-(model.showInterest?37:12));
    if(model.showInterest){
      const q=left+w-14;
      box(g,q-9,y+82,18,19,7,'#223647','#6a9bbc');
      label('?',q,y+96,'#d9f1ff',12,780,18);
      hits.push({x:q-17,y:y+77,right:q+15,bottom:y+106,run:model.showInterest});
    }
    if (model.income && model.interestTip) label(model.interestTip,mid,y+124,'#abbdbc',12,400,w);
    const threats=model.threats||[];
    if(threats.length) {
      const at=y+111+(model.income && model.interestTip ? 22 : 0);
      const infoW=model.showThreats?32:0;
      const tw=Math.min(w-4,threats.length*46+40+infoW), from=mid-tw/2, cw=(tw-40-infoW)/threats.length;
      box(g,from,at,tw,28,9,'#182532','#56677c');
      label('下夜',from+20,at+19,'#ccb78e',11,700,37);
      for(const [i,{wolf,count}] of threats.entries()){
        const center=from+40+(i+.5)*cw;
        if(i>0){g.fillStyle='#3d4c5e';g.fillRect(center-cw/2-1,at+7,1,14);}
        wolfAt(g,wolf,center-cw*.21,at+14,23);
        label('×'+count,center+cw*.24,at+19,'#f5e5c7',12,750,cw*.55);
      }
      if(model.showThreats){
        const bx=from+tw-infoW+3;
        box(g,bx,at+3,24,22,10,'#25414c','#7097a8');
        label('?',bx+12,at+19,'#e2f3ff',15,800,14);
        hits.push({x:bx-4,y:at-5,right:from+tw+3,bottom:at+33,run:model.showThreats});
      }
    }
    const h=buildStripHeight(model.builds,campBuildWidth(w),true);
    if(h){
      const by=y+campHeadingBase()-3;
      box(g,left,by-2,w,h+2,8,'#14232e','#3b5260');
      drawBuildStrip(g,model.builds,left+7,by,campBuildWidth(w),{compact:true,center:true});
      if(model.equipmentHelp){
        const {run}=model.equipmentHelp, bx=left+w-30, qy=by+(h-21)/2;
        const pressed=gesture?.target===run&&!gesture.drag;
        box(g,bx,qy,24,22,10,pressed?'#3a6573':'#25414c','#7097a8');
        label('?',bx+12,qy+16,'#e2f3ff',15,800,14);
        hits.push({x:bx-4,y:by-4,right:left+w+1,bottom:by+h+3,run});
      }
    }

    g.textAlign='left';
  }

  const campBuildWidth=w=>Math.max(1,w-14-(model.equipmentHelp?31:0));

  function campControls(actions,withdraw,left,y,w) {
    const mid=left+w/2;
    const lock=model.shopLock;
    const visible=lock && actions.length>1 ? [actions[0],lock,...actions.slice(1)] : actions;
    const primaryW=visible.length===3?Math.min(w*.48,185):(w-(visible.length-1)*8)/Math.max(visible.length,1);
    const small=(w-primaryW-16)/2;
    let bx=left;
    visible.forEach((action,i)=>{
      const bw=visible.length===3&&i<2?small:primaryW;
      if(action===lock){
        button(action,bx,y,bw,46,'normal','');
        const held=model.shopLocked;
        if(held) box(g,bx+1,y+1,bw-2,44,8,'#473d2a','#cead66');
        const title=held?'已锁定':'锁货';
        lockSealAt(g,bx+15,y+22,17,held);
        label(title,bx+27,y+28,held?'#ffe4a0':action.disabled?'#8da2a8':'#d9eeed',13,750,bw-31);
      } else if (action.crystalCost==null) {
        button(action,bx,y,bw,46,action.primary ? 'fire' : 'normal');
      } else {
        button(action,bx,y,bw,46,'normal','');
        const color=action.disabled ? '#849696' : '#d9e9fa';
        const text=String(action.crystalCost);
        type(13,680);
        const start=bx+(bw-43-g.measureText(text).width)/2;
        label('刷新',start,y+28,color,13,680,28);
        gem(g,start+34,y+23,13);
        label(text,start+42,y+28,color,13,680,28);
      }
      bx+=bw+8;
    });
    const waves=model.waves || [];
    type(progressSize);
    const dots=waves.length*progressSize;
    const textW=Math.min(w-dots-8,g.measureText(model.subtitle).width);
    const x=mid-(textW+dots+(dots ? 6 : 0))/2;
    label(model.subtitle,x,y+71,'#bacedc',progressSize,400,textW);
    waveMarkers(g,waves,model.completed,x+textW+6,y+67,dots,style.isolateMarkerGlow);
    if (withdraw) {
      const pressed=gesture?.target===withdraw.run && !gesture.drag;
      g.textAlign='center';
      label(withdraw.title,mid,y+104,pressed ? ink : '#99a6aa',13,400,80);
      g.textAlign='left';
      g.fillStyle=pressed ? ink : '#6d7c84';
      g.fillRect(mid-26,y+108,52,1);
      hits.push({x:mid-46,y:y+82,right:mid+46,bottom:y+116,run:withdraw.run});
    }
  }

  function offerPrice(row, x, cy) {
    const mid=x+priceWidth/2, coins=row.currency==='gold', tickets=row.currency==='ticket';
    if (row.sold) {
      g.textAlign='center';
      label(coins || tickets ? '已拥有' : '已购',mid,cy+5,'#96b9af',13,600,priceWidth);
      g.textAlign='left';
      return;
    }

    const tint=coins ? coinPaint.bright : tickets?ticketPaint.ink:'#c2efff';
    const border=coins ? coinPaint.edge : tickets?ticketPaint.edge:'#417b90';
    const paint=coins ? gradient(g,cy-16,32,coinPaint.dark,coinPaint.deep) : tickets
      ? gradient(g,cy-16,32,ticketPaint.dark,ticketPaint.deep) : gradient(g,cy-16,32,'#214657','#163543');
    box(g,x+.5,cy-15.5,priceWidth-1,31,9,row.disabled ? '#17272e' : paint,row.disabled ? '#394a50' : border);
    const amount=String(row.price);
    type(15,700);
    const numW=Math.min(32,g.measureText(amount).width);
    const icon=coins ? coinAt : tickets ? recruitTicketAt : gem;
    icon(g,mid-(numW+5)/2,cy,17);
    label(amount,mid+(22-numW)/2,cy+5,row.disabled ? '#efa98b' : tint,15,700,32);
  }

  function shopOffer(row, details, left, y, w, h) {
    const cy=y+h/2, priceX=left+w-priceInset-priceWidth;
    const pressed=gesture?.target===row.run && !gesture?.drag;
    const camp=model.key==='shop';
    const evolution=row.tier==='evolution', synergy=row.tier==='synergy';
    const tierLine=evolution?'#c99850':synergy?'#947ac2':'';
    const tierPaint=evolution?gradient(g,y,h,'#383128','#242937'):
      synergy?gradient(g,y,h,'#302f4e','#172f3a'):null;
    const border=pressed ? '#80a6a3' : row.held?'#ae8a4f':tierLine || (row.disabled ? '#35474c' : camp ? '#3c5672' : '#496264');
    box(g,left+.5,y+1,w-1,h-2,12,pressed?'#28434b':tierPaint || (row.disabled?'#18282e':camp?'#101e31':'#152b34'),border);
    if(row.held) box(g,left+1,y+11,3,h-22,1.5,'#d6ae60');
    box(g,left+9,cy-22,44,44,8,sigil(row,cy-22,44,'#10232b'),edge(row));
    const arrival=camp && row.reserve && !row.sold && arrivals.get(row.deliveryId);
    let inTransit=false;
    if(arrival && !arrival.done && wagon && typeof requestAnimationFrame==='function'){
      const {elapsed}=arrival;
      const duration=(cy-wagon.y)/deliverySpeed+turnMs;
      // Once the player scrolls, keep each icon attached to its row.
      arrival.offset ??= offset;
      arrival.done=offset!==arrival.offset || cy<clipTop || cy>clipBottom || elapsed>=duration+glintMs;
      if(!arrival.done){
        if(animation===null) animation=requestAnimationFrame(paint);
        inTransit=elapsed<duration;
        if(inTransit && elapsed>=0){
          flights.push({x:left+31,id:row.icon,elapsed,duration});
        } else if(!inTransit){
          g.save();
          g.globalAlpha=.86*(1-(elapsed-duration)/glintMs);
          g.lineWidth=2;
          box(g,left+1,y+1,w-2,h-2,12,null,gold);
          g.restore();
        }
      }
    }
    if(!inTransit) iconAt(g,row.icon,left+31,cy,45,row.category);
    const tx=left+62, tw=priceX-tx-8;
    const baseline=cy-(details.length*19+23)/2+16;
    const short=!row.sold && row.missing>0;
    const tag=evolution?'二选一':synergy?'联动':(short?'尚缺 '+row.missing:row.newArmory?'新上架':row.tag);
    type(11,600);
    const tagW=tag ? g.measureText(tag).width+12 : 0;
    type(16,750);
    const nameW=g.measureText(row.title).width;
    const showTag=tag && (evolution || synergy || short || Boolean(row.progress) || nameW+tagW+8<=tw);
    const titleW=showTag ? Math.max(12,Math.min(nameW,tw-tagW-8)) : tw;
    label(row.title,tx,baseline,row.disabled ? muted : '#ffe1a3',16,750,titleW);
    if (showTag) {
      const tagX=tx+titleW+8;
      box(g,tagX,baseline-14,tagW,18,9,evolution?'#54432b':synergy?'#454060':short?'#432e2a':'#233e57');
      label(tag,tagX+6,baseline-1,evolution?'#ffe2a2':synergy?'#dcd0ff':short?'#ffc09b':'#addaff',11,600,tagW-12);
    }
    details.forEach((line,i)=>label(line,tx,baseline+21+i*19,row.disabled ? muted : '#c2d7e9',13,400,tw));
    if(row.reserve && !inTransit){
      box(g,left+37,cy+7,21,17,5,'#142335','#ad8e54');
      iconAt(g,'wagon',left+47,cy+15,20);
    }
    if (row.dot) redDot(left+52,cy-20);
    offerPrice(row,priceX,cy);
    glint(row,left,y,w,h);
    if(row.held) lockSealAt(g,left+w-12,y+12,12,true);
    register(row,left,y,w,h);
  }

  function slotRow(row,left,y,w,h,scrolls=false) {
    const gap = 6;
    const reserve = row.groupName==='后援';
    const gutter=reserve?108:83;
    const count=Math.max(3,row.cells.length);
    const cw=(w-gutter-(count-1)*gap)/count;
    const cy=y+h/2;
    if(!reserve || !row.reserveIndex){
      const span=reserve?((row.reserveCount||1)-1)*(h+gap):0;
      const mid=cy+span/2;
      const color=reserve?'#a4e1db':gold;
      if(reserve) wagon={x:left+18,y:mid};
      iconAt(g,reserve?'wagon':'watchtower',left+18,mid,36);
      g.textAlign='center';
      label(reserve?'后援':'首发',left+56,mid-2,color,slotSize,750,36);
      label(reserve?'营地部署':'开场生效',left+56,mid+13,muted,slotSize-3,500,style.slotHintWidth ?? 42);
      g.textAlign='left';
    }
    if(reserve) label(row.subgroup,left+81,cy+4,'#b8ccca',11,550,24);
    row.cells.forEach((cell,i)=>{
      const x = left+gutter+i*(cw+gap);
      const active = !cell.disabled && (cell.focus || cell.selected || gesture?.target === cell.run);
      const locked = cell.icon === 'lock';
      const empty = cell.category === '空';
      const tint = locked ? '#132527' : sigil(cell,y,h,'#1d3135');
      const outline = active ? gold : locked ? '#36494a' : edge(cell);
      box(g,x+.5,y+.5,cw-1,h-1,6,active ? '#414634' : tint,outline);
      const withName = !locked && !empty && cw>=76;
      iconAt(g,cell.icon,x+(withName ? 16 : cw/2),y+h/2,withName ? 32 : 39,cell.category);
      if(!reserve && i===3 && empty){
        box(g,x+1,y+1,cw-2,h-2,6,tint);
        g.textAlign='center'; label('蓝图',x+cw/2,cy+4,gold,12,600,cw-4);g.textAlign='left';
      }
      if (withName) {
        const short = cell.title.replace(/蓝图$/,'');
        label(short,x+31,y+h/2+4,active ? gold : ink,11,550,cw-34);
      }
      if (active) { g.fillStyle=gold; g.fillRect(x+cw/2-8,y+h-3,16,2); }
      glint(cell,x,y,cw,h);
      if (model.guide && cell.focus) {
        if (row.cells.every(c=>c.focus)) focusArea(left,y,w,h);
        else focusArea(x,y,cw,h);
      }
      if (scrolls) register(cell,x,y,cw,h);
      else if (!cell.disabled && cell.run) hits.push({x,y,right:x+cw,bottom:y+h,run:cell.run});
    });
  }

  function sharePill(action,x,y,w) {
    const down=gesture?.target===action.run;
    box(g,x,y+4,w,34,17,down?'#34706c':gradient(g,y,40,'#245653','#183b40'),'#548881');
    iconAt(g,'share',x+18,y+21,22);
    label(action.title,x+32,y+26,'#d0f4e6',13,650,w-41);
  }

  let scrollVelocity=0, scrollTime=0;
  function dragList(y,now) {
    const samples=gesture.samples;
    const prev=samples[samples.length-1];
    if(y===prev.y) { gesture.turn=null; return; }
    if(samples.length>1 && (y-prev.y)*(prev.y-samples[samples.length-2].y)<0) {
      // One corrected move at the end of a fast flick is not a new stroke.
      const turn=gesture.turn;
      if(now-prev.at<80 && (!turn || Math.abs(y-prev.y)<8 || Math.abs(y-prev.y)<=Math.abs(turn.y-prev.y))) {
        gesture.turn={y,at:now};
        return;
      }
      samples.splice(0,samples.length-1);
      if(turn && now-turn.at<80) samples.push(turn);
    }
    gesture.turn=null;
    samples.push({y,at:now});
    while(samples.length>2 && samples[1].at<now-80) samples.shift();
    offset=Math.max(0,Math.min(limit,gesture.offset+gesture.y-y));
    if(animation===null) animation=requestAnimationFrame(paint);
  }
  function releaseList(now) {
    // Some WebViews report a stale or corrected coordinate on pointerup.
    // Only movement events define the distance and direction of a flick.
    const samples=gesture.samples, first=samples[0], last=samples[samples.length-1];
    const speed=(first.y-last.y)/Math.max(12,last.at-first.at);
    // A filtered last move still counts as contact on low-rate touch screens.
    const lastMove=gesture.turn?.at ?? last.at;
    const freshness=Math.max(0,Math.min(1,(100-(now-lastMove))/75));
    scrollTime=performance.now();
    scrollVelocity=Math.max(-9,Math.min(9,speed*freshness));
    if(Math.abs(scrollVelocity)<.08) scrollVelocity=0;
    if(animation===null) animation=requestAnimationFrame(paint);
  }
  function coastList() {
    const now=performance.now(), dt=now-scrollTime;
    scrollTime=now;
    if(dt>160) { scrollVelocity=0; return; }
    // Integrate exponential friction in logical pixels per millisecond.
    const tau=320, decay=Math.exp(-dt/tau);
    offset+=scrollVelocity*tau*(1-decay);
    scrollVelocity*=decay;
    if(offset<=0 || offset>=limit || Math.abs(scrollVelocity)<.035) scrollVelocity=0;
    else animation=requestAnimationFrame(paint);
  }
  function paintRank(x,y,w,h) {
    const {achievement,tabs,boards,periods,summary,share,close}=model.rank;
    const left=x+16, right=x+w-16, inner=right-left, bottom=y+h;
    const hitBox=(a,x,y,w,h)=>hits.push({x,y,right:x+w,bottom:y+h,run:a.run});
    const selected=a=>a.selected||gesture?.target===a.run;
    frame(x,y,w,h);
    g.save();
    g.textAlign='left';
    if(!tabs.length) heading('成就',left,y+36,inner-48);
    tabs.forEach((a,i)=>{
      const tx=left+i*91;
      if(selected(a)){
        heading(a.title,tx,y+36,80);
        box(g,tx,y+45,i?41:62,2,1,gold);
      } else label(a.title,tx,y+35,muted,16,550,80);
      hitBox(a,tx-5,y+6,83,46);
    });
    const cx=right-13;
    g.lineWidth=1.8; g.strokeStyle=selected(close)?gold:muted;
    g.beginPath();
    for(const sign of [-1,1]){g.moveTo(cx-6,y+27-sign*6);g.lineTo(cx+6,y+27+sign*6);}
    g.stroke(); g.lineWidth=1;
    hitBox(close,cx-21,y+6,42,42);
    if(!achievement){
      const bw=inner/boards.length;
      box(g,left,y+60,inner,37,9,'#102628','#395052');
      g.textAlign='center';
      boards.forEach((a,i)=>{
        const bx=left+i*bw;
        if(selected(a)) box(g,bx+2,y+62,bw-4,33,7,gradient(g,y+62,33,'#f8dda0','#d6a75f'));
        label(a.title,bx+bw/2,y+84,selected(a)?'#372718':'#bdd0cf',14,650,bw-5);
        hitBox(a,bx,y+58,bw,41);
      });
      const pw=Math.min(50,inner/6);
      periods.forEach((a,i)=>{
        const px=right-(periods.length-i)*pw;
        label(a.title,px+pw/2,y+124,selected(a)?gold:muted,12,selected(a)?700:450,pw-3);
        if(selected(a)) box(g,px+pw/2-8,y+130,16,2,1,gold);
        hitBox(a,px,y+101,pw,38);
      });
      g.textAlign='left';
      label('名次     守夜人',left+4,y+124,'#9fb9b7',12,500,inner/2);
    }
    clipTop=y+(achievement?59:141);
    clipBottom=bottom-78;
    // Scores have a fixed row height. Lay out just the visible slice while scrolling.
    const rowHeight=48, uniform=!achievement && !model.rows[0]?.empty;
    const entries=uniform ? null : model.rows.map(row=>{
      if(row.empty){ type(14);return {row,lines:wrap(g,row.title,inner-36),height:clipBottom-clipTop}; }
      type(12);
      const lines=wrap(g,row.detail,inner-50);
      return {row,lines,height:42+lines.length*17};
    });
    const total=uniform ? model.rows.length*rowHeight : entries.reduce((sum,e)=>sum+e.height,0);
    limit=Math.max(0,total-(clipBottom-clipTop));
    if(scrollVelocity) coastList();
    offset=Math.max(0,Math.min(offset,limit));
    g.save();
    g.beginPath();g.rect(left,clipTop,inner,clipBottom-clipTop);g.clip();
    const first=uniform ? Math.floor(offset/rowHeight) : 0;
    let cursor=clipTop-offset+first*rowHeight;
    for(let i=first;i<model.rows.length && cursor<clipBottom;i++){
      const row=model.rows[i], height=uniform ? rowHeight : entries[i].height, lines=entries?.[i].lines;
      const top=cursor, cy=top+height/2;
      cursor+=height;
      if(cursor<clipTop || top>=clipBottom) continue;
      if(row.empty){
        g.textAlign='center';
        lines.forEach((line,i)=>label(line,left+inner/2,cy+(i-(lines.length-1)/2)*21,muted,14,450,inner));
        continue;
      }
      g.fillStyle='#ffffff13'; g.fillRect(left,top,inner,1);
      g.textAlign='left';
      if(achievement){
        iconAt(g,row.done?'trophy':'lock',left+17,cy,33);
        label(row.title,left+42,top+23,row.done?'#ffe2a1':ink,15,650,inner-100);
        lines.forEach((line,i)=>label(line,left+42,top+44+i*17,muted,12,400,inner-50));
        g.textAlign='right';
        label(row.status,right-3,top+22,row.done?gold:'#92a9aa',11,500,50);
      } else {
        const rank=row.status.replace(/^#/,''), mx=left+18;
        const medal=['#ffcd65','#ccdce8','#e69c71'][Number(rank)-1];
        if(medal){
          box(g,left,top+1,inner,height-2,6,medal+'0f');
          g.fillStyle=medal;
          g.beginPath();g.moveTo(mx-12,cy-12);g.lineTo(mx+12,cy-12);g.lineTo(mx+11,cy+6);
          g.lineTo(mx,cy+14);g.lineTo(mx-11,cy+6);g.fill();
        }
        g.textAlign='center';
        label(rank,mx,cy+4,medal?'#33261b':muted,13,700,medal?17:33);
        type(13,550);
        const scoreW=Math.min(inner*.46,g.measureText(row.detail).width+3);
        const nameW=inner-scoreW-60;
        type(14,600);
        let nickname=row.title;
        if(g.measureText(nickname).width>nameW){
          const chars=Array.from(nickname.slice(0,64));
          while(chars.length && g.measureText(chars.join('')+'…').width>nameW) chars.pop();
          nickname=chars.join('')+'…';
        }
        g.textAlign='left';label(nickname,left+43,cy+5,ink,14,600,nameW);
        g.textAlign='right';label(row.detail,right-5,cy+5,medal||'#b9d9d6',13,550,scoreW);
      }
    }
    g.restore();
    if(limit>0){
      const track=clipBottom-clipTop, thumb=Math.max(16,track*track/total);
      box(g,right+6,clipTop+(track-thumb)*offset/limit,3,thumb,1.5,'#839d9d');
    }
    box(g,left-5,bottom-72,inner+10,60,9,'#0e242b','#476060');
    const textW=inner-(share?107:10);
    label(achievement?summary[0]:'我的排名   '+summary[0],left+7,bottom-47,gold,15,700,textW);
    label(achievement?summary[1]:'最好成绩   '+summary[1],left+7,bottom-25,ink,13,500,textW);
    if(share){
      sharePill(share,right-95,bottom-63,95);
      hitBox(share,right-98,bottom-65,103,46);
    }
    g.restore();
  }

  function drawLinkStrip(row,x,y,w,h,scrolls) {
    const pressed=gesture?.target===row.run&&!gesture.drag, cy=y+h/2;
    box(g,x+.5,y+1,w-1,h-2,8,pressed?'#454160':'#2b3048','#8272a5');
    label(row.title,x+12,y+(row.lineupLinks?15:17),'#eadbff',12,750,w-52);
    label(row.detail,x+12,y+h-8,'#cfbfdc',11,530,w-52);
    box(g,x+w-32,cy-13,25,26,11,'#403a61','#a292cb');
    label('?',x+w-24,cy+5,'#efddff',16,780,14);
    if(scrolls) register(row,x,y,w,h);
    else if(row.run) hits.push({x,y,right:x+w,bottom:y+h,run:row.run});
  }

  function measure(row,inner) {
    if (row.unlock) return {row,h:row.status ? 198 : 178};
    if (row.caption) return {row,h:row.link ? 32 : 23};
    if (row.damage) return {row,h:43};
    if(row.buildGuide) return {row,h:65};
    if(row.trainingActions)return {row,h:48};
    if(row.buildTraining){
      type(12);
      const lines=row.current?wrap(g,row.current,inner-28,offerTokens):[];
      const next=row.nextMilestone?wrap(g,row.nextMilestone.detail,inner-104,offerTokens):[];
      return {row,lines,trainingNext:next,h:98+16*lines.length+(lines.length?5:0)+16*Math.max(0,next.length-1)+(row.flash?20:0)};
    }
    if(row.buildChoices) return {row,h:139};
    if(row.buildBasic){type(12);const lines=wrap(g,row.detail,inner-64,offerTokens);return {row,lines,h:35+16*lines.length};}
    if(row.campLinks) return {row,h:row.lineupLinks?37:43};
    if(row.buildLink){
      type(12);
      const details=wrap(g,row.condition,inner-62,offerTokens);
      const values=wrap(g,row.effect,inner-62,offerTokens);
      return {row,details,values,h:34+16*(details.length+values.length)};
    }
    if (row.cells) {
      if (row.channels) return {row,h:64};
      if (row.choices) return {row,h:165};
      if (row.evolutionChoices) {
        type(13);
        const lines=row.cells.map(cell=>wrap(g,cell.detail,(inner-6)/2-20));
        return {row,lines,h:108+18*Math.max(...lines.map(item=>item.length))};
      }
      if (row.social) return {row,h:row.cells.some(c=>c.status) ? 55 : 44};
      if (row.pool) {
        const textW = (inner-6)/row.cells.length - 48;
        type(11);
        const lines = row.cells.map(cell=>wrap(g,cell.detail,textW));
        return {row,lines,h:32+Math.max(...lines.map(a=>a.length))*15+(row.cells.some(c=>c.wishlist)?16:0)};
      }
      return {row,h:row.slots ? 42 : row.grid ? 59 : row.tabs ? 36 : 40};
    }
    if (row.recruitShare) return {row,h:44};
    if (row.stage) return {row,h:row.fx ? 200 : 76};
    if (row.summary) return {row,h:58+(row.rewards?.length?(row.rewards.some(r=>r.bonus)?58:43):0)+(row.detail?19:0)};
    if (row.image) return {row,h:Math.min(316,Math.round(inner*row.image.naturalHeight/row.image.naturalWidth))+8};
    if (row.price != null) {
      type(13);
      const details=wrap(g,row.detail,inner-priceWidth-priceInset-70,offerTokens);
      return {row,details,h:Math.max(72,46+19*details.length)};
    }
    if (row.pity) return {row,titles:[row.title],h:39};
    const compact = row.gear;
    const textWidth = Math.max(24,inner-(row.icon || row.wolf ? 70 : 20));
    type(row.note ? 13 : 15, row.note ? 400 : 650);
    const titles = wrap(g,row.title,textWidth);
    type(12);
    const details = wrap(g,row.detail,textWidth,compact ? offerTokens : null);
    type(11);
    const values = row.values && g.measureText(row.values).width <= textWidth*1.08
      ? [row.values] : wrap(g,row.values,textWidth);
    if (row.note || row.section) return {row,titles,h:titles.length*19+5};
    if (compact) {
      const longStatus = row.status && g.measureText(row.status).width > textWidth-106;
      const h = 36 + details.length*17 + values.length*16 + (longStatus ? 18 : 0);
      return {row,titles,details,values,longStatus,h:Math.max(61,h)};
    }
    const h = 18+titles.length*21+details.length*17+(row.status ? 21 : 0);
    return {row,titles,details,h:Math.max(row.icon ? 55 : 44,h)};
  }

  let campDeliveryStart=null;
  function paintCampDelivery(rect,income){
    const t=((performance.now()-campDeliveryStart)/1000)%3.9;
    const {x,y,w,h}=rect;
    const {ground,fireX}=campBackdrop(g,x,y,w,h,{stars:false});
    const carSize=Math.min(106,w*.30);
    const ratio=Math.max(0,Math.min(1,(t-.34)/1.46));
    const travel=ratio*ratio*(3-2*ratio);
    const arrived=ratio===1;
    const startX=x+carSize+3;
    const carX=startX+(fireX-carSize*.49-startX)*travel;
    const carY=ground-carSize*.31+(arrived?0:Math.sin(t*17)*1.2);
    g.save();
    box(g,x,y,w,h,10,null);g.clip();
    const cx=carX-carSize*.67+Math.sin(t*17)*(arrived?0:1.8);
    iconAt(g,'collector',cx,carY-8,Math.min(68,carSize*.72),'同伴');
    campWagon(g,carX,carY,carSize);
    const balanceX=x+w*.62, balanceY=y+Math.max(44,h*.22);
    const spring=arrived?Math.sin(Math.min(1,(t-1.8)*3)*Math.PI)*5:0;
    box(g,balanceX-47,balanceY-16,94,32,8,'#142c3e','#86b9d1');
    gem(g,balanceX-28,balanceY,19);
    g.textAlign='center';
    label(String(12+(arrived?income:0)),balanceX+9,balanceY+7-spring,'#ffe3ab',20,800,45);
    if(arrived){
      const lift=16*Math.min(1,(t-1.8)*1.8);
      const gainX=Math.min(x+w-28,fireX-10), gainY=carY-carSize*.42-lift;
      box(g,gainX-23,gainY-15,46,25,7,'#15383f','#7bd4bc');
      label('+'+income,gainX,gainY+3,'#adf8df',15,800,42);
    }
    g.restore();
    animation=requestAnimationFrame(paint);
  }

  function paintShowcase() {
    const {width,height,top,bottom}=view;
    const data=model.showcase;
    const available=Math.max(1,height-top-bottom-16);
    const narrow=available<315;
    const shellW=Math.max(1,Math.min(466,width-24));
    const left=(width-shellW)/2;
    const viewportW=Math.max(1,shellW-22);
    const fixed=narrow?122:159;
    const viewportH=Math.max(1,Math.min(viewportW*1.03,available-fixed));
    const shellH=viewportH+fixed;
    const y=top+8+Math.max(0,(available-shellH)*.32);
    const rect={x:Math.round(left+11),y:Math.round(y+(narrow?37:48)),
      w:Math.floor(viewportW),h:Math.floor(viewportH)};
    const info=rect.y+rect.h;
    g.fillStyle=gradient(g,0,height,'#101f2f','#060e18');
    g.fillRect(0,0,width,height);
    frame(left,y,shellW,shellH);
    box(g,left+10,y+8,shellW-20,narrow?24:32,6,'#182d37');
    g.textAlign='center';
    label(model.title,width/2,y+(narrow?28:32),'#ffe6a6',narrow?16:19,770,shellW-50);
    g.textAlign='left';
    if(data.campDelivery && rect.h>2){
      campDeliveryStart??=performance.now();
      paintCampDelivery(rect,data.campDelivery);
    }else if(data.live && rect.h>2){
      g.save();
      g.globalCompositeOperation='destination-out';
      box(g,rect.x,rect.y,rect.w,rect.h,10,'#fff');
      g.restore();
      showcaseRect=rect;
      if(data.armorReadout){
        const {piercing,damage}=data.armorReadout();
        const cx=rect.x+rect.w*.58, top=rect.y+Math.max(37,rect.h*.19), cardW=Math.min(164,rect.w*.65);
        const color=piercing?'#f6c175':'#a9c3d9';
        box(g,cx-cardW/2,top,cardW,46,7,'#172a3a',color);
        g.textAlign='center';
        label(piercing?'贯甲矛':'微光标枪',cx,top+17,'#fff0d4',13,780,cardW-12);
        for(let i=0;i<5;i++)box(g,cx-60+i*17,top+29,13,7,1,i>=5-damage?'#425166':'#e39b6b');
        if(damage)label('−'+damage,cx+47,top+36,color,14,850,28);
        g.textAlign='left';
        animation=requestAnimationFrame(paint);
      }
    } else {
      box(g,rect.x,rect.y,rect.w,rect.h,10,gradient(g,rect.y,rect.h,'#304860','#111e2a'));
      iconAt(g,data.itemId,width/2,rect.y+rect.h*.49,Math.min(132,rect.h*.72));
    }
    g.lineWidth=1.1;
    box(g,rect.x,rect.y,rect.w,rect.h,10,null,'#a78d5e');
    if(rect.h>88){
      box(g,rect.x+9,rect.y+9,66,19,8,'#112630','#546876');
      label('据点 '+data.postId,rect.x+16,rect.y+23,'#d3e6e4',10,680,48);
    }
    const small=narrow?29:36;
    iconAt(g,data.itemId,rect.x+small/2+2,info+(narrow?19:24),small);
    label(data.name,rect.x+small+10,info+(narrow?22:27),'#ffe5ad',narrow?15:19,800,rect.w-small-16);
    label(data.detail,rect.x+small+10,info+(narrow?37:46),'#c1d8dc',narrow?10:12,480,rect.w-small-18);
    const action=model.actions?.[0];
    if(action) button(action,rect.x,y+shellH-(narrow?43:52),rect.w,narrow?34:40,'primary');
    clipTop=clipBottom=0;
    limit=offset=0;
  }

  function paint() {
    if (animation !== null) { cancelAnimationFrame(animation); animation = null; }
    hits=[]; dockTop=0; spotlight=null; showcaseRect=null;
    wagon=null;flights.length=0;
    const { width, height, ratio, top, bottom } = view;
    g.setTransform(ratio,0,0,ratio,0,0);
    g.clearRect(0,0,width,height);
    if (!model) { onPaint(); return; }
    if (model.showcase) { paintShowcase(); onPaint(); return; }
    if (model.follow) {
      limit=offset=0;
      paintFollow(model);
      onPaint();
      return;
    }
    const map = model.dock, pack = model.page === 'pack', supply = model.page === 'supply';
    const shop = model.key === 'shop', result = model.key === 'reward';
    const w = Math.max(1,Math.min(pack || supply ? 520 : 438,width-24));
    const x = (width-w)/2, pad = w<310 ? 12 : 15, left=x+pad;
    const inner = w-2*pad, right=left+inner;
    if (!map) {
      g.fillStyle = 'rgba(4,12,20,.68)';
      g.fillRect(0,0,width,height);
    }
    const available = Math.max(1,height-top-bottom-16);
    if(model.rank){
      const h=Math.min(available,648);
      paintRank(x,top+8+(available-h)/2,w,h);
      onPaint();
      return;
    }
    const camp=shop && !!model.balance && !!model.subtitle;
    const withdraw=camp && model.actions?.find(a=>a.withdraw);
    const actions = withdraw ? model.actions.filter(a=>a!==withdraw) : model.actions || [];
    const drawRows = supply ? model.rows.filter(r=>r.pulls || r.gifts) : [];
    const drawFooter = drawRows.length*(drawHeight+8);
    const backInHeader = (pack || supply) && available<540 && actions.length===1;
    const controlsHeight = backInHeader ? 9 : map ? (model.navigation ? 56 : 10)+(actions.length ? 50 : 0) : actions.length ? 62 : 10;
    const footer = camp ? (withdraw ? 126 : 94) : controlsHeight + drawFooter;
    const pinned = [], rows = [];
    const fixedRows = (model.rows || []).filter(r=>r.slots || r.tabs && (pack || supply) || r.lineupLinks && pack);
    const slotH = available<570 ? 38 : 42;
    const rowHeight=r=>r.slots ? slotH : r.supplyTabs ? 44 : r.lineupLinks ? 37 : 36;
    const fixedHeight = fixedRows.reduce((h,r)=>h+rowHeight(r)+6,0);
    const pin = supply || available > fixedHeight+footer+135;
    for (const row of model.rows || []) {
      if (drawRows.includes(row)) continue;
      if (pin && fixedRows.includes(row)) pinned.push(row);
      else rows.push(measure(row,inner));
    }
    type(13);
    const intro = wrap(g,model.body,inner);
    const intel = map ? wrap(g,model.intel,inner-10) : [];
    const rewards = map ? wrap(g,model.reward,inner) : [];
    const mapH = map ? (intel.length+rewards.length)*20+4 : 0;
    const bodyH = intro.length ? intro.length*19+9 : 0;
    let listHeight = bodyH+rows.reduce((sum,r)=>sum+r.h+7,0);
    const buildH=camp?buildStripHeight(model.builds,campBuildWidth(inner),true):0;
    const headerH = camp ? campHeadingBase()+(buildH?buildH+5:0) : 55;
    const header = (map ? 45 : result ? (model.stars ? 84 : 53) : headerH)+mapH+(pin ? fixedHeight : 0);
    const panelH = pack ? available : supply ? Math.min(available,662) : Math.min(available,header+listHeight+footer);
    const landscape = supply && rows.find(item=>item.row.stage && !item.row.fx);
    if (landscape) {
      const extra=Math.max(0,panelH-header-footer-listHeight);
      landscape.h+=extra;
      listHeight+=extra;
    }
    const y = map ? height-bottom-10-panelH : top+8+(available-panelH)/2;
    dockTop = map ? y-1 : 0;
    frame(x,y,w,panelH);
    if (map) {
      heading(model.title,left,y+31,inner-136);
      g.textAlign='right';
      label(model.subtitle,right,y+29,'#dac28e',12,500,134);
      g.textAlign='left';
      let ry=y+45;
      g.fillStyle='#bca36b';
      g.fillRect(left,ry,2,Math.max(0,20*intel.length-4));
      for (const line of intel) { label(line,left+9,ry+13,'#d0dfdc',13,400,inner-10); ry+=20; }
      for (const line of rewards) { label(line,left,ry+13,'#f1d08e',13,500,inner); ry+=20; }
    } else if (camp) {
      campHeading(left,y,inner);
    } else {
      if (result) {
        g.textAlign='center';
        if (model.stars) {
          for (let i=0;i<3;i++) {
            const cx=width/2-58+i*23, cy=y+60;
            g.beginPath();
            for (let k=0;k<10;k++) {
              const angle=(k/5-.5)*Math.PI, radius=k%2 ? 4.8 : 10;
              const sx=cx+radius*Math.cos(angle), sy=cy+radius*Math.sin(angle);
              if (k) g.lineTo(sx,sy); else g.moveTo(sx,sy);
            }
            g.closePath();
            g.fillStyle=i<model.stars ? gradient(g,cy-10,20,'#ffe89e','#eba638') : '#466064';
            g.fill();
          }
          label('剩 '+model.hearts+' 颗心',width/2+37,y+65,'#d3dddd',13,500,80);
        }
      }
      const inset = backInHeader ? 44 : 0;
      if (backInHeader) button(actions[0],left,y+10,36,36,'step','‹');
      heading(model.title,result ? width/2 : left+inset,y+35,inner-inset-(model.balance ? 112 : 0));
      g.textAlign='left';
      if (model.balance) balance(model.balance,right,y+33);
    }
    let fy=y+55;
    for (const row of pinned) {
      if (row.slots) slotRow(row,left,fy,inner,slotH);
      else if (row.supplyTabs) supplyTabs(row.cells,left,fy,inner,rowHeight(row));
      else if (row.lineupLinks) drawLinkStrip(row,left,fy,inner,rowHeight(row),false);
      else strip(row.cells,left,fy,inner,36);
      fy+=rowHeight(row)+6;
    }
    clipTop = y + header;
    clipBottom = Math.max(clipTop, y + panelH - footer);
    if (model.guide?.target==='supply-wrap') {
      offset=0;
      const start=y+55;
      const end=Math.min(clipBottom,clipTop+listHeight-7);
      focusArea(left,start,inner,end-start);
    }
    limit = Math.max(0, listHeight - (clipBottom - clipTop));
    if (reveal) {
      let pos = bodyH;
      for (const { row, h } of rows) {
        if (row.focus && !supply || row.stage && row.fx) {
          offset = Math.max(0, pos + h - (clipBottom - clipTop));
          break;
        }
        pos += h + 7;
      }
      reveal = false;
    }
    if(locatePending){
      let pos=bodyH;
      for(const {row,h} of rows){
        if(row.gearId===model.locate){
          offset=Math.max(0,pos-Math.max(0,(clipBottom-clipTop-h)*.29));
          break;
        }
        pos+=h+7;
      }
      locatePending=false;
    }
    if(bottomPending){offset=limit;bottomPending=false;}
    if(scrollVelocity) coastList();
    offset = Math.max(0, Math.min(limit, offset));
    g.save();
    g.beginPath();
    g.rect(left, clipTop, inner, clipBottom - clipTop);
    g.clip();
    if (supply && !drawRows.length) {
      const space=clipBottom-clipTop-listHeight-8;
      supplyLandscape(g,left,clipTop+listHeight,inner,space,false);
    }
    let cursor = clipTop - offset;
    if (result) g.textAlign="center";
    for (const line of intro) {
      label(line, result ? width/2 : left, cursor + 14, model.guide || result ? gold : muted, 13, 400, inner);
      cursor += 19;
    }
    g.textAlign='left';
    if (intro.length) cursor += 9;

    rows.forEach(({row,titles,details,values,lines,trainingNext,longStatus,h})=>{
      const cy=cursor+h/2;
      if (cursor+h>=clipTop && cursor<clipBottom) {
        if (model.guide && row.focus && !row.info?.focus && !row.cells && !supply) focusArea(left,cursor,inner,h);
        if (row.slots) {
          slotRow(row,left,cursor,inner,h,true);
        } else if (row.cells) {
          const gap = 6, cw = (inner+gap)/row.cells.length-gap;
          row.cells.forEach((cell,i)=>{
            const cx = left+i*(cw+gap), mid=cx+cw/2;
            if (row.evolutionChoices) {
              const pressed=gesture?.target===cell.run&&!gesture.drag;
              const edgeColor=i?'#87c8d5':'#e6b879',textColor=i?'#c8eff2':'#ffe7a9';
              box(g,cx+.5,cursor+1,cw-1,h-2,12,pressed?'#38505b':gradient(g,cursor,h,i?'#243b56':'#483a31','#172635'),edgeColor);
              if(!buildSketch(g,cx+8,cursor+8,cw-16,48,cell.unit || cell.icon,cell.variant,i?'cool':'warm',cell.actorIcon || cell.icon))
                iconAt(g,cell.actorIcon || cell.icon,mid,cursor+33,49);
              g.textAlign='center';
              label(cell.title,mid,cursor+72,textColor,17,750,cw-12);
              lines[i].forEach((line,j)=>label(line,mid,cursor+94+18*j,'#e3e9eb',13,500,cw-16));
              label('选择此进阶',mid,cursor+h-10,edgeColor,11,600,cw-14);
              g.textAlign='left'; register(cell,cx,cursor,cw,h);
            } else if (row.channels || row.social || row.choices) {
              const pressed=gesture?.target===cell.run && !gesture.drag;
              const tip=cell.detail || cell.status;
              g.textAlign='center';
              if (row.choices) {
                box(g,cx+.5,cursor+1,cw-1,h-2,10,pressed ? '#555237' : gradient(g,cursor,h,'#294058','#142333'),'#ba9455');
                iconAt(g,cell.icon,mid,cursor+34,72);
                label(cell.title,mid,cursor+79,'#ffe1a6',17,750,cw-12);
                type(12);
                wrap(g,cell.detail,cw-18).forEach((line,j)=>label(line,mid,cursor+99+j*17,'#c3d6e7',12,400,cw-12));
                box(g,cx+12,cursor+h-38,cw-24,29,7,gradient(g,cursor+h-38,29,'#ffe2a1','#dba855'));
                label(cell.status,mid,cursor+h-18,'#422611',13,700,cw-30);
              } else {
                const note=cell.channel==='note', gift=cell.icon==='gift';
                const tint=note||gift;
                const icon=cell.channel==='comment'?'comment':note?'note':cell.icon||'share';
                const bg=pressed?'#42645c':tint?'#3a372a':'#173639';
                if(row.channels){
                  box(g,cx+.5,cursor+1,cw-1,h-2,10,bg,tint?'#a88b55':'#376264');
                  iconAt(g,icon,mid,cursor+16,23);
                  label(cell.title,mid,cursor+39,tint?'#ffe2ab':ink,13,650,cw-5);
                  label(tip,mid,cursor+54,tint?'#dec18c':'#a4c4c2',11,450,cw-5);
                } else {
                  const py=cy+(tip?-7:0);
                  box(g,cx+.5,cursor+1,cw-1,h-2,11,bg,tint?'#766343':'#407371');
                  type(14,650);
                  const tw=Math.min(g.measureText(cell.title).width,cw-37);
                  iconAt(g,icon,mid-tw/2-4,py,23);
                  label(cell.title,mid+12,py+5,tint?'#ffe2ab':'#caf1e9',14,650,tw+1);
                  if(tip) label(tip,mid,cy+16,tint?'#d6be8f':'#9ec9c4',11,450,cw-8);
                }
              }
              g.textAlign='left';
              register(cell,cx,cursor,cw,h);
            } else if (row.pool) {
              const selected=cell.wishlist, subdued=row.cells.some(item=>item.wishlist) && !selected;
              box(g,cx+.5,cursor+1,cw-1,h-2,8,cell.owned?'#15282e'
                :selected?gradient(g,cursor,h,'#56473b','#3b2d50'):subdued?'#202a34':sigil(cell,cursor,h,'#513517'),
                cell.owned||subdued?'#41515e':selected?'#ffd996':'#db9341');
              if(selected){g.lineWidth=1.6;box(g,cx+3,cursor+4,cw-6,h-8,6,null,'#c2a2f2');g.lineWidth=1;}
              g.save();
              if (cell.owned || subdued) g.globalAlpha=cell.owned?.55:.76;
              iconAt(g,cell.icon,cx+21,cy,39,cell.category);
              label(cell.title,cx+41,cursor+19,'#ffe1a6',12,700,cw-47);
              g.restore();
              if (cell.owned) label('已拥有',cx+41,cursor+35,'#99cabc',11,500,cw-47);
              else lines[i].forEach((line,k)=>label(line,cx+41,cursor+35+15*k,selected?'#fff1e0':'#cdd0d3',11,400,cw-47));
              if(selected) label('✓ 已选心愿',cx+41,cursor+h-10,'#f4d9ff',11,750,cw-47);
              register(cell,cx,cursor,cw,h);
            } else if (row.grid) {
              const legendary=ITEM_RARITY[cell.icon]==='legendary';
              g.save();
              if (legendary) {
                g.shadowColor='#ffac3b';
                g.shadowBlur=10;
                g.lineWidth=1.6;
              }
              box(g,cx+1,cursor+1,cw-2,h-2,7,sigil(cell,cursor,h,fill(cell)),edge(cell));
              g.restore();
              iconAt(g,cell.icon,mid,cursor+20,38,cell.category);
              g.textAlign='center';
              label(cell.title,mid,cursor+h-9,legendary ? '#ffdc8a' : ink,12,600,cw-8);
              g.textAlign='left';
            } else {
              button(cell,cx,cursor,cw,h,'tab',cell.title,true);
            }
          });
        } else if (row.buildGuide) {
          box(g,left+.5,cursor+1,inner-1,h-2,10,gradient(g,cursor,h,'#203d47','#152b3a'),'#536e76');
          iconAt(g,row.icon,left+31,cy,47);
          label(row.role,left+61,cursor+27,'#eaf6ee',15,750,inner-73);
          label(row.condition,left+61,cursor+47,'#b8d1d7',12,550,inner-73);
        } else if(row.trainingActions){
          const [primary,reset]=row.buttons;
          const primaryW=reset?Math.round((inner-8)*.63):inner, bh=42;
          if(model.guide&&primary.focus) focusArea(left,cursor+1,primaryW,bh);
          button(primary,left,cursor+1,primaryW,bh,primary.disabled?'normal':'primary',' ',true);
          g.textAlign='center';
          if(primary.price){
            const cx=left+primaryW/2;
            label(primary.title,cx-28,cursor+27,primary.disabled?'#aab6bd':'#3d260f',15,800,50);
            coinAt(g,cx+4,cursor+22,14);
            g.textAlign='left';
            label(String(primary.price),cx+14,cursor+27,primary.disabled?'#aab6bd':'#3d260f',13,750,primaryW/2-22);
          }else label(primary.title,left+primaryW/2,cursor+27,'#c7d4d9',14,700,primaryW-12);
          if(reset){
            const x=left+primaryW+8, rw=inner-primaryW-8;
            button(reset,x,cursor+1,rw,bh,'normal',' ',true);
            g.textAlign='center';
            label('重置',x+rw*.32,cursor+27,'#d1dce3',12,650,rw*.48);
            label('+'+reset.refund,x+rw*.75,cursor+27,'#c6b692',11,650,rw*.43);
          }
          g.textAlign='left';
        } else if (row.buildTraining) {
          const pressed=gesture?.target===row.run&&!gesture.drag;
          box(g,left+.5,cursor+1,inner-1,h-2,12,gradient(g,cursor,h,'#25394a','#182734'),row.flash?'#f1c76e':'#526879');
          label('当前等级',left+13,cursor+22,'#d7e3eb',13,680,75);
          label('Lv.'+row.level,left+83,cursor+24,'#ffdfa0',19,820,62);
          const qx=right-83,qy=cursor+8;
          box(g,qx,qy,70,29,8,pressed?'#41536a':row.showAll?'#454333':'#1b2e3e',row.showAll?'#dbc38b':'#647f91');
          g.textAlign='center';
          label(row.showAll?'收起里程碑':'里程碑',qx+35,qy+19,'#deebf0',11,700,68);
          g.textAlign='left';
          register(row,qx-4,qy-4,78,37);
          const barX=left+17, barY=cursor+42, barW=inner-34, barH=6;
          box(g,barX,barY,barW,barH,3,'#101c28','#4a5f6c');
          const fillW=barW*Math.min(1,Math.max(0,row.level/row.max));
          if(fillW>2)box(g,barX,barY,fillW,barH,3,gradient(g,barY,barH,'#ffe1a0','#bc8844'));
          for(const lv of [5,10,20]){
            const mx=barX+barW*lv/row.max,reached=row.level>=lv;
            g.beginPath();g.arc(mx,barY+barH/2,4,0,Math.PI*2);
            g.fillStyle=reached?'#ffdf8e':'#213444';g.fill();
            g.strokeStyle=reached?'#ffedb3':'#7892a2';g.lineWidth=1.35;g.stroke();
            g.textAlign='center';label(String(lv),mx,barY+barH+13,reached?'#ffe29e':'#aec0cb',10,700,23);
          }
          g.textAlign='left';
          let ty=cursor+80;
          if(row.flash){label(row.flash,left+13,ty,'#ffe69e',12,750,inner-26);ty+=20;}
          lines.forEach((line,i)=>label(line,left+13,ty+i*16,'#d6e4eb',12,530,inner-26));
          if(lines.length)ty+=16*lines.length+5;
          if(row.nextMilestone){
            label('下个 Lv.'+row.nextMilestone.lv,left+13,ty,'#f1cb84',11,740,74);
            (trainingNext||[]).forEach((line,i)=>label(line,left+88,ty+i*16,'#d1dfe8',12,520,inner-101));
          }else label('全部里程碑已激活',left+13,ty,'#d9c28b',12,680,inner-26);
        } else if (row.buildBasic) {
          box(g,left+.5,cursor+1,inner-1,h-2,8,row.done?'#203d34':'#1b3440',row.done?'#68ad88':'#4c6873');
          iconAt(g,row.icon,left+22,cy,30);
          label(row.title,left+46,cursor+20,row.done?'#c8f7d4':'#e1edf3',13,720,inner-55);
          lines.forEach((line,i)=>label(line,left+46,cursor+37+i*16,'#c4d9dd',12,450,inner-55));
        } else if (row.campLinks) {
          drawLinkStrip(row,left,cursor,inner,h,true);
        } else if (row.buildChoices) {
          const gap=8,cw=(inner-gap)/2;
          g.textAlign='center';
          label('营地进阶 · 二选一',left+inner/2,cursor+14,'#d5c38e',12,700,inner);
          row.choices.forEach((choice,i)=>{
            const x=left+i*(cw+gap), mid=x+cw/2;
            box(g,x+.5,cursor+23,cw-1,112,10,i?'#203949':'#3a3432',i?'#79adbd':'#bd965a');
            buildSketch(g,x+8,cursor+30,cw-16,55,row.unit,choice.id,i?'cool':'warm',row.icon);
            label(choice.name,mid,cursor+103,i?'#cef4fc':'#ffe3b3',15,790,cw-12);
            label(choice.caption,mid,cursor+123,'#d2dfde',11,550,cw-12);
          });
          g.textAlign='left';
        } else if (row.buildLink) {
          box(g,left+.5,cursor+1,inner-1,h-2,9,'#282e45',row.possible?'#9881b7':'#635d81');
          iconAt(g,row.icon,left+24,cursor+26,30);
          label(row.title,left+48,cursor+20,'#eee0ff',13,760,inner-136);
          g.textAlign='right';
          label(row.possible?'阵容可凑齐':'需调整搭配',right-10,cursor+20,row.possible?'#b5f3d9':'#c1b9cc',11,650,82);
          g.textAlign='left';
          details.forEach((line,i)=>label(line,left+48,cursor+38+i*16,'#e3d6f2',12,680,inner-60));
          values.forEach((line,i)=>label(line,left+48,cursor+38+(details.length+i)*16,'#b9cbd9',12,500,inner-60));
        } else if (row.damage) {
          const labelColor=row.mvp?'#ffe4a5':'#d0e6e7', barW=inner-55;
          if(row.icon) iconAt(g,row.icon,left+13,cursor+19,22);
          label(row.title,left+29,cursor+16,labelColor,13,700,inner-140);
          if(row.mvp) label('MVP',left+inner*.45,cursor+16,'#f4c47e',10,750,31);
          g.textAlign='right';
          label(String(row.amount)+' · '+Math.round(row.fraction*100)+'%',right-7,cursor+16,labelColor,12,600,90);
          g.textAlign='left';
          box(g,left+29,cursor+24,barW,7,3,'#203542');
          box(g,left+29,cursor+24,Math.max(3,barW*row.fraction),7,3,row.mvp?'#e6b95d':'#76b8c5');
        } else if (row.caption) {
          g.textAlign='center';
          label(row.title,width/2,cy+4,row.link ? '#b4caca' : '#93a9ab',12,400,inner);
          g.textAlign='left';
          register(row,left,cursor,inner,h);
        } else if (row.unlock) {
          box(g,left+.5,cursor+1,inner-1,h-2,10,gradient(g,cursor,h,'#4b4029','#272e30'),'#b28c4e');
          g.textAlign='center';
          label(row.unlock,width/2,cursor+23,gold,13,600,inner-18);
          g.save();
          g.shadowColor='#fcb95c'; g.shadowBlur=16;
          box(g,width/2-39,cursor+34,78,78,39,gradient(g,cursor+34,78,'#66502e','#24313b'),'#e7c27d');
          g.restore();
          iconAt(g,row.icon,width/2,cursor+73,72);
          label(row.title,width/2,cursor+139,'#ffebbc',20,750,inner-18);
          label(row.detail,width/2,cursor+161,'#e0ded2',13,400,inner-12);
          if (row.status) label(row.status,width/2,cursor+182,'#b4cec4',12,500,inner-14);
          g.textAlign='left';
        } else if (row.recruitShare) {
          sharePill(row,width/2-51,cy-21,102);
          register(row,width/2-55,cursor,110,h);
        } else if (row.unopened) {
          supplyLandscape(g,left,cursor,inner,h,true);
        } else if (row.stage) {
          if (row.fx) {
            if (!row.fx.ids.length) drawRecruitReveal(g,row.fx,left,cursor,inner,h,performance.now());
            animation=requestAnimationFrame(paint);
          } else {
            const legendary=ITEM_RARITY[row.icon]==='legendary';
            const radius=legendary ? 39 : 30;
            g.save();
            g.shadowColor=legendary ? '#ff9a24' : '#eeb450';
            g.shadowBlur=legendary ? 26 : 14;
            box(g,width/2-radius,cy-radius,2*radius,2*radius,radius,sigil(row,cy-radius,2*radius,'#3b3626'),'#edbf66');
            g.restore();
            iconAt(g,row.icon,width/2,cy,radius*2,row.category);
          }
          register(row,left,cursor,inner,h);
        } else if (row.section || row.note) {
          if (row.pity) {
            const trackW=inner*.74;
            box(g,width/2-trackW/2,cursor+25,trackW,5,2.5,'#0f2024','#3b5656');
            if (row.progress>0) box(g,width/2-trackW/2,cursor+25,trackW*row.progress,5,2.5,gold);
          }
          const center = result || row.center || supply && (row.section || row.pity);
          if (center) g.textAlign='center';
          titles.forEach((line,i)=>label(line,center ? width/2 : left,cursor+16+i*19,
            row.section ? gold : muted,row.section ? 14 : 13,row.section ? 650 : 400,inner));
          g.textAlign='left';
        } else if (row.summary) {
          box(g,left,cursor+1,inner,51,8,'#11262c','#425346');
          g.textAlign='center';
          const statWidth=inner/row.stats.length;
          row.stats.forEach(([name,value],i)=>{
            const mx=left+(i+.5)*statWidth;
            if (i) { g.fillStyle='#425658';g.fillRect(left+i*statWidth,cursor+11,1,30); }
            label(name,mx,cursor+20,muted,12,450,statWidth-6);
            label(String(value),mx,cursor+41,ink,17,700,statWidth-16);
          });
          if(row.rewards?.length){
            const gap=7,rw=(inner-gap*(row.rewards.length-1))/row.rewards.length, ry=cursor+59;
            const height=row.rewards.some(r=>r.bonus)?49:34;
            row.rewards.forEach(({currency,title,value,bonus},i)=>{
              const x=left+i*(rw+gap), ticket=currency==='ticket';
              box(g,x,ry,rw,height,9,ticket?ticketPaint.dark:coinPaint.dark,ticket?ticketPaint.edge:coinPaint.edge);
              const draw=ticket?recruitTicketAt:coinAt;
              const mid=bonus?17:height/2;
              draw(g,x+17,ry+mid,22);
              g.textAlign='left';
              label(title,x+32,ry+mid+5,ticket?ticketPaint.ink:coinPaint.ink,12,650,rw-65);
              g.textAlign='right';
              label('+'+value,x+rw-9,ry+mid+6,ticket?ticketPaint.bright:coinPaint.bright,17,780,rw-57);
              if(bonus){
                g.textAlign='left';
                label(bonus,x+11,ry+40,coinPaint.ink,11,560,rw-20);
              }
            });
          }
          if (row.detail) {
            g.textAlign='center';
            label(row.detail,width/2,cursor+(row.rewards?.length?113:72),gold,12,550,inner);
          }
          g.textAlign='left';
        } else if (row.image) {
          const iw=Math.min(inner,(h-8)*row.image.naturalWidth/row.image.naturalHeight);
          g.drawImage(row.image,width/2-iw/2,cursor+4,iw,h-8);
        } else if (row.price != null) {
          shopOffer(row,details,left,cursor,inner,h);
        } else if (row.gear) {
          if(pack && row.focus && row.icon==='spike_barricade' && !loadAt)
            cargoStart={id:row.icon,x:left+30,y:cy};
          const tx = left+60;
          const outline = edge(row);
          const pressed = gesture?.target === row.run && !gesture?.drag;
          box(g,left+.5,cursor+1,inner-1,h-2,8,pressed ? '#405655' :
            row.located ? '#294e55' : fill(row),row.located?'#b9efdc':row.focus || row.selected ? gold : '#3c5659');
          if(row.located) box(g,left+2,cursor+8,3,h-16,1.5,'#b9efdc');
          const iw = 42;
          box(g,left+9,cy-22,iw,44,6,sigil(row,cy-22,44,'#10232b'),outline);
          iconAt(g,row.icon,left+30,cy-(row.tag ? 5 : 0),37,row.category);
          if (row.tag) {
            g.textAlign='center';
            label(row.tag,left+30,cy+18,'#b6cccc',10,500,39);
            g.textAlign='left';
          }
          const amount = row.status;
          type(12,600);
          const badgeW = amount && !longStatus ? Math.min(86,g.measureText(amount).width+18) : 0;
          const titleW = Math.max(30,inner-72-badgeW-(row.info?43:0));
          label(row.title,tx,cursor+22,row.disabled ? muted : ink,15,650,titleW);
          if (badgeW) {
            const bx=right-9-badgeW-(row.info?44:0);
            box(g,bx,cursor+6,badgeW,22,6,row.disabled ? '#26353b' : '#3c3729',row.disabled ? '#425156' : '#826236');
            label(amount,bx+9,cursor+21,row.disabled ? muted : gold,12,600,badgeW-14);
          }
          let baseline=cursor+40;
          for (const line of details) { label(line,tx,baseline,muted,12,400,inner-70); baseline+=17; }
          for (const line of values) { label(line,tx,baseline,'#d7be8c',11,450,inner-70); baseline+=16; }
          if (longStatus) label(row.status,tx,baseline,gold,12,600,inner-70);
          glint(row,left,cursor,inner,h);
          if (row.info) {
            const bx=right-44, by=cursor+5, bw=39, bh=25;
            const cx=bx+bw/2, my=by+bh/2;
            box(g,bx,by,bw,bh,7,row.info.highlight?'#493b21':'#193a42',row.info.highlight?'#e5ba6a':'#50948f');
            type(12,650);
            g.textAlign='center';
            const m=g.measureText(row.info.title);
            const dx=((m.actualBoundingBoxLeft||0)-(m.actualBoundingBoxRight||0))/2;
            const dy=m.actualBoundingBoxAscent>0?(m.actualBoundingBoxAscent-(m.actualBoundingBoxDescent||0))/2:4;
            g.fillStyle=row.info.highlight?'#ffe6a6':'#c7e9df';
            g.fillText(row.info.title,cx+dx,my+dy,bw-8);
            g.textAlign='left';
            const hx=cx-23, hy=my-19.5;
            if(model.guide&&row.info.focus) focusArea(hx,hy,46,39);
            register(row.info,hx,hy,46,39);
          }
          register(row,left,cursor,inner,h);
        } else {
          const quiet = !row.run && !row.icon;
          if (!quiet) box(g,left+.5,cursor+1,inner-1,h-2,8,fill(row),edge(row));
          if (row.toggle !== undefined) {
            const sx=right-62;
            box(g,sx,cy-12,48,24,12,row.toggle ? '#42857c' : '#56646b');
            g.fillStyle=row.toggle ? '#f8dfaa' : '#bbc5c8';
            g.beginPath(); g.arc(sx+(row.toggle ? 36 : 12),cy,9,0,Math.PI*2); g.fill();
          }
          let tx=left+10;
          if (row.icon || row.wolf) {
            if(row.wolf) wolfAt(g,row.wolf,left+29,cy,33);
            else iconAt(g,row.icon,left+30,cy,44,row.category);
            tx+=50;
          }
          let baseline=cursor+(!details.length && !row.status && titles.length===1 ? h/2+5 : 23);
          for (const line of titles) { label(line,tx,baseline,row.disabled ? muted : ink,15,650,right-tx-9); baseline+=21; }
          for (const line of details) { label(line,tx,baseline-3,muted,12,400,right-tx-9); baseline+=17; }
          if (row.status) label(row.status,tx,baseline-1,row.disabled ? muted : gold,12,650,right-tx-8);
          register(row,left,cursor,inner,h);
        }
      }
      cursor+=h+7;
    });
    g.restore();
    if (limit > 0 && clipBottom > clipTop) {
      const track = clipBottom - clipTop, thumb = Math.min(track, Math.max(12, track * track / listHeight));
      box(g, x + w - 9, clipTop + (track - thumb) * offset / limit, 3, thumb, 1.5, '#869894');
    }

    const end = y+panelH;
    drawRows.forEach((row,i)=>{
      const rowY=end-footer+i*(drawHeight+8);
      drawActionRow(row,left,rowY,inner,drawHeight);
      if (row.pulls && model.guide?.target==='recruit-pulls') focusArea(left,rowY,inner,drawHeight);
    });
    if (map) {
      if (actions.length === 1) {
        button(actions[0],left,end-footer+2,inner,42,'primary');
      } else if (actions.length === 3) {
        const ay = end-footer+2;
        button(actions[0],left,ay,44,42,'step','‹');
        button(actions[1],left+51,ay,inner-102,42,'primary');
        button(actions[2],right-44,ay,44,42,'step','›');
      }
      if (model.navigation) strip(model.navigation,left,end-50,inner,37);
    } else if (camp) {
      campControls(actions,withdraw,left,end-footer+2,inner);
    } else if (!backInHeader) {
      const bw=(inner-(actions.length-1)*7)/Math.max(1,actions.length);
      actions.forEach((a,i)=>{
        const kind = a.primary && !pack && !supply ? shop ? 'fire' : 'primary' : 'normal';
        button(a,left+i*(bw+7),end-53,bw,40,kind);
      });
    }
    if (model.guide) paintGuide(model.guide);
    const legendary=model.rows?.find(row=>row.fx?.ids?.length);
    if(legendary){
      g.fillStyle='rgba(9,14,21,.91)';g.fillRect(0,0,width,height);
      drawRecruitReveal(g,legendary.fx,0,0,width,height,performance.now());
      hits=[];clipTop=0;clipBottom=height;register(legendary,0,0,width,height);
      label('轻点跳过',width/2-26,height-bottom-24,'#ffe9b5',12,580,100);
      if(animation===null)animation=requestAnimationFrame(paint);
    }

    if(wagon && camp) {
      for(const item of flights) drawDelivery(item);
    } else if(wagon && pack && loadAt && cargoStart && typeof requestAnimationFrame==='function'){
      const k=Math.max(0,(performance.now()-loadAt)/620);
      if(k<1){
        const t=k*k*(3-2*k), arc=Math.sin(k*Math.PI);
        const cx=cargoStart.x+(wagon.x-cargoStart.x)*t, cy=cargoStart.y+(wagon.y-cargoStart.y)*t-24*arc;
        g.save();
        g.globalAlpha=Math.min(1,(1-k)*5);
        g.shadowColor='#ffe2a1';g.shadowBlur=12;
        iconAt(g,cargoStart.id,cx,cy,43+10*arc);
        g.restore();
        if(animation===null) animation=requestAnimationFrame(paint);
      }
    }
    onPaint();
  }
  const hit = (x,y) => hits.find(b => x >= b.x && x < b.right && y >= b.y && y < b.bottom);
  return {
    get showcaseRect() { return showcaseRect; },
    get dockTop() { return dockTop; },
    get model() { return model; },
    get scrollOffset() { return offset; },
    show(next) {
      scrollVelocity=0;
      if(!next?.showcase?.campDelivery || !model?.showcase?.campDelivery) campDeliveryStart=null;
      syncArrivals(next);
      if(next?.page!=='pack') {loadAt=0;cargoStart=null;}
      if(next?.page!=='pack' && next?.page!=='supply') unlockAt=null;
      else if(next.rows.some(r=>r.unlocked) && (unlockAt===null || model?.page!==next.page || model?.guide && !next.guide ||
        next.rows.some(r=>r.unlocked && !model?.rows?.some(old=>old.unlocked && old.icon===r.icon)))) {
        unlockAt=performance.now();
      }
      locatePending=Boolean(next?.locate && (model?.locate!==next.locate || model?.key!==next.key));
      if(next?.page==='pack' && next.guide?.target==='reserve-bp' && cargoStart && !loadAt)
        loadAt=performance.now();
      reveal = next?.guide && next.guide.text !== model?.guide?.text || next?.rows?.some(r => r.fx || r.focus && r.note);
      const samePanel=model?.key===next?.key;
      bottomPending=Boolean(samePanel && next?.revealBottom && !model?.revealBottom);
      if (!samePanel) offset=Number.isFinite(next?.initialOffset)?Math.max(0,next.initialOffset):0;
      gesture = null;
      model = next;
      paint();
    },
    resize(next) {
      scrollVelocity=0;
      view = next;
      const w = Math.max(1, Math.round(next.width * next.ratio)), h = Math.max(1, Math.round(next.height * next.ratio));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      gesture = null;
      paint();
    },
    down(id, x, y, at) {
      if (!model || gesture) return;
      const list=!model.follow && !model.guide && y >= clipTop && y < clipBottom;
      // Touching a moving list stops it; the same tap can't buy or upgrade a passing row.
      const stopOnly=list && scrollVelocity!==0;
      scrollVelocity=0;
      gesture = { id, x, y, offset, target: stopOnly?null:hit(x, y)?.run, drag: false, list };
      if(list && limit && typeof requestAnimationFrame==='function')
        gesture.samples=[{y,at:at ?? performance.now()}];
      if (gesture.target) paint();
    },
    move(id, x, y, at) {
      if (gesture?.id !== id) return;
      if (!gesture.drag && Math.hypot(x - gesture.x, y - gesture.y) > 7) {
        gesture.drag = true;
        if (gesture.target && !(gesture.list && limit)) paint();
      }
      if (gesture.drag && gesture.samples) dragList(y,at ?? performance.now());
      else if (gesture.drag && gesture.list && limit) { offset = gesture.offset + gesture.y - y; paint(); }
    },
    up(id, x, y, at) {
      if (gesture?.id !== id) return;
      const { target, drag, x: startX, y: startY } = gesture;
      if(drag && gesture.samples) releaseList(at ?? performance.now());
      gesture = null;
      if (target) paint();
      if (!drag && target && Math.hypot(x - startX, y - startY) <= 7 && hit(x,y)?.run === target) target();
    },
    cancelPointer(id) { if(gesture?.id===id) this.cancel(); },
    cancel() { if (gesture || scrollVelocity) { scrollVelocity=0; gesture = null; paint(); } },
    scroll(dy) { if (!model?.guide && limit) { scrollVelocity=0; offset += dy; paint(); } },
  };
}
