import { Muxer, ArrayBufferTarget } from 'mp4-muxer'
import { encodeCompact } from './src/compact-avc.js'

const mini=()=>window.xhs && window.xhs.miniTool
const draftKey=CHECK_FOLLOW?'tide-ink:release:draft':'tide-ink:dev:draft'
let savedForReturn=false
function discardReturnCopy() {
  const mt=mini()
  if(!savedForReturn || !mt || !mt.removeStorage) return
  savedForReturn=false
  Promise.resolve().then(()=>mt.removeStorage({key:draftKey})).catch(()=>{})
}
async function preserve() {
  const mt=mini()
  if(!mt || demo) return
  if(!mt.setStorage) throw Error('当前环境不能保存画稿，已留在画布')
  // Photo guides, free-form comments and canvas pixels never enter the snapshot.
  const data=JSON.stringify({lines:strokes.map(s=>s.points),cold,done,counted,completed,selection})
  const res=await mt.setStorage({key:draftKey,data})
  if(!res || !/:ok$/.test(res.errMsg)) throw Error('保存画稿失败，已留在画布')
  savedForReturn=true
}
async function restore() {
  const mt=mini()
  if(!mt || !mt.getStorage) return
  try {
    const res=await mt.getStorage({key:draftKey})
    if(!res || !res.data || !demo) return
    const state=JSON.parse(res.data)
    if(!Array.isArray(state.lines) || state.lines.length>cap) return
    const lines=state.lines.filter(line=>line.length).map(makeStroke)
    if(cold!==state.cold) $('#tone').click()
    closePoll()
    demo=false
    strokes=lines
    done=state.done && lines.length>0
    counted=state.counted
    completed=state.completed
    selection=state.selection
    populate()
    if(done) showResult()
    if(CHECK_FOLLOW && done) savedForReturn=true
    else if(mt.removeStorage) await mt.removeStorage({key:draftKey})
  } catch(_) { /* No saved drawing on a first visit. */ }
}
async function busy(fn) {
  if(writing) return
  writing=true
  stage.classList.add('busy')
  $('#progress').hidden=false
  $('#progress').textContent='正在准备…'
  try {await fn()}
  catch(e) {
    const message=e.errMsg || e.message || ''
    toast(/cancel|取消/i.test(message)?'已取消，画作已保留':message || '操作未完成，请稍后再试')
  } finally {
    writing=false
    stage.classList.remove('busy')
    $('#progress').hidden=true
  }
}
function readBlob(blob) {
  return new Promise((resolve,reject)=>{
    const r=new FileReader()
    r.onload=()=>resolve(r.result)
    r.onerror=()=>reject(Error('媒体读取失败'))
    r.readAsDataURL(blob)
  })
}
async function temp(data) {
  const mt=mini()
  if(!mt.writeTempFile) throw Error('当前版本无法写入媒体，请升级小红书')
  const res=await mt.writeTempFile({data})
  if(!res.filePath) throw Error('生成媒体文件失败')
  return res.filePath
}
function download(url,name) {
  const a=document.createElement('a')
  a.download=name
  a.href=url
  document.body.appendChild(a)
  a.click()
  a.remove()
}
function postComment(content,image,intro=false) {
  return busy(async()=>{
    const mt=mini()
    if(!mt) {
      if(intro) {
        $('#pollHint').hidden=false
        $('#pollHint').textContent='浏览器预览 · 评论草稿「'+content+'」'
        $('#dismiss').hidden=false
        return
      }
      if(image) download(canvas.toDataURL('image/png'),'鱼群来信.png')
      return toast('请在小红书内打开评论区')
    }
    if(!mt.interactionOpenApi) throw Error('当前版本不支持评论，请升级小红书')
    const payload={action:'post_comment',content,miniToolSnapshotInfo:JSON.stringify({draft:draftKey})}
    if(image) payload.media_bean=[{media_type:'image',cover_image_url:await temp(canvas.toDataURL('image/jpeg',.94))}]
    await preserve()
    const res=await mt.interactionOpenApi({payload,saveToAlbum:false})
    if(!res || res.routed===false) throw Error('评论区未打开，画作已保留')
    if(intro) closePoll()
  })
}
function mux(w,h,fps) {
  return new Muxer({target:new ArrayBufferTarget(),video:{codec:'avc',width:w,height:h,frameRate:fps},
    fastStart:'in-memory',firstTimestampBehavior:'offset'})
}
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))
async function nativeMovie(draw,seconds) {
  const width=640,height=1280,fps=24
  const tile=document.createElement('canvas')
  tile.width=width
  tile.height=height
  const c=tile.getContext('2d',{alpha:false})
  const m=mux(width,height,fps)
  let error=null
  const encoder=new VideoEncoder({
    output:(chunk,meta)=>{try {m.addVideoChunk(chunk,meta)} catch(e) {error=e}},
    error:e=>{error=e}
  })
  try {
    encoder.configure({codec:'avc1.42001f',width,height,framerate:fps,bitrate:2800000,
      avc:{format:'avc'},latencyMode:'realtime'})
    const count=Math.ceil(seconds*fps)
    for(let i=0;i<count;i++) {
      if(error) throw error
      draw(c,i/count)
      const frame=new VideoFrame(tile,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
      try { encoder.encode(frame,{keyFrame:i%(fps*2)===0}) } finally { frame.close() }
      if(encoder.encodeQueueSize>5) await encoder.flush()
      if(i%4===0) await pause()
    }
    await encoder.flush()
    if(error) throw error
    m.finalize()
    return new Blob([m.target.buffer],{type:'video/mp4'})
  } finally { if(encoder.state!=='closed') encoder.close() }
}
async function movie() {
  exporting=true
  const original=time
  function prepare() {
    time=original
    populate(selection)
    const seconds=selection==='process'?Math.max(5,replayEnd-original+1.1):5
    let previous=time
    function draw(c,fraction) {
      time=original+fraction*seconds
      render(time-previous)
      previous=time
      c.drawImage(canvas,0,0,c.canvas.width,c.canvas.height)
      $('#progress').textContent='生成视频 '+Math.round(fraction*100)+'%'
    }
    return {draw,seconds}
  }
  try {
    if(typeof VideoEncoder==='function' && typeof VideoFrame==='function') {
      try {
        const {draw,seconds}=prepare()
        return await nativeMovie(draw,seconds)
      } catch(_) { /* Device AVC unavailable. Render again with the CPU encoder. */ }
    }
    const {draw,seconds}=prepare()
    const fps=Math.min(12,Math.floor(72/seconds)), count=Math.ceil(fps*seconds)
    return await encodeCompact({fps,count,draw:(c,i)=>draw(c,i/count)},(w,h)=>mux(w,h,fps))
  } finally {
    time=performance.now()/1000
    exporting=false
    populate()
    render(0)
    showResult()
  }
}
function outputVideo(share) {
  return busy(async()=>{
    const mt=mini()
    const cover=canvas.toDataURL('image/jpeg',.92)
    if(mt && !(share?mt.postNote:mt.saveMediaToPhotosAlbum)) throw Error('请升级小红书后再试')
    const video=await movie()
    if(!mt) {
      download(await readBlob(video),'鱼群来信-'+(selection==='process'?'绘制过程':'最终效果')+'.mp4')
      if(share) toast('浏览器已导出视频，请在小红书内发笔记')
      return
    }
    $('#progress').textContent=share?'正在打开笔记…':'正在保存…'
    const filePath=await temp(await readBlob(video))
    if(share) {
      const coverPath=await temp(cover)
      await preserve()
      const process=selection==='process'
      await mt.postNote({
        title:process?'你第几秒猜到我画的是什么？':'把这幅画放进海里，它就活了',
        content:process?'用鱼食当画笔，小鱼追着我的手指游。先别拖到最后，看看你和朋友谁先猜出来🐟':'仔细看，每一笔都有小鱼在游。要是能把一句话留在海里，你想写什么？',
        pageType:'video_publish',
        mediaInfo:{video_resources:{video_url:filePath,cover_url:coverPath}}})
    } else {
      const res=await mt.saveMediaToPhotosAlbum({items:[{type:'video',filePath}]})
      const item=res && res.results && res.results[0]
      if(!item || item.errCode!==0) throw Error('保存未成功，请检查相册权限')
      toast('视频已保存到相册')
    }
  })
}
$('#share').onclick=()=>outputVideo(true)
$('#photoNote').onclick=()=>busy(async()=>{
    const mt=mini()
    if(!mt) return download(canvas.toDataURL('image/png'),'鱼群来信.png')
    if(!mt.postNote) throw Error('请升级小红书后再试')
    const url=await temp(canvas.toDataURL('image/jpeg',.94))
    await preserve()
    await mt.postNote({title:'放大看，笔画里全是小鱼',content:'我在海里撒了点鱼食，小鱼就排成了这幅画。换你来，你会让它们排成什么？',pageType:'photo_publish',mediaInfo:{image_resources:[{url}]}})
  })
$('#save').onclick=()=>outputVideo(false)
$('#post').onclick=()=>openPanel('晒到评论区','将附上最终作品图片，草稿可编辑。',mini()?'去评论区':'保存图片',
  text=>postComment(text,true),'交作业啦🐟')
strokes.push(heart())
populate('intro')
const namespace=CHECK_FOLLOW?'tide-ink:release:':'tide-ink:dev:'
const pollKey=namespace+'poll:sea'
const ratingKey=namespace+'appreciation'
let activity={seconds:0,works:0,shown:false}, lastDrawing=null
function markDrawing() {
  const now=performance.now()
  if(lastDrawing!==null) activity.seconds+=Math.min(5,(now-lastDrawing)/1000)
  lastDrawing=now
}
document.addEventListener('visibilitychange',()=>{lastDrawing=null})
async function loadActivity() {
  try {
    const mt=mini()
    const raw=mt?(await mt.getStorage({key:ratingKey})).data:localStorage.getItem(ratingKey)
    if(!raw) return
    const saved=JSON.parse(raw)
    activity.seconds+=Number(saved.seconds)||0
    activity.works+=Number(saved.works)||0
    activity.shown=activity.shown || !!saved.shown
  } catch(_) {}
}
async function recordDrawing(newWork) {
  if(lastDrawing!==null) markDrawing()
  lastDrawing=null
  if(activity.shown) return
  if(newWork) activity.works++
  if(activity.seconds>=90 || activity.works>=5) {
    activity.shown=askAfterReplay=true
  }
  try {
    const mt=mini(), data=JSON.stringify(activity)
    if(mt) await mt.setStorage({key:ratingKey,data})
    else localStorage.setItem(ratingKey,data)
  } catch(_) {}
}
$('#skipLike').onclick=()=>{$('#like').hidden=true}
$('#like').onclick=e=>{if(e.target===$('#like')) $('#skipLike').click()}
$('#praise').onclick=()=>{
  $('#skipLike').click()
  postComment('小鱼跟着笔尖游，好治愈呀！',false)
}
let pollTimer
function closePoll() {
  clearTimeout(pollTimer)
  $('#answer').blur()
  $('#poll').hidden=true
}
$('#dismiss').onclick=closePoll
$('#poll').onclick=e=>{if(e.target===$('#poll')) closePoll()}
for(const button of document.querySelectorAll('.choices button')) {
  button.onclick=()=>postComment(button.textContent,false,true)
}
$('#answer').oninput=()=>{$('#custom button').disabled=!$('#answer').value.trim()}
$('#custom').onsubmit=e=>{
  e.preventDefault()
  const text=$('#answer').value.trim()
  if(text) postComment(text,false,true)
}
async function launch() {
  const mt=mini()
  loadActivity()
  if(CHECK_FOLLOW) followStatus().then(status=>{if(status) unlocked=true})
  let seen=false
  try {
    if(mt && mt.getStorage) {
      const [poll]=await Promise.race([
        Promise.all([mt.getStorage({key:pollKey}).catch(()=>null),restore()]),
        new Promise(resolve=>setTimeout(()=>resolve([]),1500))
      ])
      seen=!!(poll && poll.data)
    } else if(!mt) seen=localStorage.getItem(pollKey)==='1'
  } catch(_) {}
  if(!demo || panel || seen) return
  $('#poll').hidden=false
  pollTimer=setTimeout(()=>$('#dismiss').hidden=false,5000)
  try {
    if(mt && mt.setStorage) await mt.setStorage({key:pollKey,data:'1'})
    else if(!mt) localStorage.setItem(pollKey,'1')
  } catch(_) {}
}
launch()
requestAnimationFrame(frame)
