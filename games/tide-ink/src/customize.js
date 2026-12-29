// Keep live positions when restoring geometry. A swimmer's phase is stable across cuts.
function undoStroke(snapshot) {
  const live=new Map(school.map(f=>[f.p,f]))
  const keep=new Set(snapshot.fish.map(f=>f.p))
  departing=departing.filter(f=>!keep.has(f.p))
  for(const f of school) if(!keep.has(f.p) && f.px!==undefined)
    departing.push({x:f.px,y:f.py,a:f.heading,size:f.size,shade:f.shade,p:f.p,start:time,erased:true})
  strokes=snapshot.lines
  spacing=snapshot.spacing
  routes=connect(strokes)
  school=snapshot.fish.map(old=>{
    const current=live.get(old.p)
    if(!current) return {...old,start:time-5,reveal:time-5,fadeIn:time}
    if(current.stroke===old.stroke) return current
    return {...old,x:current.x,y:current.y,a:current.a,bank:current.bank,px:current.px,py:current.py}
  })
  if(!strokes.length) {if(!free.length) idleFish()}
  else free=[]
}

const shore=$('#glass')
function glasslight(g,t) {
  g.save()
  g.drawImage(shore,0,0,W,H)
  // Refract the waterline and sunlit sand, keeping the writing area still.
  for(const [start,end,step] of [[52,160,3],[530,H,6]]) {
    for(let y=start;y<end;y+=step) {
      const k=sin(PI*(y-start)/(end-start))
      const x=k*(2.2*sin(t*1.3+y*.09)+1.3*sin(y*.18-t))
      const v=k*1.7*cos(t*1.6+y*.12)
      const r=shore.naturalHeight/H
      g.drawImage(shore,0,(y+v)*r,shore.naturalWidth,step*r,-3+x,y,W+6,step+.45)
    }
  }
  const tint=g.createLinearGradient(0,0,0,H)
  tint.addColorStop(0,'#0052aa00')
  tint.addColorStop(.32,'#00489726')
  tint.addColorStop(.66,'#0065b122')
  tint.addColorStop(1,'#034fa846')
  g.fillStyle=tint
  g.fillRect(0,0,W,H)
  g.fillStyle='white'
  for(let i=0;i<64;i++) {
    const a=sin(i*42+t*2)
    if(a<.6) continue
    g.globalAlpha=(a-.6)*1.7
    g.beginPath()
    g.ellipse(200+190*sin(i*137)+3*sin(t+i),97+19*cos(i*61)+sin(i+t),1+3*a,.8,.15*sin(i),0,tau)
    g.fill()
  }
  g.restore()
}
let unlockTime=0
function paintGifts(t) {
  const g=$('.gifts canvas').getContext('2d')
  g.clearRect(0,0,640,160)
  for(let i=0;i<3;i++) for(let j=0;j<3;j++) {
    const pose=Math.round(2+2*sin(t*8+j+i))
    g.drawImage(sprites[i+2][j][pose],160*i+(j===1?45:0)+8*sin(t+i+j),j*40+8*cos(t*2+i+j),116,78)
  }
  if(shore.naturalWidth) g.drawImage(shore,509,3,103,154)
}
function paintUnlock(t) {
  const g=$('#celebrate canvas').getContext('2d')
  g.setTransform(2,0,0,2,0,0)
  g.globalAlpha=1
  g.fillStyle='#001b30'
  g.fillRect(0,0,W,H)
  if(shore.naturalWidth) {
    glasslight(g,t)
    g.globalAlpha=1-Math.min(.82,Math.max(0,t-1))
    g.fillRect(0,0,W,H)
  }
  g.strokeStyle='#ffe499'
  for(let j=0;j<45;j++) {
    g.globalAlpha=.4+.35*sin(j+t*2)
    g.beginPath()
    g.arc(200+190*sin(j*15)+8*sin(j+t),H-(j*167+t*76)%H,1+j%5,0,tau)
    g.stroke()
  }
  for(let i=0;i<3;i++) for(let j=0;j<9;j++) {
    const u=t-i*.34-j*.045
    if(u<0) continue
    const a=u*.73+i*tau/3-j*.11, k=Math.min(1,u*1.3)
    const r=155+150*(1-k)+12*sin(j*7)
    g.save()
    g.translate(200+r*cos(a),400+1.18*r*sin(a))
    g.rotate(a+PI/2)
    g.globalAlpha=k
    g.drawImage(sunlit[i+2][j%3][Math.round(2+2*sin(u*9))],-36,-24,72,48)
    g.restore()
  }
}
const names=['暖金','夜光','樱花鱼群','极光鱼群','锦鲤鱼群','深蓝海底','玻璃海']
const ink=['#ffd685','#89efff','#ffabd9','#82ffe4','#fff4cf']
let gift=false, requested=null, awaitingReturn=false
function applyStyle(id) {
  if(id<5) paletteIndex=id
  else glass=id===6
  const g=$('#tone canvas').getContext('2d')
  g.clearRect(0,0,86,56)
  g.drawImage(sprites[paletteIndex][0][2],-18,-12,122,80)
  $('#tone').style.color=ink[paletteIndex]
  if($('#nibBar') && !$('#nibBar').hidden) drawNibPreview()
}
applyStyle(0)
function drawNibPreview() {
  const pic=$('#nibPreview')
  if(!pic || !pic.clientWidth || !pic.clientHeight || !canvas.clientWidth || !canvas.clientHeight) return
  const ratio=Math.min(devicePixelRatio,2)
  pic.width=Math.round(pic.clientWidth*ratio)
  pic.height=Math.round(pic.clientHeight*ratio)
  const g=pic.getContext('2d')
  const w=pic.clientWidth*W/canvas.clientWidth, h=pic.clientHeight*H/canvas.clientHeight
  g.setTransform(pic.width/w,0,0,pic.height/h,0,0)
  const stroke={nib}, step=spacing*density(stroke), fish=[]
  for(let x=0;x<w;x+=step) {
    const f=swimmer(x,h/2,fish.length%2?PI:0,spread(stroke),fishScale(stroke))
    f.stroke=stroke
    fish.push(f)
  }
  nibSample={g,w,h,fish}
  paintNibSample(0)
}
function paintNibSample(dt) {
  const {g,w,h,fish}=nibSample
  g.clearRect(0,0,w,h)
  for(const f of fish) {
    f.x=(f.x+cos(f.a)*cruisingSpeed*dt+w)%w
    drawStrokeFish(f,1,1,g)
  }
}
function setNibOpen(open) {
  $('#nibBar').hidden=!open
  $('#pen').setAttribute('aria-expanded',String(open))
  if(open) drawNibPreview()
  else nibSample=null
}
function hideNibBar() {
  setNibOpen(false)
}
function hideFloatBars() {
  hideNibBar()
  closeGuideBar()
}
function checkFollowBeforeNewYear() {
  // Keep follow status query active before 2027-01-01.
  if(Date.now()>=Date.UTC(2027,0,1)) return Promise.resolve(null)
  const mt=mini()
  if(!mt || !mt.getFollowStatus) return Promise.resolve(null)
  return Promise.race([
    mt.getFollowStatus({}).then(r=>r && [0,1,2].includes(r.follow_status)?r.follow_status:null).catch(()=>null),
    new Promise(resolve=>setTimeout(()=>resolve(null),1200))
  ])
}
async function positionFollowArrow() {
  const mt=mini(), arrow=$('#followArrow')
  let buttons={}
  try {
    if(mt?.getWindowInfo) {
      const info=await Promise.race([mt.getWindowInfo(),new Promise(resolve=>setTimeout(resolve,800))])
      buttons=info?.menuButtons || {}
    }
  } catch(_) {}
  const vis=r=>r && r.width>0 && r.height>0
  const capBtn=vis(buttons.capsule) || !vis(buttons.me)
  const r=capBtn?buttons.capsule:buttons.me
  const target=capBtn?'「···」':'头像'
  $('#followArrow span').textContent='点右上角'+target+'关注作者'
  arrow.removeAttribute('style')
  $('#followArrow b').removeAttribute('style')
  if(vis(r)) {
    const x=r.left+r.width*(capBtn?.25:.5)
    arrow.style.left=Math.max(0,Math.min(innerWidth-184,x-92))+'px'
    arrow.style.top=(r.bottom||r.top+r.height)+8+'px'
    $('#followArrow b').style.position='relative'
    $('#followArrow b').style.left=(x-parseFloat(arrow.style.left)-92)+'px'
  }
  arrow.hidden=false
}
function invite(id=null,confirm=false) {
  if(gift) return
  requested=id
  $('#like').hidden=false
  $('#followArrow').hidden=true
  $('#likeTitle').textContent=confirm?'已完成关注与点赞收藏评论？':'解锁全部限定鱼群与海景'
  $('#goFollow').hidden=confirm
  $('#goFollow').className='primary'
  $('#goFollow').disabled=false
  $('#goFollow').textContent='1. 去关注作者'
  $('#praise').hidden=confirm
  $('#praise').className=''
  $('#praise').textContent='2. 去点赞、收藏、评论'
  $('#claim').hidden=!confirm
  $('#complain').hidden=confirm
  if(!confirm) {
    checkFollowBeforeNewYear().then(status=>{
      if(status===1 || status===2) {
        $('#goFollow').textContent='1. 已关注作者'
        $('#goFollow').className='done'
        $('#goFollow').disabled=true
        $('#praise').className='primary'
      }
    })
  }
}
function toggleNibBar() {
  const bar=$('#nibBar'), dots=$('#nibDots')
  if(!bar) return
  if(!bar.hidden) {hideNibBar();return}
  hideFloatBars()
  dots.textContent=''
  ;[5,8,12,16].forEach((d,i)=>{
    const b=document.createElement('button')
    b.setAttribute('aria-label',['极细','细','中','粗'][i])
    b.setAttribute('aria-pressed',String(nib===i))
    const dot=document.createElement('i')
    dot.style.width=dot.style.height=d+'px'
    dot.style.color=ink[paletteIndex]
    b.appendChild(dot)
    b.onclick=()=>{
      nib=i
      setTool(false)
      dots.querySelectorAll('button').forEach((btn,idx)=>btn.setAttribute('aria-pressed',String(idx===nib)))
      drawNibPreview()
    }
    dots.appendChild(b)
  })
  setNibOpen(true)
}
function pickStyle() {
  openPanel('鱼群与海景','','',()=>{})
  $('#panel').className='styles'
  names.forEach((name,i)=>{
    const locked=!gift && (i===6 || (i>=2 && i<=4))
    const b=option(name,()=>{
      if(locked) {closePanel();invite(i);return}
      applyStyle(i)
      if(done && IS_RELEASE) preserve().catch(()=>{})
      closePanel()
    })
    if(locked) b.dataset.lock='关注解锁'
    b.setAttribute('aria-pressed',String(i===paletteIndex || i===(glass?6:5)))
    const pic=document.createElement('canvas')
    pic.width=174
    pic.height=90
    const g=pic.getContext('2d')
    if(i<5) {
      for(let j=0;j<3;j++) g.drawImage(sprites[i][j][j+1],j*43-5,5+(j===1?12:-5),98,66)
    } else {
      const bg=i===6?shore:surface
      if(bg.naturalWidth) g.drawImage(bg,0,0,174,145)
    }
    b.prepend(pic)
  })
}
function returnToStudio() {
  if(!awaitingReturn || document.hidden) return
  awaitingReturn=false
  invite(requested,true)
}
document.addEventListener('visibilitychange',returnToStudio)
window.addEventListener('pageshow',returnToStudio)
window.addEventListener('focus',returnToStudio)
