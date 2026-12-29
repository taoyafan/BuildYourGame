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
async function preserve(support=false) {
  const mt=mini()
  if(!mt || (demo && !support)) return
  if(!mt.setStorage) throw Error('当前环境不能保存画稿，已留在画布')
  // Photo guides, free-form comments and canvas pixels never enter the snapshot.
  const data=JSON.stringify({lines:demo?[]:strokes.map(s=>s.points),widths:strokes.map(s=>s.nib??2),demo,glass,paletteIndex,nib,eraser,support,requested,done,counted,completed,selection})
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
    const lines=state.lines.filter(line=>line.length).map((line,i)=>({...makeStroke(line),nib:state.widths?.[i]??2}))
    applyStyle(state.paletteIndex??(state.cold?1:0))
    glass=!!(state.glass??state.moon)
    nib=state.nib??2
    eraser=!!state.eraser
    closePoll()
    demo=!!state.demo
    if(!demo) strokes=lines
    done=state.done && lines.length>0
    counted=state.counted
    completed=state.completed
    selection=state.selection
    populate()
    if(done) showResult()
    if(state.support && !gift) invite(state.requested,true)
    if(CHECK_FOLLOW && done) {savedForReturn=true;if(state.support) await preserve()}
    else if(mt.removeStorage) await mt.removeStorage({key:draftKey})
  } catch(_) { /* No saved drawing on a first visit. */ }
}
async function busy(fn) {
  if(writing) return
  writing=true
  stage.classList.add('busy')
  $('#progress').hidden=false
  $('#status').textContent='正在准备…'
  $('#stats').textContent=''
  $('#fill').style.width='0%'
  try {await fn()}
  catch(e) {
    const message=e.errMsg || e.message || ''
    toast(/cancel|取消/i.test(message)?'已取消，画作已保留':message || '操作未完成，请稍后再试')
  } finally {
    writing=false
    stage.classList.remove('busy')
    $('#progress').hidden=true
    $('#progress').classList.remove('movie')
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
function postComment(content,image,intro=false,support=false) {
  return busy(async()=>{
    const mt=mini()
    if(!mt) {
      if(intro) {
        $('#pollHint').hidden=false
        $('#pollHint').textContent='浏览器预览 · 评论草稿「'+content+'」'
        $('#dismiss').hidden=false
        return
      }
      if(image) download(still('image/png'),'鱼群来信.png')
      return toast('请在小红书内打开评论区')
    }
    if(!mt.interactionOpenApi) throw Error('当前版本不支持评论，请升级小红书')
    const payload={action:'post_comment',miniToolSnapshotInfo:JSON.stringify({draft:draftKey})}
    if(content) payload.content=content
    if(image) payload.media_bean=[{media_type:'image',cover_image_url:await temp(still('image/jpeg',.94))}]
    await preserve(support)
    try {
      const res=await mt.interactionOpenApi({payload,saveToAlbum:false})
      if(!res || (support && res.routed!==true) || res.routed===false || (res.errMsg && !/:ok$/.test(res.errMsg))) throw Error('评论区未打开，画作已保留')
    } catch(e) {
      if(support) {
        if(demo) discardReturnCopy()
        else await preserve()
      }
      throw e
    }
    if(support) {
      awaitingReturn=true
      returnToStudio()
    }
    if(intro) closePoll()
  })
}
function mux(w,h,fps,track) {
  const m=new Muxer({audio:track?{codec:"aac",sampleRate:44100,numberOfChannels:1}:undefined,target:new ArrayBufferTarget(),video:{codec:'avc',width:w,height:h,frameRate:fps},
    fastStart:'in-memory',firstTimestampBehavior:'offset'})
  if(track) track(m)
  return m
}
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))
function renderInto(c,dt) {
  const screen=ctx
  ctx=c
  try {
    c.setTransform(c.canvas.width/W,0,0,c.canvas.height/H,0,0)
    render(dt)
  } finally {ctx=screen}
}
function still(type='image/jpeg',quality=.95) {
  const tile=document.createElement('canvas')
  tile.width=1080
  tile.height=1920
  renderInto(tile.getContext('2d'),0)
  return tile.toDataURL(type,quality)
}
async function nativeMovie(draw,seconds,track,report) {
  const width=1080,height=1920,fps=30
  const tile=document.createElement('canvas')
  tile.width=width
  tile.height=height
  const c=tile.getContext('2d',{alpha:false})
  const m=mux(width,height,fps,track)
  let error=null
  const encoder=new VideoEncoder({
    output:(chunk,meta)=>{try {m.addVideoChunk(chunk,meta)} catch(e) {error=e}},
    error:e=>{error=e}
  })
  try {
    encoder.configure({codec:'avc1.420028',width,height,framerate:fps,bitrate:9000000,
      avc:{format:'avc'},latencyMode:'realtime'})
    const count=Math.ceil(seconds*fps)
    for(let i=0;i<count;i++) {
      if(error) throw error
      draw(c,i/count)
      const frame=new VideoFrame(tile,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
      try { encoder.encode(frame,{keyFrame:i%(fps*2)===0}) } finally { frame.close() }
      report(i+1,count,width,height,fps,'原生')
      while(!error && encoder.encodeQueueSize>6) await pause()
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
      renderInto(c,time-previous)
      previous=time
    }
    return {draw,seconds}
  }
  try {
    const prepared=prepare()
    const track=await encodeTrack(await tideAudio.mix(prepared.seconds,replaySounds))
    let video,details
    function report(frame,count,w,h,fps,mode) {
      const pct=Math.floor(frame/count*100)
      $('#fill').style.width=pct+'%'
      $('#status').textContent=frame===count?'正在封装视频…':'生成视频 '+pct+'%'
      if(!CHECK_FOLLOW) {
        details=mode+' · '+w+'×'+h+' · '+fps+' 帧/秒'
        $('#stats').textContent=details
      }
    }
    if(typeof VideoEncoder==='function' && typeof VideoFrame==='function') {
      try {
        video=await nativeMovie(prepared.draw,prepared.seconds,track,report)
      } catch(_) {
        $('#status').textContent='正在切换兼容模式…'
        $('#fill').style.width='0%'
      }
    }
    if(!video) {
      const {draw,seconds}=prepare()
      video=await encodeCompact(draw,seconds,track,report)
    }
    if(!CHECK_FOLLOW) {
      $('#diagnostic').hidden=false
      $('#diagnostic').textContent=$('#stats').textContent=details+' · '+(video.size*8/prepared.seconds/1e6).toFixed(2)+' Mbps'
    }
    return video
  } finally {
    time=performance.now()/1000
    exporting=false
    populate()
    render(0)
    showResult()
  }
}
const tags='\n\n#小红书小工具 #鱼群来信 #治愈系 #解压'
function outputVideo() {
  return busy(async()=>{
    const mt=mini()
    $('#progress').classList.add('movie')
    $('#diagnostic').hidden=true
    const cover=still()
    if(mt && !mt.postNote) throw Error('请升级小红书后再试')
    const video=await movie()
    if(!mt) {
      download(await readBlob(video),'鱼群来信-'+(selection==='process'?'绘制过程':'最终效果')+'.mp4')
      toast('浏览器已导出视频，请在小红书内发笔记')
      return
    }
    $('#status').textContent='正在打开笔记…'
    const filePath=await temp(await readBlob(video))
    const coverPath=await temp(cover)
    await preserve()
    const process=selection==='process'
    await mt.postNote({
      title:process?'原来海里也可以写字啊🐟':'把这幅画放进海里，它就活了',
      content:(process?'我只是随手画了几笔，没想到小鱼真的跟着游过来了。':'仔细看，每一笔都有小鱼在游。')+'\n如果是你，会在海里写下什么？'+tags,
      pageType:'video_publish',
      mediaInfo:{video_resources:{video_url:filePath,cover_url:coverPath}}})
  })
}
$('#share').onclick=()=>{
  openPanel('发布视频笔记','选择要导出的视频样式。','',()=>{})
  const b1=option('绘制过程（推荐）',()=>{selection='process';closePanel();outputVideo()})
  b1.className='primary'
  option('最终效果',()=>{selection='final';closePanel();outputVideo()})
}
$('#saveLocal').onclick=()=>{
  openPanel('存到相册','把作品保存下来做壁纸、发朋友圈或送给朋友。','',()=>{})
  const b1=option('保存高清图片',()=>{})
  b1.className='primary'
  b1.onclick=async()=>{
    closePanel()
    if(writing) return
    writing=true; stage.classList.add('busy'); $('#progress').hidden=false; $('#status').textContent='正在保存图片…'
    try {
      const mt=mini(), dataUrl=still('image/png')
      if(!mt) {download(dataUrl,'鱼群来信.png');toast('已保存高清图片到本地');return}
      if(!mt.saveImageToPhotosAlbum) throw Error('当前版本不支持保存相册，请升级小红书')
      const filePath=await temp(dataUrl)
      const res=await mt.saveImageToPhotosAlbum({filePath})
      if(res && res.errMsg && !/:ok$/.test(res.errMsg)) throw Error('保存图片失败')
      toast('已保存高清图片到相册')
    } catch(e) {
      const msg=e.errMsg || e.message || ''
      toast(/cancel|取消/i.test(msg)?'已取消保存':msg || '保存失败，请稍后再试')
    } finally {writing=false;stage.classList.remove('busy');$('#progress').hidden=true}
  }
  const addVideoSave=(label,mode)=>{
    const btn=option(label,()=>{})
    btn.onclick=async()=>{
      selection=mode
      closePanel()
      const mt=mini()
      if(mt && !mt.saveVideoToPhotosAlbum) {
        return toast('小红书容器暂不支持直接保存视频到相册，可点「发布视频笔记」在草稿中保存')
      }
      if(writing) return
      writing=true; stage.classList.add('busy'); $('#progress').hidden=false; $('#progress').classList.add('movie')
      $('#diagnostic').hidden=true; $('#status').textContent='正在准备…'; $('#fill').style.width='0%'
      try {
        const video=await movie()
        if(!mt) {
          download(await readBlob(video),'鱼群来信-'+(mode==='process'?'绘制过程':'最终效果')+'.mp4')
          toast('已保存视频到本地')
          return
        }
        const filePath=await temp(await readBlob(video))
        await mt.saveVideoToPhotosAlbum({filePath})
        toast('已保存视频到相册')
      } catch(e) {
        const msg=e.errMsg || e.message || ''
        toast(/cancel|取消/i.test(msg)?'已取消保存':msg || '保存失败，请稍后再试')
      } finally {writing=false;stage.classList.remove('busy');$('#progress').hidden=true;$('#progress').classList.remove('movie')}
    }
  }
  addVideoSave('保存绘制过程视频','process')
  addVideoSave('保存最终效果视频','final')
}
$('#photoNote').onclick=()=>busy(async()=>{
    const mt=mini()
    if(!mt) return download(still('image/png'),'鱼群来信.png')
    if(!mt.postNote) throw Error('请升级小红书后再试')
    render(0)
    const url=await temp(still('image/jpeg',.94))
    await preserve()
    await mt.postNote({title:'放大看，笔画里全是小鱼',content:'我在海里撒了点鱼食，小鱼就排成了这幅画。换你来，你会让它们排成什么？'+tags,pageType:'photo_publish',mediaInfo:{image_resources:[{url}]}})
  })
$('#post').onclick=()=>postComment('',true)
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
  if(gift || activity.shown) return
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
const giftKey=namespace+'gifts'
async function loadGift() {
  try {
    const mt=mini()
    gift=(mt?(await mt.getStorage({key:giftKey})).data:localStorage.getItem(giftKey))==='1'
  } catch(_) {}
}
function dismissGift() {
  $('#like').hidden=true
  awaitingReturn=false
  if(!$('#claim').hidden) {
    if(done && CHECK_FOLLOW) preserve().catch(()=>{})
    else discardReturnCopy()
  }
  wake()
}
$('#skipLike').onclick=dismissGift
$('#like').onclick=e=>{if(e.target===$('#like')) dismissGift()}
$('#complain').onclick=()=>{dismissGift();$('#issue').click()}
$('#praise').onclick=()=>postComment('我来给小鱼投喂啦🐟',false,false,true)
$('#claim').onclick=()=>busy(async()=>{
  if($('#claim').hidden || $('#like').hidden) return
  const mt=mini()
  if(mt) {
    const r=await mt.setStorage({key:giftKey,data:'1'})
    if(!r || !/:ok$/.test(r.errMsg)) throw Error('未能保存解锁状态，请重试')
  } else localStorage.setItem(giftKey,'1')
  gift=true
  dismissGift()
  unlockTime=time
  $('#celebrate').hidden=false
})
$('#tryGift').onclick=()=>{
  $('#celebrate').hidden=true
  if(done) {
    if(requested!==null) applyStyle(requested)
    if(CHECK_FOLLOW) preserve().catch(()=>{})
    wake()
    pickStyle()
    return
  }
  if(requested!==null) applyStyle(requested)
  else {applyStyle(2);applyStyle(6)}
  wake()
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
  if(mt?.getWindowInfo) Promise.resolve().then(()=>mt.getWindowInfo()).then(info=>{
    const y=Math.max(info.safeArea?.top||0,info.menuButtons?.capsule?.bottom||0,info.menuButtons?.me?.bottom||0)
    if(y) stage.style.setProperty('--top',(y+5)+'px')
  }).catch(()=>{})
  await Promise.race([loadGift(),new Promise(resolve=>setTimeout(resolve,900))])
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
  if(!demo || panel || seen || !$('#like').hidden) return
  $('#poll').hidden=false
  pollTimer=setTimeout(()=>$('#dismiss').hidden=false,5000)
  try {
    if(mt && mt.setStorage) await mt.setStorage({key:pollKey,data:'1'})
    else if(!mt) localStorage.setItem(pollKey,'1')
  } catch(_) {}
}
launch()
requestAnimationFrame(frame)
