let done=false, counted=false, completed=0, eraser=false, panel=false, exporting=false
let history=[], eraseFrom, dirty=false, selection='process', photo='', photoSketch='', sketchCache=null, sketchPaths=null, writing=false
let guide=null, guideVisible=true, nextGroup=1, editingReplay=false, watched=false
const guideButtons={text:'write',photo:'photo',pattern:'pattern'}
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
  $('#guideBar').classList.toggle('adjust',active)
  if(active) guideVisible=true
  if(!active) {guidePtrs.clear();guidePinch=null}
  controls()
}
function toast(message) {
  $('#toast').textContent=message
  $('#toast').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3200)
}
function controls() {
  $('#begin').hidden=!demo
  $('#tools').hidden=done
  $('#hint').hidden=demo || !!strokes.length || !!guide
  $('#dock').hidden=demo || done
  $('#undo').disabled=!history.length
  $('#clear').disabled=!strokes.length
  $('#finish').disabled=demo || !strokes.length || pointer!==null
  $('#guide').hidden=done || !guide || !guideVisible
  $('#eye').setAttribute('aria-pressed',String(guideVisible))
  $('#dock').classList.toggle('guiding',!$('#guideBar').hidden)
  const helperOpen=!$('#helperBar').hidden || !$('#patternBar').hidden || !$('#guideBar').hidden
  $('#helper').setAttribute('aria-expanded',String(helperOpen))
  $('#helper').setAttribute('aria-pressed',String(!!guide || helperOpen))
  $('#autoGuide').textContent=adjustingGuide?'确认位置':'小鱼帮我画'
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
  history.push({lines:list.slice(),spacing,fish:school.map(f=>({...f})),watched})
  watched=false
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
$('#full').onclick=()=>{endStroke();hideFloatBars();if(demo) startDrawing();fullScreen(!stage.classList.contains('immersive'))}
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
$('#erase').onclick=()=>{hideFloatBars();setTool(true)}
$('#tone').onclick=()=>{hideFloatBars();pickStyle()}
$('#resultStyle').onclick=()=>pickStyle()
$('#undo').onclick=()=>{
  if(!history.length) return
  discardReturnCopy()
  const snapshot=history.pop()
  undoStroke(snapshot)
  watched=snapshot.watched
  if(snapshot.layout && snapshot.layout.group===guide?.group) {
    restoreLayout(snapshot.layout)
    openGuideBar()
  }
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
  watched=false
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
  if(editingReplay) {
    editingReplay=done=false
    populate('still')
    wake()
    return
  }
  if(askAfterReplay) {
    askAfterReplay=false
    if(!gift) invite()
  }
  stage.classList.remove('view')
  $('#result').hidden=false
}
function playback(mode) {
  $('#result').hidden=true
  stage.classList.add('view')
  populate(mode)
  if(mode==='final') showResult()
  else tideAudio.replay(replaySounds)
}
$('#replay').onclick=()=>playback('process')
function finishWork() {
  if(!strokes.length || demo || done || pointer!==null) return
  setAdjustingGuide(false)
  hideFloatBars()
  recordDrawing(!counted)
  if(!counted) {completed++;counted=true}
  done=true
  playback('process')
}
$('#finish').onclick=finishWork
$('#editBack').onclick=()=>{
  done=false
  $('#result').hidden=true
  stage.classList.remove('view')
  populate('still')
  wake()
  if(guide) {
    guideVisible=true
    openGuideBar()
  }
  controls()
}
function newWork() {
  discardReturnCopy()
  done=counted=false
  history=[]
  selection='process'
  clearGuide()
  $('#result').hidden=true
  blank()
}
$('#new').onclick=newWork
document.onkeydown=e=>{
  if(e.key==='Escape') {
    if(!$('#like').hidden) $('#skipLike').click()
    else if(!$('#poll').hidden) closePoll()
    else if(panel) closePanel()
    else if(!$('#guideBar').hidden) closeGuideBar()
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
  if($('#panel').classList.contains('text') && !validText(value)) return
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
  '小猫':'M54 108L54 42L109 79Q150 65 191 79L246 42L246 108C302 287-2 287 54 108Z M91 146Q104 129 117 146 M183 146Q196 129 209 146 M125 174Q137 185 150 168Q163 185 175 174 M14 152L72 161 M16 188L73 181 M228 161L286 152 M227 181L284 188',
  '月亮':'M186 46C106 54 58 134 94 206C124 260 198 272 246 232C186 236 142 192 146 132C148 96 164 66 186 46Z M224 72L232 94L254 102L232 110L224 132L216 110L194 102L216 94Z',
  '蝴蝶':'M150 118C122 52 34 42 46 120C54 156 104 166 146 156C94 172 64 218 96 244C126 266 148 220 150 176 M150 118C178 52 266 42 254 120C246 156 196 166 154 156C206 172 236 218 204 244C174 266 152 220 150 176 M150 96L150 208 M150 98Q136 66 118 58 M150 98Q164 66 182 58',
  '四叶草':'M150 144C116 92 116 36 150 48C184 36 184 92 150 144 M150 144C202 110 258 110 246 144C258 178 202 178 150 144 M150 144C184 196 184 252 150 240C116 252 116 196 150 144 M150 144C98 178 42 178 54 144C42 110 98 110 150 144 M150 156Q152 224 124 274',
  '小鱼':'M52 150Q114 78 202 146Q238 112 264 102Q252 150 264 198Q238 188 202 154Q114 222 52 150Z M98 138a5 5 0 1 1-10 0a5 5 0 1 1 10 0 M34 114a7 7 0 1 1-14 0a7 7 0 1 1 14 0 M48 84a5 5 0 1 1-10 0a5 5 0 1 1 10 0',
  '花朵':'M150 112C122 54 178 54 150 112 M182 134C244 108 244 166 182 152 M168 176C218 226 164 258 150 192 M132 176C82 226 136 258 150 192 M118 134C56 108 56 166 118 152 M176 150A26 26 0 1 1 124 150A26 26 0 1 1 176 150',
  '皇冠':'M46 210L34 102L104 152L150 76L196 152L266 102L254 210Z M46 234L254 234',
  '音符':'M110 212V82L236 58V186 M110 118L236 94 M110 212A26 20 0 1 1 58 212A26 20 0 1 1 110 212 M236 186A26 20 0 1 1 184 186A26 20 0 1 1 236 186',
  '纸飞机':'M34 148L264 58L192 240L138 178Z M264 58L138 178L136 232L166 196 M28 216Q62 204 88 224'
}
function clearGuide() {
  guide=null
  photo=photoSketch=''
  sketchCache=sketchPaths=null
  closeGuideBar()
  resetGuideTransform()
  $('#guide').removeAttribute('src')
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
  // 高反差暗部只留边缘，避免 XDoG 把小瞳孔填实，细化后只剩一点。
  for(let i=0;i<n;i++) {
    const diff=g2[i]-g1[i]
    xdogDiff[i]=g1[i]<.45 && diff>.08?0:diff
  }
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
  // Wide dynamic range: 0 = ultra-clean main outline, 50 = balanced portrait, 100 = rich fine detail.
  const xThresh=.115-t*.095
  const pct=.96-t*.44
  const percentile=nonZero.length?nonZero[Math.floor(nonZero.length*pct)]:.25
  const high=Math.max(.05,Math.min(.68-t*.56,percentile)), low=high*.40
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
  const mask=new Uint8Array(n)
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const i=y*w+x
    const contour=edge[i]===2||edge[i-1]===2||edge[i+1]===2||edge[i-w]===2||edge[i+w]===2
    if(contour || xdogDiff[i]>xThresh) mask[i]=1
  }
  const visited=new Uint8Array(n), kept=new Uint8Array(n)
  const minComp=Math.max(4,Math.round(Math.max(w,h)*(.14-t*.128)))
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
  if(cr.width>0 && cr.height>0) {
    const hidden=gEl.hidden
    gEl.hidden=false
    const gr=gEl.getBoundingClientRect()
    gEl.hidden=hidden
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
  return null
}
function layoutSnapshot() {
  return {group:guide.group,tx:guideTx,ty:guideTy,scale:guideScale,vertical:guide.vertical,
    detail:$('#detailInput').value,original:guide.original,generated:!!guide.generated}
}
function restoreLayout(layout) {
  guideTx=layout.tx; guideTy=layout.ty; guideScale=layout.scale
  guide.generated=layout.generated?layout:null
  if(guide.type==='text') Object.assign(guide,textLayout(guide.text,layout.vertical?'vertical':'horizontal'))
  if(guide.type==='photo') {
    $('#detailInput').value=layout.detail
    guide.original=layout.original
    renderPhotoSketch(Number(layout.detail))
    Object.assign(guide,sketchPaths)
  }
  applyGuideTransform()
  renderGuide()
}
function autoDrawPaths() {
  if(!guide || done || pointer!==null) return
  const {paths:rawPaths,w:sw,h:sh}=guide
  if(!rawPaths.length) return toast('当前线稿过少，可以调高简繁再试')
  const box=guideBoxInCanvas(sw,sh)
  if(!box) return toast('画布还未就绪，请稍后重试')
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
    if(!mapped.length) continue
    const pts=mapped.map(([x,y],idx)=>[x,y,0,ms+idx*12])
    ms+=pts.length*12+35
    built.push({...makeStroke(pts),nib})
  }
  if(!built.length) return toast('画布已满，可以擦除或清空后重试')
  if(!built.some(s=>s.points.some(([x,y])=>x>=0 && x<=W && y>=0 && y<=H)))
    return toast('请将底稿移回画布')
  hideFloatBars()
  if(!strokes.length) openingFish=free.map(({x,y,a,size,shade,p})=>({x,y,a,size,shade,p}))
  // Whole auto-draw group is saved as a single undo step and appended without resetting existing fish.
  remember()
  guideVisible=false
  setTool(false)
  tideAudio.start()
  appendAnimated(built)
  wake()
}
function patternPaths(name) {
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
  return {paths:raw,w:300,h:300}
}
function selectGuide(type,data) {
  guide={type,group:nextGroup++,...data}
  resetGuideTransform()
  renderGuide()
  openGuideBar()
}
function renderGuide() {
  guideVisible=true
  const {type,w,h,original}=guide
  $('#photoRow').hidden=type!=='photo'
  $('#textRow').hidden=type!=='text'
  if(type==='photo') {
    $('#guide').src=original?photo:photoSketch
    $('#togglePhotoMode').textContent=original?'线稿':'原图'
  } else {
    const tile=document.createElement('canvas')
    const scale=900/Math.max(w,h)
    tile.width=Math.round(w*scale); tile.height=Math.round(h*scale)
    const c=tile.getContext('2d')
    c.scale(scale,scale)
    c.strokeStyle='white'
    c.lineWidth=5/scale
    c.lineCap='round'
    if(type==='pattern') c.setLineDash([10/scale,10/scale])
    else {
      $('#textRow span').textContent=guide.text
      $('#orientation').textContent=guide.vertical?'切至横排':'切至竖排'
    }
    for(const path of guide.paths) {
      c.beginPath()
      for(const [x,y] of path) c.lineTo(x,y)
      c.stroke()
    }
    $('#guide').src=tile.toDataURL()
  }
  $('#guide').style.opacity=original?.48:.6
  controls()
}
function closeGuideBar() {
  if($('#helperBar')) $('#helperBar').hidden=true
  $('#patternBar').hidden=$('#guideBar').hidden=true
  setAdjustingGuide(false)
}
function openGuideBar() {
  hideFloatBars()
  $('#guideBar').hidden=false
  controls()
}
function toggleHelperBar() {
  const open=!$('#helperBar').hidden || !$('#patternBar').hidden || !$('#guideBar').hidden
  if(open) {hideFloatBars();controls();return}
  hideFloatBars()
  if(guide) $('#guideBar').hidden=false
  else $('#helperBar').hidden=false
  controls()
}
$('#helper').onclick=toggleHelperBar
function openPatternBar() {
  openPanel('选择图案','点选图案放到海面上，可以调位置、自己描或让小鱼自动画。','',()=>{})
  $('#panel').className='patterns'
  for(const [name,d] of Object.entries(patterns)) {
    const b=option('',()=>{closePanel();selectGuide('pattern',{name,...patternPaths(name)})})
    b.setAttribute('aria-pressed',String(guide?.name===name))
    const pic=document.createElement('canvas')
    pic.width=136; pic.height=136
    const g=pic.getContext('2d')
    g.scale(136/300,136/300)
    g.strokeStyle='#fff4d6'
    g.lineWidth=8
    g.lineCap='round'
    g.lineJoin='round'
    g.stroke(new Path2D(d))
    const label=document.createElement('span')
    label.textContent=name
    b.append(pic,label)
  }
}
function validText(text) {
  if(text && Array.from(text.replace(/[\ufe0e\ufe0f]/g,'')).length<=6 && !/\s/.test(text)) return true
  toast('请输入 1～6 个字，不含空格或换行')
  return false
}
function chooseText(text) {
  const layout=textLayout(text,'auto')
  if(!layout.paths.length) return toast('未能识别文字，请换个字试试')
  selectGuide('text',{text,...layout})
  return true
}
function openText() {
  openPanel('打字草稿','输入 1～6 个字，或选常用词放到海面上调整位置。','放到海面',text=>chooseText(text),guide?.text||'')
  $('#panel').className='text'
  for(const word of ['想你','2027','平安','暴富','睡','新年快乐','上岸'])
    option(word,()=>{closePanel();chooseText(word)})
  $('#words').placeholder='输入 1～6 个字…'
}
const pickGuide={text:openText,pattern:openPatternBar,photo:()=>$('#file').click()}
for(const [type,id] of Object.entries(guideButtons))
  $('#'+id+'Btn').onclick=()=>{
    if(demo) startDrawing()
    pickGuide[type]()
  }
$('#orientation').onclick=()=>{
  Object.assign(guide,textLayout(guide.text,guide.vertical?'horizontal':'vertical'))
  renderGuide()
}
$('#detailInput').oninput=()=>{
  if(!sketchCache) return
  renderPhotoSketch(Number($('#detailInput').value))
  Object.assign(guide,sketchPaths,{original:false})
  renderGuide()
}
$('#togglePhotoMode').onclick=()=>{
  guide.original=!guide.original
  renderGuide()
}
$('#moveGuide').onclick=()=>setAdjustingGuide(true)
$('#autoGuide').onclick=()=>adjustingGuide?setAdjustingGuide(false):autoDrawPaths()
$('#eye').onclick=()=>{guideVisible=!guideVisible;controls()}
$('#changeGuide').onclick=()=>pickGuide[guide.type]()
$('#removeGuide').onclick=clearGuide
$('#closeGuide').onclick=closeGuideBar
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
    selectGuide('photo',sketchPaths)
  } catch(_) {toast('无法读取照片，请换一张图片')}
}
