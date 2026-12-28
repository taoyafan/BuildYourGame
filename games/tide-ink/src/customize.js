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
}
applyStyle(0)
function pickNib() {
  openPanel('画笔粗细','只影响接下来画的笔迹。','开始画',()=>{})
  for(const [i,label] of ['细','中','粗'].entries()) {
    const b=option(label,()=>{nib=i;closePanel()})
    b.setAttribute('aria-pressed',String(nib===i))
    b.style.borderBottomWidth=[2,4,7][i]+'px'
  }
}
function pickStyle() {
  openPanel('鱼群与海景','点选款式，试试不同的搭配。',done?'完成':'继续画',()=>{})
  $('#panel').className='styles'
  names.forEach((name,i)=>{
    const locked=!gift && (i===6 || (i>=2 && i<=4))
    const b=option(name,()=>{
      if(locked) {closePanel();invite(i);return}
      applyStyle(i)
      if(done && CHECK_FOLLOW) preserve().catch(()=>{})
      pickStyle()
    })
    if(locked) b.dataset.lock='三连解锁'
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
function invite(id=null,confirm=false) {
  if(gift) return
  requested=id
  $('#like').hidden=false
  $('#likeTitle').textContent=confirm?'请确认你已点赞、收藏并评论':'送你一份海底小礼物'
  $('#giftText').textContent=confirm?'完成后点下方按钮，领取全部赠品。':'如果喜欢这片海，愿意为笔记点赞、收藏，再留一句评论吗？'
  $('#praise').hidden=confirm
  $('#claim').hidden=!confirm
  $('#complain').hidden=confirm
}
function returnToStudio() {
  if(!awaitingReturn || document.hidden) return
  awaitingReturn=false
  invite(requested,true)
}
document.addEventListener('visibilitychange',returnToStudio)
window.addEventListener('pageshow',returnToStudio)
window.addEventListener('focus',returnToStudio)
