let done=false, counted=false, completed=0, eraser=false, panel=false, exporting=false
let history=[], eraseFrom, dirty=false, selection='process', photo='', photoSketch='', guideName='', writing=false
let toastTimer, draftAction=null
function toast(message) {
  $('#toast').textContent=message
  $('#toast').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3200)
}
function controls() {
  $('#begin').hidden=!demo
  $('#tools').hidden=demo || done
  $('#starter').hidden=done || !!guideName || (!demo && !!strokes.length)
  $('#idea').hidden=done
  $('#tools').classList.toggle('compact',$('#starter').hidden)
  $('#lockHint').hidden=done || demo || !strokes.length
  $('#hint').hidden=demo || !!strokes.length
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
canvas.onpointermove=append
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
  if(e.pointerId!==pointer) return
  endStroke()
}
canvas.onpointerup=e=>{append(e);finish(e)}
canvas.onlostpointercapture=canvas.onpointercancel=finish
window.addEventListener('blur',endStroke)
document.addEventListener('visibilitychange',()=>{if(document.hidden) endStroke()})
$('#pen').onclick=()=>{setTool(false);pickNib()}
$('#erase').onclick=()=>setTool(true)
$('#tone').onclick=()=>pickStyle()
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
  for(const id of ['process','final']) $('#'+id).setAttribute('aria-pressed',String(selection===id))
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
  recordDrawing(!counted)
  if(!counted) {completed++;counted=true}
  done=true
  history=[]
  if(CHECK_FOLLOW) preserve().catch(()=>toast('画稿暂存失败，退出后可能无法找回作品'))
  playback('process')
}
$('#process').onclick=()=>playback('process')
$('#final').onclick=()=>playback('final')
function newWork() {
  discardReturnCopy()
  done=counted=false
  history=[]
  clearGuide()
  nextPrompt()
  $('#result').hidden=true
  blank()
}
async function followStatus() {
  if(!CHECK_FOLLOW) return
  const mt=mini()
  if(!mt || !mt.getFollowStatus) return
  try {
    const res=await Promise.race([mt.getFollowStatus({}),new Promise(resolve=>setTimeout(resolve,1500))])
    if(res && [0,1,2].includes(res.follow_status)) return res.follow_status
  } catch(_) { /* Continue if the client cannot verify the relationship. */ }
}
let unlocked=false
async function showFollow() {
  const mt=mini()
  let buttons={}
  try {
    const info=await Promise.race([mt.getWindowInfo(),new Promise(resolve=>setTimeout(resolve,900))])
    buttons=info.menuButtons || {}
  } catch(_) {}
  const visible=r=>r && r.width>0 && r.height>0
  const capsule=visible(buttons.capsule) || !visible(buttons.me)
  const r=capsule?buttons.capsule:buttons.me
  const target=capsule?'「···」':'人物头像'
  $('#arrow span').textContent='点这里'+target+'关注作者'
  $('#step').textContent='① 点右上角'+target+' → 关注作者'
  const arrow=$('#arrow')
  arrow.removeAttribute('style')
  $('#arrow b').removeAttribute('style')
  if(visible(r)) {
    const x=r.left+r.width*(capsule ? .25 : .5)
    arrow.style.left=Math.max(0,Math.min(innerWidth-168,x-84))+'px'
    arrow.style.top=(r.bottom||r.top+r.height)+8+'px'
    $('#arrow b').style.position='relative'
    $('#arrow b').style.left=(x-parseFloat(arrow.style.left)-84)+'px'
  }
  try {await preserve()} catch(_) {toast('画稿保存失败，请先保存作品再退出')}
  $('#follow').hidden=false
}
$('#back').onclick=()=>{$('#follow').hidden=true}
$('#new').onclick=()=>{
  if(!CHECK_FOLLOW || unlocked || completed<1) return newWork()
  busy(async()=>{
    const status=await followStatus()
    if(status===0) return showFollow()
    if(status) unlocked=true
    newWork()
  })
}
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
  panel=true
  $('#panel').hidden=false
  $('#subject').textContent=title
  $('#desc').textContent=desc
  $('#words').hidden=words===undefined
  $('#words').value=words||''
  $('#opacity').hidden=true
  $('#options').textContent=''
  $('#accept').textContent=label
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
  guideName=''
  $('#guide').hidden=true
  $('#guide').removeAttribute('src')
  $('#opacity').hidden=true
}
function photoToSketch(img) {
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
  // Branch A: local-normalized XDoG preserves subtle facial features (eyes, brows, nose wings, smile)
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
  const g1=blur(normL,1.2), g2=blur(normL,3), xdog=new Float32Array(n)
  for(let i=0;i<n;i++) {const d=g2[i]-g1[i];if(d>.034) xdog[i]=Math.min(1,(d-.034)/.085)}
  // Branch B: smooth RGB dominant-channel Sobel + NMS + Canny preserves clean outer & color contours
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
    if(m<.035) continue
    const d=dir[i]
    const a=d===0?mag[i-1]:d===1?mag[i-w-1]:d===2?mag[i-w]:mag[i-w+1]
    const b2=d===0?mag[i+1]:d===1?mag[i+w+1]:d===2?mag[i+w]:mag[i+w-1]
    if(m>=a && m>=b2) {nms[i]=m;nonZero.push(m)}
  }
  nonZero.sort((a,b2)=>a-b2)
  const high=nonZero.length?nonZero[Math.floor(nonZero.length*.78)]:.25, low=high*.42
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
    let c=0
    if(edge[i]===2) c=.85
    else if(edge[i-1]===2||edge[i+1]===2||edge[i-w]===2||edge[i+w]===2) c=.45
    const v=Math.max(xdog[i],c)
    merged[i]=v
    if(v>.14) mask[i]=1
  }
  const visited=new Uint8Array(n), kept=new Uint8Array(n)
  const minComp=Math.max(20,Math.round(Math.max(w,h)*.055))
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
  const out=ctx.createImageData(w,h), d=out.data
  for(let i=0;i<n;i++) {
    if(!kept[i]) continue
    const k=i*4
    d[k]=255; d[k+1]=255; d[k+2]=255; d[k+3]=Math.round(50+205*Math.pow(merged[i],.7))
  }
  ctx.putImageData(out,0,0)
  return tile.toDataURL('image/png')
}
function guide(name) {
  if(demo) blank()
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
  $('#opacityInput').oninput()
  $('#opacity').hidden=false
  controls()
}
$('#opacityInput').oninput=()=>{$('#guide').style.opacity=1-Number($('#opacityInput').value)/100}
const prompts=['写下想一起看海的人的名字','画颗心，送给今天的自己','只用一个字形容今天','画一条鱼，让小鱼排成它','给朋友画个专属表情包','写下你最想吃的东西']
let promptIndex=0
function nextPrompt() {
  promptIndex=(promptIndex+1)%prompts.length
  $('#prompt').textContent=prompts[promptIndex]
}
$('#prompt').textContent=prompts[0]
$('#more').onclick=nextPrompt
$('#prompt').onclick=()=>$('#idea').click()
$('#idea').onclick=()=>{
  openPanel('灵感与临摹',prompts[promptIndex]+'。底稿仅在画布上显示。','开始画',()=>setTool(false))
  for(const name of Object.keys(patterns)) option(name,()=>guide(name))
  option('导入照片',()=>$('#file').click())
  if(photoSketch) option('照片线稿',()=>guide('照片线稿'))
  if(photo) option('照片原图',()=>guide('照片原图'))
  option('隐藏底稿',clearGuide)
  $('#opacity').hidden=!guideName
}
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
    photoSketch=photoToSketch(img)
    guide('照片线稿')
  } catch(_) {toast('无法读取照片，请换一张图片')}
}
