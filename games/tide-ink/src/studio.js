let done=false, counted=false, completed=0, eraser=false, panel=false, exporting=false
let history=[], eraseFrom, dirty=false, selection='process', photo='', photoSketch='', sketchCache=null, sketchPaths=null, guideName='', writing=false
let adjustingGuide=false, guideTx=0, guideTy=0, guideScale=1, guidePtrs=new Map(), guidePinch=null
let toastTimer, draftAction=null
function applyGuideTransform() {
  $('#guide').style.transform=`translate(${guideTx}px,${guideTy}px) scale(${guideScale})`
}
function resetGuideTransform() {
  guideTx=0; guideTy=0; guideScale=1
  applyGuideTransform()
}
function setAdjustingGuide(active) {
  adjustingGuide=active
  stage.classList.toggle('adjusting',active)
  $('#moveGuide')?.setAttribute('aria-pressed',String(active))
  if($('#moveGuide')) $('#moveGuide').textContent=active?'完成调整':'调位置'
  if(!active) {guidePtrs.clear();guidePinch=null}
}
function toast(message) {
  $('#toast').textContent=message
  $('#toast').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3200)
}
function controls() {
  $('#begin').hidden=!demo
  $('#tools').hidden=demo || done
  $('#hint').hidden=demo || !!strokes.length || !!guideName
  $('#dock').hidden=demo || done
  $('#undo').disabled=!history.length
  $('#clear').disabled=!strokes.length
  $('#finish').disabled=demo || !strokes.length || pointer!==null
  $('#guide').hidden=done || !guideName
  $('#pen').setAttribute('aria-pressed',String(!eraser))
  $('#erase').setAttribute('aria-pressed',String(eraser))
}
function setTool(active) {
  eraser=active
  wake()
  controls()
}
function remember(list=strokes) {
  discardReturnCopy()
  history.push({lines:list.slice(),spacing,fish:school.map(f=>({...f}))})
  if(history.length>48) history.shift()
}
function position(e) {
  const r=canvas.getBoundingClientRect()
  return [W*(e.clientX-r.left)/r.width,H*(e.clientY-r.top)/r.height,0,performance.now()]
}
function eraseTo(point) {
  const before=strokes
  const changes=new Map()
  const after=cut(before,eraseFrom,point,changes)
  eraseFrom=point
  $('#cursor').hidden=false
  $('#cursor').style.left=point[0]/W*100+'%'
  $('#cursor').style.top=point[1]/H*100+'%'
  if(after.length>cap || (after.length===before.length && after.every((s,i)=>s===before[i]))) return
  if(!dirty) remember()
  dirty=true
  strokes=after
  trimSchool(changes)
  controls()
}
function append(e) {
  if(pointer!==e.pointerId) return
  const b=position(e)
  markDrawing()
  if(eraser) return eraseTo(b)
  const s=last(strokes), a=last(s.points), dist=gap(a,b)
  if(dist<1.5 || b[0]<0 || b[0]>W || b[1]<0 || b[1]>H) return
  tideAudio.stroke(1000*dist/Math.max(5,e.timeStamp-lastMove))
  lastMove=e.timeStamp
  s.points.push(b)
  s.distance+=dist
  feed(a,b,s)
  limitSchool()
}
stage.addEventListener('pointerdown',e=>{
  if(e.target!==canvas && !stage.classList.contains('view')) wake()
})
function fullScreen(active) {
  stage.classList.toggle('immersive',active)
  $('#full').setAttribute('aria-label',active?'退出全屏':'全屏创作')
  $('#full path').setAttribute('d',active?'M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6')
}
$('#full').onclick=()=>{endStroke();fullScreen(!stage.classList.contains('immersive'))}
canvas.onpointerdown=e=>{
  if(e.button!==0 || exporting || panel || writing) return
  if(adjustingGuide && !done && !demo) {
    guidePtrs.set(e.pointerId,{x:e.clientX,y:e.clientY})
    try {canvas.setPointerCapture(e.pointerId)} catch(_) {}
    if(guidePtrs.size===2) {
      const [a,b]=[...guidePtrs.values()]
      guidePinch={dist:Math.hypot(b.x-a.x,b.y-a.y)||1,scale:guideScale}
    }
    return
  }
  if(pointer!==null) {
    if(!e.isPrimary) return
    endStroke()
  }
  if(done) {
    if(replayEnd) {tideAudio.cancel();populate();showResult()}
    else stage.classList.toggle('view')
    return
  }
  if(demo) return startDrawing()
  beginStroke(e)
}
function beginStroke(e) {
  hideFloatBars()
  $('#diagnostic').hidden=true
  if(strokes.length>=cap && !eraser) return toast('画布已满，可以擦除或完成作品')
  if(!strokes.length && !eraser) openingFish=free.map(({x,y,a,size,shade,p})=>({x,y,a,size,shade,p}))
  markDrawing()
  releaseAt=Infinity
  pointer=e.pointerId
  try {canvas.setPointerCapture(pointer)} catch(_) {}
  lastMove=e.timeStamp
  const point=position(e)
  if(eraser) {dirty=false;eraseFrom=point;eraseTo(point);controls();return}
  tideAudio.start()
  tideAudio.drop()
  tideAudio.stroke(100)
  remember()
  const s={points:[point],distance:0,nib,next:spacing*density({nib}),step:spacing*density({nib})}
  strokes.push(s)
  seed(s)
  limitSchool()
  controls()
}
canvas.onpointermove=e=>{
  if(adjustingGuide && guidePtrs.has(e.pointerId)) {
    const prev=guidePtrs.get(e.pointerId)
    guidePtrs.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(guidePtrs.size===1) {
      guideTx+=e.clientX-prev.x
      guideTy+=e.clientY-prev.y
    } else if(guidePtrs.size===2 && guidePinch) {
      const [a,b]=[...guidePtrs.values()]
      const dist=Math.hypot(b.x-a.x,b.y-a.y)||1
      guideScale=Math.max(.35,Math.min(3,guidePinch.scale*dist/guidePinch.dist))
    }
    applyGuideTransform()
    return
  }
  append(e)
}
canvas.addEventListener('wheel',e=>{
  if(!adjustingGuide) return
  e.preventDefault()
  guideScale=Math.max(.35,Math.min(3,guideScale*(e.deltaY<0?1.08:.92)))
  applyGuideTransform()
},{passive:false})
function endStroke() {
  if(pointer===null) return
  pointer=null
  $('#cursor').hidden=true
  routes=connect(strokes)
  tideAudio.stop()
  if(!eraser) tideAudio.lift()
  wake()
  controls()
}
function finish(e) {
  if(guidePtrs.has(e.pointerId)) {
    guidePtrs.delete(e.pointerId)
    if(guidePtrs.size<2) guidePinch=null
    return
  }
  if(e.pointerId!==pointer) return
  endStroke()
}
canvas.onpointerup=e=>{append(e);finish(e)}
canvas.onlostpointercapture=canvas.onpointercancel=finish
window.addEventListener('blur',endStroke)
document.addEventListener('visibilitychange',()=>{if(document.hidden) endStroke()})
$('#pen').onclick=()=>{if(eraser) {setTool(false);if($('#nibBar').hidden) toggleNibBar()} else toggleNibBar()}
$('#erase').onclick=()=>{hideNibBar();setTool(true)}
$('#tone').onclick=()=>{hideNibBar();pickStyle()}
$('#resultStyle').onclick=()=>pickStyle()
$('#undo').onclick=()=>{
  if(!history.length) return
  discardReturnCopy()
  undoStroke(history.pop())
  controls()
  wake()
}
function startDrawing() {
  if(!demo) return
  tideAudio.start()
  const heartFish=school.filter(f=>Number.isFinite(f.px))
  blank()
  scatter(heartFish)
}
$('#begin').onclick=startDrawing
function blank() {
  demo=false
  strokes=[]
  setTool(false)
  populate()
}
$('#clear').onclick=()=>{
  if(!demo) remember()
  blank()
}
let askAfterReplay=false
function showResult() {
  if(askAfterReplay) {
    askAfterReplay=false
    if(!gift) invite()
  }
  stage.classList.remove('view')
  $('#result').hidden=false
}
function playback(mode) {
  selection=mode
  $('#result').hidden=true
  stage.classList.add('view')
  populate(mode)
  if(mode==='final') showResult()
  else tideAudio.replay(replaySounds)
}
$('#finish').onclick=()=>{
  if(!strokes.length || demo || done || pointer!==null) return
  setAdjustingGuide(false)
  hideFloatBars()
  recordDrawing(!counted)
  if(!counted) {completed++;counted=true}
  done=true
  playback('process')
}
$('#editBack').onclick=()=>{
  done=false
  $('#result').hidden=true
  stage.classList.remove('view')
  populate('still')
  wake()
  controls()
}
function newWork() {
  discardReturnCopy()
  done=counted=false
  history=[]
  clearGuide()
  $('#result').hidden=true
  blank()
}
$('#back').onclick=()=>{$('#follow').hidden=true}
$('#new').onclick=newWork
document.onkeydown=e=>{
  if(e.key==='Escape') {
    if(!$('#like').hidden) $('#skipLike').click()
    else if(!$('#poll').hidden) closePoll()
    else if(!$('#follow').hidden) $('#back').click()
    else if(panel) closePanel()
    else if(stage.classList.contains('immersive')) fullScreen(false)
    else if(!replayEnd) wake()
  }
}
for(const name of ['contextmenu','selectstart','gesturestart','touchstart','touchmove'])
  canvas.addEventListener(name,e=>e.preventDefault(),{passive:false})

function closePanel() {
  $('#panel').hidden=true
  $('#panel').className=''
  panel=false
  wake()
}
function openPanel(title,desc,label,action,words) {
  hideFloatBars()
  panel=true
  $('#panel').hidden=false
  $('#subject').textContent=title
  $('#desc').textContent=desc
  $('#words').hidden=words===undefined
  $('#words').value=words||''
  $('#options').textContent=''
  $('#accept').hidden=!label
  $('#accept').textContent=label||''
  draftAction=action
}
function option(text,fn) {
  const btn=document.createElement('button')
  btn.textContent=text
  btn.onclick=fn
  $('#options').appendChild(btn)
  return btn
}
$('#accept').onclick=()=>{
  const value=$('#words').value.trim()
  if(!$('#words').hidden && !value) return toast('请先写点内容')
  closePanel()
  draftAction(value)
}
$('#close').onclick=closePanel
$('#panel').onclick=e=>{if(e.target===$('#panel')) closePanel()}
function feedback(title,choices) {
  openPanel(title,'将前往公开评论区，草稿可以修改或取消。','去评论区',text=>postComment(text,false),'')
  $('#words').placeholder='也可以自己写…'
  for(const text of choices) option(text,()=>{$('#words').value=text})
}
$('#wish').onclick=()=>feedback('我要许愿',['想用萤火虫写字','想在星空下写字','想要更多种类的小鱼'])
$('#issue').onclick=()=>feedback('我要吐槽',['画起来有点卡','操作不太方便','保存或分享遇到了问题'])

const patterns={
  '爱心':'M150 91C75 4-26 122 150 231C326 122 225 4 150 91Z',
  '小鲸鱼':'M43 167Q48 80 136 111Q202 131 238 155Q234 114 264 89Q278 130 254 161Q281 162 291 190Q257 197 240 176Q155 249 60 186Q40 173 43 167 M115 176Q141 220 160 177 M58 168Q74 178 86 165 M87 143a4 4 0 1 1-8 0a4 4 0 1 1 8 0 M136 91Q141 44 105 60 M136 91Q170 40 183 69',
  '星星':'M150 29L182 110L269 114L201 170L225 254L150 206L75 254L99 170L31 114L118 110Z',
  '小猫':'M54 108L54 42L109 79Q150 65 191 79L246 42L246 108C302 287-2 287 54 108Z M91 146Q104 129 117 146 M183 146Q196 129 209 146 M125 174Q137 185 150 168Q163 185 175 174 M14 152L72 161 M16 188L73 181 M228 161L286 152 M227 181L284 188'
}
function clearGuide() {
  setAdjustingGuide(false)
  guideName=''
  resetGuideTransform()
  $('#guide').hidden=true
  $('#guide').removeAttribute('src')
  if($('#patternBar')) $('#patternBar').hidden=true
  if($('#photoBar')) $('#photoBar').hidden=true
  $('#patternBtn')?.setAttribute('aria-pressed','false')
  $('#photoBtn')?.setAttribute('aria-pressed','false')
  controls()
}
function preparePhotoSketch(img) {
  const scale=Math.min(1,420/Math.max(img.width,img.height))
  const w=Math.max(8,Math.round(img.width*scale)), h=Math.max(8,Math.round(img.height*scale)), n=w*h
  const tile=document.createElement('canvas')
  tile.width=w; tile.height=h
  const ctx=tile.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(img,0,0,w,h)
  const rgba=ctx.getImageData(0,0,w,h).data
  const r=new Float32Array(n), g=new Float32Array(n), b=new Float32Array(n), lum=new Float32Array(n)
  for(let i=0;i<n;i++) {
    const k=i*4
    r[i]=rgba[k]/255; g[i]=rgba[k+1]/255; b[i]=rgba[k+2]/255
    lum[i]=.299*r[i]+.587*g[i]+.114*b[i]
  }
  function blur(src,sigma) {
    const rad=Math.max(1,Math.ceil(sigma*2.5)), kernel=new Float32Array(rad*2+1), inv=1/(2*sigma*sigma)
    let ksum=0
    for(let i=-rad;i<=rad;i++) {const v=Math.exp(-i*i*inv);kernel[i+rad]=v;ksum+=v}
    for(let i=0;i<kernel.length;i++) kernel[i]/=ksum
    const tmp=new Float32Array(n), dst=new Float32Array(n)
    for(let y=0;y<h;y++) {
      const row=y*w
      for(let x=0;x<w;x++) {
        let s=0
        for(let k=-rad;k<=rad;k++) {const nx=x+k<0?0:x+k>=w?w-1:x+k;s+=src[row+nx]*kernel[k+rad]}
        tmp[row+x]=s
      }
    }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      let s=0
      for(let k=-rad;k<=rad;k++) {const ny=y+k<0?0:y+k>=h?h-1:y+k;s+=tmp[ny*w+x]*kernel[k+rad]}
      dst[y*w+x]=s
    }
    return dst
  }
  const gentleL=new Float32Array(n), sw=[]
  for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++) sw.push([dx,dy,Math.exp(-(dx*dx+dy*dy)/(2*2.2*2.2))])
  const inv2R=1/(2*.095*.095)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const idx=y*w+x, c=lum[idx]
    let sum=0, wsum=0
    for(let t=0;t<sw.length;t++) {
      const nx=x+sw[t][0], ny=y+sw[t][1]
      if(nx<0||nx>=w||ny<0||ny>=h) continue
      const v=lum[ny*w+nx], diff=v-c, wt=sw[t][2]*Math.exp(-diff*diff*inv2R)
      sum+=v*wt; wsum+=wt
    }
    gentleL[idx]=sum/wsum
  }
  const localMean=blur(gentleL,18), normL=new Float32Array(n)
  for(let i=0;i<n;i++) normL[i]=Math.min(1.5,gentleL[i]/(localMean[i]+.12))
  const g1=blur(normL,1.2), g2=blur(normL,3), xdogDiff=new Float32Array(n)
  for(let i=0;i<n;i++) xdogDiff[i]=g2[i]-g1[i]
  const sr=blur(r,1.8), sg=blur(g,1.8), sb=blur(b,1.8), mag=new Float32Array(n), dir=new Uint8Array(n)
  function sobel(ch,i) {
    const gx=-ch[i-w-1]+ch[i-w+1]-2*ch[i-1]+2*ch[i+1]-ch[i+w-1]+ch[i+w+1]
    const gy=-ch[i-w-1]-2*ch[i-w]-ch[i-w+1]+ch[i+w-1]+2*ch[i+w]+ch[i+w+1]
    return [gx,gy,Math.hypot(gx,gy)]
  }
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const i=y*w+x, gr=sobel(sr,i), gg=sobel(sg,i), gb=sobel(sb,i)
    let best=gr
    if(gg[2]>best[2]) best=gg
    if(gb[2]>best[2]) best=gb
    mag[i]=best[2]
    let angle=Math.atan2(best[1],best[0])*(180/Math.PI)
    if(angle<0) angle+=180
    dir[i]=angle<22.5||angle>=157.5?0:angle<67.5?1:angle<112.5?2:3
  }
  const nms=new Float32Array(n), nonZero=[]
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const i=y*w+x, m=mag[i]
    if(m<.03) continue
    const d=dir[i]
    const a=d===0?mag[i-1]:d===1?mag[i-w-1]:d===2?mag[i-w]:mag[i-w+1]
    const b2=d===0?mag[i+1]:d===1?mag[i+w+1]:d===2?mag[i+w]:mag[i+w-1]
    if(m>=a && m>=b2) {nms[i]=m;nonZero.push(m)}
  }
  nonZero.sort((a,b2)=>a-b2)
  sketchCache={w,h,xdogDiff,nms,nonZero}
}
function renderPhotoSketch(level=50) {
  if(!sketchCache) return ''
  const {w,h,xdogDiff,nms,nonZero}=sketchCache, n=w*h
  const t=Math.max(0,Math.min(1,level/100))
  // level 0 = ultra-minimal clean outlines, level 50 = balanced default, level 100 = rich detail
  const xThresh=.056-t*.036
  const pct=.88-t*.22
  const high=nonZero.length?nonZero[Math.floor(nonZero.length*pct)]:.25, low=high*.42
  const edge=new Uint8Array(n), queue=[]
  for(let i=0;i<n;i++) {
    if(nms[i]>=high) {edge[i]=2;queue.push(i)}
    else if(nms[i]>=low) edge[i]=1
  }
  while(queue.length) {
    const i=queue.pop(), x=i%w, y=(i-x)/w
    for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
      if(!dx&&!dy) continue
      const nx=x+dx, ny=y+dy
      if(nx<=0||nx>=w-1||ny<=0||ny>=h-1) continue
      const ni=ny*w+nx
      if(edge[ni]===1) {edge[ni]=2;queue.push(ni)}
    }
  }
  const merged=new Float32Array(n), mask=new Uint8Array(n)
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const i=y*w+x
    const xd=xdogDiff[i]>xThresh?Math.min(1,(xdogDiff[i]-xThresh)/.085):0
    let c=0
    if(edge[i]===2) c=.85
    else if(edge[i-1]===2||edge[i+1]===2||edge[i-w]===2||edge[i+w]===2) c=.45
    const v=Math.max(xd,c)
    merged[i]=v
    if(v>.14) mask[i]=1
  }
  const visited=new Uint8Array(n), kept=new Uint8Array(n)
  const minComp=Math.max(10,Math.round(Math.max(w,h)*(.085-t*.055)))
  for(let i=0;i<n;i++) {
    if(!mask[i]||visited[i]) continue
    const comp=[i]; visited[i]=1
    for(let head=0;head<comp.length;head++) {
      const cur=comp[head], x=cur%w, y=(cur-x)/w
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
        const nx=x+dx, ny=y+dy
        if(nx<0||nx>=w||ny<0||ny>=h) continue
        const ni=ny*w+nx
        if(mask[ni]&&!visited[ni]) {visited[ni]=1;comp.push(ni)}
      }
    }
    if(comp.length>=minComp) for(const p of comp) kept[p]=1
  }
  const skel=thinMask(kept,w,h)
  const paths=traceMask(skel,w,h,3)
  sketchPaths={w,h,paths}
  const tile=document.createElement('canvas')
  tile.width=w*2; tile.height=h*2
  const c2=tile.getContext('2d')
  c2.scale(2,2)
  c2.strokeStyle='rgba(255,255,255,.92)'
  c2.lineWidth=1.6
  c2.lineCap='round'
  c2.lineJoin='round'
  for(const pts of paths) {
    if(pts.length<2) continue
    c2.beginPath()
    c2.moveTo(pts[0][0],pts[0][1])
    for(let i=1;i<pts.length;i++) c2.lineTo(pts[i][0],pts[i][1])
    c2.stroke()
  }
  photoSketch=tile.toDataURL('image/png')
  return photoSketch
}
function thinMask(mask,w,h) {
  const img=new Uint8Array(mask), toZero=[]
  let changed=true, iter=0
  while(changed && iter++<26) {
    changed=false
    for(let step=0;step<2;step++) {
      toZero.length=0
      for(let y=1;y<h-1;y++) {
        const row=y*w
        for(let x=1;x<w-1;x++) {
          const i=row+x
          if(!img[i]) continue
          const p2=img[i-w],p3=img[i-w+1],p4=img[i+1],p5=img[i+w+1],p6=img[i+w],p7=img[i+w-1],p8=img[i-1],p9=img[i-w-1]
          const B=p2+p3+p4+p5+p6+p7+p8+p9
          if(B<2||B>6) continue
          const A=(p2===0&&p3===1)+(p3===0&&p4===1)+(p4===0&&p5===1)+(p5===0&&p6===1)+(p6===0&&p7===1)+(p7===0&&p8===1)+(p8===0&&p9===1)+(p9===0&&p2===1)
          if(A!==1) continue
          if(step===0?(p2*p4*p6===0&&p4*p6*p8===0):(p2*p4*p8===0&&p2*p6*p8===0)) toZero.push(i)
        }
      }
      if(toZero.length) {changed=true;for(const idx of toZero) img[idx]=0}
    }
  }
  return img
}
function traceMask(skel,w,h,minLen=4) {
  const n=w*h, dirs=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]], deg=new Uint8Array(n)
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const i=y*w+x; if(!skel[i]) continue
    let c=0; for(const [dx,dy] of dirs) if(skel[(y+dy)*w+(x+dx)]) c++
    deg[i]=c
  }
  const visited=new Uint8Array(n), paths=[]
  function walk(start) {
    const pts=[]; let cur=start
    while(cur!==-1) {
      visited[cur]=1; const cx=cur%w, cy=(cur-cx)/w; pts.push([cx,cy])
      let next=-1, best=-1e9
      const prev=pts.length>=2?pts[pts.length-2]:null
      for(const [dx,dy] of dirs) {
        const nx=cx+dx, ny=cy+dy
        if(nx<=0||nx>=w-1||ny<=0||ny>=h-1) continue
        const ni=ny*w+nx; if(!skel[ni]||visited[ni]) continue
        let sc=(dx===0||dy===0)?.2:0
        if(prev) {const vx=cx-prev[0], vy=cy-prev[1]; sc+=(vx*dx+vy*dy)/(Math.hypot(vx,vy)*Math.hypot(dx,dy)+1e-6)*2}
        if(sc>best) {best=sc;next=ni}
      }
      cur=next
    }
    return pts
  }
  for(let i=0;i<n;i++) if(skel[i]&&!visited[i]&&deg[i]===1) {const p=walk(i);if(p.length>=minLen) paths.push(p)}
  for(let i=0;i<n;i++) if(skel[i]&&!visited[i]) {const p=walk(i);if(p.length>=minLen) paths.push(p)}
  return paths
}
function guideBoxInCanvas(sw,sh) {
  const cr=canvas.getBoundingClientRect(), gEl=$('#guide')
  if(!gEl.hidden && cr.width>0 && cr.height>0) {
    const gr=gEl.getBoundingClientRect()
    const fit=Math.min(gr.width/sw,gr.height/sh)
    const rw=sw*fit, rh=sh*fit
    const rx=gr.left+(gr.width-rw)/2, ry=gr.top+(gr.height-rh)/2
    return {
      ox:(rx-cr.left)/cr.width*W,
      oy:(ry-cr.top)/cr.height*H,
      sx:(rw/cr.width*W)/sw,
      sy:(rh/cr.height*H)/sh
    }
  }
  const boxW=W*.82, boxH=H*.60, sc=Math.min(boxW/sw,boxH/sh)
  return {ox:(W-sw*sc)/2,oy:H*.18+(boxH-sh*sc)/2,sx:sc,sy:sc}
}
function autoDrawPaths(rawPaths,sw,sh,chosenNib,alignGuide=false) {
  if(!rawPaths.length) return toast('当前线稿过少，可以调高简繁再试')
  setAdjustingGuide(false)
  hideFloatBars()
  if(demo) blank()
  remember()
  if(!strokes.length) openingFish=free.map(({x,y,a,size,shade,p})=>({x,y,a,size,shade,p}))
  const box=alignGuide?guideBoxInCanvas(sw,sh):(()=>{
    const boxW=W*.82, boxH=H*.60, sc=Math.min(boxW/sw,boxH/sh)
    return {ox:(W-sw*sc)/2,oy:H*.18+(boxH-sh*sc)/2,sx:sc,sy:sc}
  })()
  let ms=performance.now()
  function resample(pts,step) {
    const out=[pts[0]]; let acc=0
    for(let i=1;i<pts.length;i++) {
      const [x0,y0]=pts[i-1], [x1,y1]=pts[i], d=Math.hypot(x1-x0,y1-y0)
      if(d<.01) continue
      let dist=step-acc
      while(dist<=d) {const u=dist/d;out.push([x0+(x1-x0)*u,y0+(y1-y0)*u]);dist+=step}
      acc=d-(dist-step)
    }
    const end=pts[pts.length-1]
    if(Math.hypot(end[0]-out[out.length-1][0],end[1]-out[out.length-1][1])>1) out.push(end)
    return out
  }
  const built=[]
  for(const raw of rawPaths) {
    if(strokes.length+built.length>=cap) break
    const mapped=resample(raw.map(([x,y])=>[box.ox+x*box.sx,box.oy+y*box.sy]),4)
    if(mapped.length<2) continue
    const pts=mapped.map(([x,y],idx)=>[x,y,0,ms+idx*12])
    ms+=pts.length*12+35
    built.push({...makeStroke(pts),nib:chosenNib})
  }
  strokes=strokes.concat(built)
  setTool(false)
  tideAudio.start()
  populate('process')
  tideAudio.replay(replaySounds)
  wake()
}
function autoDrawPattern(name) {
  const d=patterns[name]
  if(!d) return
  const parts=d.trim().split(/(?=M)/).filter(Boolean), raw=[]
  for(const seg of parts) {
    const p=document.createElementNS('http://www.w3.org/2000/svg','path')
    p.setAttribute('d',seg)
    const len=p.getTotalLength(), steps=Math.max(4,Math.ceil(len/4)), pts=[]
    for(let i=0;i<=steps;i++) {const pt=p.getPointAtLength(len*i/steps);pts.push([pt.x,pt.y])}
    raw.push(pts)
  }
  autoDrawPaths(raw,300,300,nib,true)
}
function autoDrawText(text) {
  const chars=Array.from(text.trim()).slice(0,4)
  if(!chars.length) return
  const w=260, h=420, c=document.createElement('canvas')
  c.width=w; c.height=h
  const g=c.getContext('2d')
  g.fillStyle='#000'; g.fillRect(0,0,w,h)
  g.fillStyle='#fff'; g.textAlign='center'; g.textBaseline='middle'
  const size=chars.length<=2?150:Math.max(76,Math.floor(335/chars.length))
  g.font='bold '+size+'px "KaiTi","STKaiti","PingFang SC","Microsoft YaHei",serif'
  const gap=size*1.12, startY=h/2-((chars.length-1)*gap)/2
  chars.forEach((ch,i)=>g.fillText(ch,w/2,startY+i*gap))
  const data=g.getImageData(0,0,w,h).data, mask=new Uint8Array(w*h)
  for(let i=0;i<w*h;i++) if(data[i*4]>120) mask[i]=1
  const skel=thinMask(mask,w,h)
  autoDrawPaths(traceMask(skel,w,h,5),w,h,nib,false)
}
function guide(name) {
  if(demo) blank()
  const samePhoto=(guideName==='照片线稿'||guideName==='照片原图') && (name==='照片线稿'||name==='照片原图')
  if(!samePhoto) resetGuideTransform()
  guideName=name
  if(patterns[name]) {
    const tile=document.createElement('canvas')
    tile.width=tile.height=600
    const c=tile.getContext('2d')
    c.scale(2,2)
    c.strokeStyle='white'
    c.lineWidth=2
    c.setLineDash([4,4])
    c.stroke(new Path2D(patterns[name]))
    $('#guide').src=tile.toDataURL()
  } else $('#guide').src=name==='照片线稿'?(photoSketch||photo):photo
  $('#guide').style.opacity=name==='照片原图'?.48:.6
  if($('#togglePhotoMode')) $('#togglePhotoMode').textContent=name==='照片原图'?'线稿':'原图'
  controls()
}
function openPatternBar() {
  const bar=$('#patternBar')
  if(!bar.hidden) {hideFloatBars();return}
  hideFloatBars()
  setAdjustingGuide(false)
  bar.textContent=''
  for(const name of Object.keys(patterns)) {
    const b=document.createElement('button')
    b.textContent=name
    b.setAttribute('aria-pressed',String(guideName===name))
    b.onclick=()=>{
      guide(name)
      bar.querySelectorAll('button[data-pat]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.pat===name)))
    }
    b.dataset.pat=name
    bar.appendChild(b)
  }
  const auto=document.createElement('button')
  auto.textContent='小鱼自动画'
  auto.className='primary'
  auto.onclick=()=>{
    const target=patterns[guideName]?guideName:Object.keys(patterns)[0]
    if(!patterns[guideName]) guide(target)
    autoDrawPattern(target)
  }
  const close=document.createElement('button')
  close.textContent='✕'
  close.setAttribute('aria-label','移除底稿')
  close.onclick=clearGuide
  bar.append(auto,close)
  bar.hidden=false
  $('#patternBtn').setAttribute('aria-pressed','true')
}
function openPhotoBar() {
  if(!photo) {$('#file').click();return}
  const bar=$('#photoBar')
  if(!bar.hidden) {setAdjustingGuide(false);hideFloatBars();return}
  hideFloatBars()
  if(guideName!=='照片线稿' && guideName!=='照片原图') guide('照片线稿')
  bar.hidden=false
  $('#photoBtn').setAttribute('aria-pressed','true')
}
$('#writeBtn').onclick=()=>{
  setAdjustingGuide(false)
  openPanel('让小鱼写字','输入 1～4 个字，小鱼会按当前画笔粗细自动写出来。','开始写',text=>autoDrawText(text),'')
  $('#words').placeholder='例如：冰糖、2027、暴富…'
}
$('#patternBtn').onclick=openPatternBar
$('#photoBtn').onclick=openPhotoBar
$('#detailInput').oninput=()=>{
  if(!sketchCache) return
  renderPhotoSketch(Number($('#detailInput').value))
  if(guideName!=='照片线稿') guide('照片线稿')
  else $('#guide').src=photoSketch
}
$('#togglePhotoMode').onclick=()=>{
  if(!photo) return
  guide(guideName==='照片原图'?'照片线稿':'照片原图')
}
$('#moveGuide').onclick=()=>setAdjustingGuide(!adjustingGuide)
$('#autoPhoto').onclick=()=>{
  if(!sketchPaths) return toast('请先导入照片')
  autoDrawPaths(sketchPaths.paths,sketchPaths.w,sketchPaths.h,nib,true)
}
$('#changePhoto').onclick=()=>$('#file').click()
$('#clearPhoto').onclick=clearGuide
$('#file').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file) return
  if(!file.type.startsWith('image/')) return toast('请选择图片')
  try {
    const img=new Image()
    await new Promise((ok,fail)=>{
      img.onload=ok
      img.onerror=fail
      const reader=new FileReader()
      reader.onload=()=>{img.src=reader.result}
      reader.onerror=fail
      reader.readAsDataURL(file)
    })
    const tile=document.createElement('canvas')
    const scale=Math.min(1,1200/Math.max(img.width,img.height))
    tile.width=Math.max(1,Math.round(img.width*scale))
    tile.height=Math.max(1,Math.round(img.height*scale))
    tile.getContext('2d').drawImage(img,0,0,tile.width,tile.height)
    photo=tile.toDataURL('image/jpeg',.85)
    preparePhotoSketch(img)
    $('#detailInput').value='50'
    renderPhotoSketch(50)
    resetGuideTransform()
    guide('照片线稿')
    hideFloatBars()
    $('#photoBar').hidden=false
    $('#photoBtn').setAttribute('aria-pressed','true')
  } catch(_) {toast('无法读取照片，请换一张图片')}
}
