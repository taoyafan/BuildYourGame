import { Muxer, ArrayBufferTarget } from 'mp4-muxer'
import { encodeCompact } from './src/compact-avc.js'

const mini=()=>window.xhs && window.xhs.miniTool
const namespace=IS_RELEASE?'tide-ink:release:':'tide-ink:dev:'
const draftKey=namespace+'draft'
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
    selection=state.selection==='final'?'final':'process'
    populate()
    if(done) showResult()
    if(state.support && !gift) invite(state.requested,true)
    if(IS_RELEASE && done) {savedForReturn=true;if(state.support) await preserve()}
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
    const message=e?.errMsg || e?.message || (typeof e==='string'?e:'')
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
        return
      }
      if(image) download(still('image/png'),'鱼群来信.png')
      return toast('请在小红书内打开评论区')
    }
    if(!mt.interactionOpenApi) throw Error('当前版本不支持评论，请升级小红书')
    if(intro && !(await pollWrite) && !(await savePoll())) throw Error('未能保存投票状态，请重试')
    const payload={action:'post_comment',miniToolSnapshotInfo:JSON.stringify({draft:draftKey})}
    if(content) payload.content=content
    if(image) payload.media_bean=[{media_type:'image',cover_image_url:await temp(still('image/jpeg',.94))}]
    await preserve(support)
    try {
      const res=await mt.interactionOpenApi({payload,saveToAlbum:false})
      if(res?.errMsg && !/:ok$/.test(res.errMsg)) throw res
      if(res?.routed!==true) throw Error('评论区未打开，画作已保留')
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
async function movie(mode) {
  exporting=true
  const original=time
  function prepare() {
    time=original
    populate(mode)
    const seconds=mode==='process'?Math.max(5,replayEnd-original+1.1):5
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
      if(!IS_RELEASE) {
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
    if(!IS_RELEASE) {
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
const tags='\n\n#鱼群来信 #海底写字 #治愈系 #解压'
const pickOne=list=>list[Math.floor(Math.random()*list.length)]
const videoCopyPool=[
  {title:'在海里撒了一把鱼食，没想到小鱼游成了这样',content:'今天心情有点乱，随手在深海里撒了一把鱼食，看着成百上千条发光的小鱼从远处游过来，慢慢聚成我想写下的笔画，听着淡淡的水声突然就平静下来了。原来浪漫和治愈真的可以这么简单。点击视频下方小工具就能自己试试，看看你想让小鱼替你写下哪几个字。'},
  {title:'把 2027 的心愿，悄悄托付给了这片海',content:'新的一年不想立太多做不到的 flag 了，只想把心里最真挚的一个愿望写进海里。看着发光的小鱼一笔一画游出来，莫名觉得这片海真的会替我记住这个心愿。接住 2027 所有的平安、顺遂和好睡眠，点击视频下方小工具也可以把你的新年愿望写进海里，评论区一起接好运。'},
  {title:'有些不好意思当面说的话，让小鱼替我说吧',content:'总有一些字，打在聊天框里删了又改，最后还是没发出去。试着把它们撒进这片蓝色的海里，看着小鱼追着光点游成字的样子，好像连思念都变得温柔起来。想把心里的话也写进海里的话，点击视频下方小工具就能直接开始画。'},
  {title:'没有雪的冬天，我在手机里养了一群会写字的鱼',content:'刷到好多人在雪地里写字，没有雪干脆在深海里用鱼食写。每一笔落下去，远处的小鱼就会循着光游过来排队，连随手画的笔画被它们游出来都变得很好看。放大看每一条鱼都在认真摆尾，感兴趣的话点击视频下方小工具就能自己画，换你来想让小鱼排成什么？'},
  {title:'放大看，这幅画的每一笔居然都是游动的小鱼',content:'远看是一幅发光的深海手绘，凑近看才发现，组成线条的全是成群结队的小鱼在摆尾巡游。阳光从海面透下来的时候，整幅画就像真的活过来了一样。本来只是想随便涂两笔试试，结果盯着它们游来游去看了好久，点击视频下方小工具就能亲手撒一把鱼食试试。'}
]
const photoCopyPool=[
  {title:'定格了一片只属于今天的发光深海',content:'把心里想到的话画进深海里，等小鱼都游到位的那一秒截了下来。深蓝海水配着暖金色的鱼群，安静又温柔，拿来当壁纸或者发个心情记录都刚刚好。点击下方小工具也可以画一张自己的深海图，你最想写什么字？'},
  {title:'原来用鱼群画画，定格下来这么温柔',content:'随手涂出来的几笔，被这群发光的小鱼一排布，竟然变成了一张像插画一样的深海明信片。没有复杂的构图，就是简简单单的一点微光和几百条认真游动的小鱼，点击下方小工具就能自己试着画一幅，送给想送的人。'},
  {title:'这群小鱼排出来的字也太治愈了',content:'本来以为手指随便画画肯定不好看，结果小鱼一聚拢，整幅画瞬间就有了氛围感。把这幅深海鱼群画存下来留作纪念，点击下方小工具就能直接开始创作，试试看小鱼会把你的字排成什么样。'}
]
const unlockCommentPool=[
  '这片海的光影和小鱼游动的手感太治愈了，来给小鱼投喂一下，期待更多好看的海景',
  '刚试着画了一幅，看着小鱼追着鱼食排成字好解压，蹲作者下期继续做这么浪漫的小工具',
  '被鱼群聚拢的那一下美到了，听着水声画画莫名很放松，解锁玻璃海再去画一幅',
  '本来只想随便点开看看，结果玩着玩着画了好几遍，暖金鱼群在深海里发光的样子很戳我',
  '太有意思了，第一次见用鱼群写字的，连写歪了都被小鱼游得很好看',
  '画面和配乐都好安静温柔，下班刷到这个顺手画了两个字，感觉一天都松弛下来了',
  '放大看每条小鱼都在认真摆尾，细节做得很用心，赞藏支持一下作者',
  '写了个新年愿望在海里，看着小鱼慢慢游成字的时候突然觉得好浪漫，祝大家 2027 都顺顺利利',
  '挺解压的一个小工具，画完自己都舍不得清掉，解锁一下新鱼群换个配色试试',
  '刚把玻璃海解锁来看看，深海和浅海两种氛围都很好看，希望以后能出更多鱼群款式'
]
async function publishNote(mt,note) {
  await preserve()
  const res=await mt.postNote(note)
  if(res?.errMsg && !/:ok$/.test(res.errMsg)) throw res
}
function outputVideo() {
  return busy(async()=>{
    const mt=mini()
    $('#progress').classList.add('movie')
    $('#diagnostic').hidden=true
    const cover=still()
    if(mt && !mt.postNote) throw Error('请升级小红书后再试')
    const video=await movie('process')
    if(!mt) {
      download(await readBlob(video),'鱼群来信-绘制过程.mp4')
      toast('浏览器已导出视频，请在小红书内发笔记')
      return
    }
    $('#status').textContent='正在打开笔记…'
    const filePath=await temp(await readBlob(video))
    const coverPath=await temp(cover)
    const copy=pickOne(videoCopyPool)
    await publishNote(mt,{
      title:copy.title,
      content:copy.content+tags,
      pageType:'video_publish',
      mediaInfo:{video_resources:{video_url:filePath,cover_url:coverPath}}})
  })
}
$('#share').onclick=outputVideo
$('#saveLocal').onclick=async()=>{
  if(writing) return
  writing=true; stage.classList.add('busy'); $('#progress').hidden=false; $('#status').textContent='正在保存图片…'
  try {
    const mt=mini(), dataUrl=still('image/png')
    if(!mt) {download(dataUrl,'鱼群来信.png');toast('已保存高清图片到本地');return}
    if(!mt.saveImageToPhotosAlbum) throw Error('当前版本不支持保存相册，请升级小红书')
    const filePath=await temp(dataUrl)
    const res=await mt.saveImageToPhotosAlbum({filePath})
    if(!res || !/:ok$/.test(res.errMsg)) throw res || Error('保存图片失败')
    toast('已保存高清图片到相册')
  } catch(e) {
    const msg=e?.errMsg || e?.message || (typeof e==='string'?e:'')
    toast(/cancel|取消/i.test(msg)?'已取消保存':msg || '保存失败，请稍后再试')
  } finally {writing=false;stage.classList.remove('busy');$('#progress').hidden=true}
}
$('#photoNote').onclick=()=>busy(async()=>{
    const mt=mini()
    if(!mt) return download(still('image/png'),'鱼群来信.png')
    if(!mt.postNote) throw Error('请升级小红书后再试')
    render(0)
    const url=await temp(still('image/jpeg',.94))
    const copy=pickOne(photoCopyPool)
    await publishNote(mt,{title:copy.title,content:copy.content+tags,pageType:'photo_publish',mediaInfo:{image_resources:[{url}]}})
  })
$('#post').onclick=()=>postComment('',true)
strokes.push(heart())
populate('intro')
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
  if(activity.works>1 && (activity.seconds>=90 || activity.works>=5)) {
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
    if(done && IS_RELEASE) preserve().catch(()=>{})
    else discardReturnCopy()
  }
  wake()
}
$('#skipLike').onclick=dismissGift
$('#like').onclick=e=>{if(e.target===$('#like')) dismissGift()}
$('#complain').onclick=()=>{dismissGift();$('#issue').click()}
$('#goFollow').onclick=()=>positionFollowArrow()
$('#praise').onclick=()=>postComment(pickOne(unlockCommentPool),false,false,true)
$('#claim').onclick=()=>busy(async()=>{
  if($('#claim').hidden || $('#like').hidden) return
  const status=await checkFollowBeforeNewYear()
  if(status===0) {
    positionFollowArrow()
    return toast('还没关注作者哦，请先点右上角关注后重试')
  }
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
    if(IS_RELEASE) preserve().catch(()=>{})
    wake()
    pickStyle()
    return
  }
  if(requested!==null) applyStyle(requested)
  else {applyStyle(2);applyStyle(6)}
  wake()
}
let pollWrite
async function savePoll() {
  try {
    const mt=mini()
    if(!mt) {localStorage.setItem(pollKey,'1');return true}
    const res=await mt.setStorage({key:pollKey,data:'1'})
    return !!res && /:ok$/.test(res.errMsg)
  } catch(_) {return false}
}
function closePoll() {
  $('#answer').blur()
  $('#poll').hidden=true
}
$('#dismiss').onclick=closePoll
$('#poll').onclick=e=>{if(e.target===$('#poll')) closePoll()}
const singleWishCopy={
  '发财':['2027 最希望发财','新的一年，先许个愿：发财'],
  '平安健康':['2027 只求平安健康','新的一年，平安健康最重要'],
  '幸福开心':['2027 希望每天都幸福开心','新的一年，想简简单单幸福开心'],
  '睡个好觉':['2027 最大的愿望就是每天睡个好觉','新的一年，先从睡个好觉开始']
}
for(const button of document.querySelectorAll('.choices button:not(#allWishes)')) {
  button.onclick=()=>{
    const key=button.textContent.trim()
    postComment(pickOne(singleWishCopy[key]||[key]),false,true)
  }
}
function composeAllWishes() {
  const arr=['发财','平安健康','幸福开心','睡个好觉']
  for(let i=arr.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1))
    ;[arr[i],arr[j]]=[arr[j],arr[i]]
  }
  const [a,b,c,d]=arr
  return pickOne([
    `新的一年，${a}、${b}、${c}、${d}，我全都要`,
    `2027 不做选择了，${a}、${b}、${c}、${d}全都要`,
    `小孩子才做选择，2027 我要${a}、${b}，也要${c}和${d}`,
    `2027 接住全部好运：${a}、${b}、${c}、${d}一个都不能少`,
    `希望 2027 能${a}、${b}，顺便把${c}和${d}也一起实现`,
    `今年愿望不多，${a}、${b}、${c}、${d}全给我安排上`
  ])
}
$('#allWishes').onclick=()=>postComment(composeAllWishes(),false,true)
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
  let seen=false
  try {
    if(mt && mt.getStorage) {
      const loaded=await Promise.race([
        Promise.all([mt.getStorage({key:pollKey}).catch(()=>null),restore()]),
        new Promise(resolve=>setTimeout(resolve,1500))
      ])
      if(!loaded) return
      seen=!!loaded[0]?.data
    } else if(!mt) seen=localStorage.getItem(pollKey)==='1'
  } catch(_) {}
  if(!demo || panel || seen || !$('#like').hidden) return
  $('#poll').hidden=false
  setTimeout(()=>$('#dismiss').hidden=false,5000)
  pollWrite=savePoll()
}
launch()
requestAnimationFrame(frame)
