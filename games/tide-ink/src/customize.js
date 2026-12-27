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

function moonlight(t) {
  ctx.save()
  const sky=ctx.createLinearGradient(0,0,0,H)
  sky.addColorStop(0,'#150d41d9')
  sky.addColorStop(.45,'#39319380')
  sky.addColorStop(.78,'#1ea9b26b')
  sky.addColorStop(1,'#270f46ba')
  ctx.fillStyle=sky
  ctx.fillRect(0,0,W,H)
  const glow=ctx.createRadialGradient(298,78,22,298,78,148)
  glow.addColorStop(0,'#e8faffcc')
  glow.addColorStop(.35,'#94acf955')
  glow.addColorStop(1,'#94acf900')
  ctx.fillStyle=glow
  ctx.fillRect(145,0,255,230)
  ctx.fillStyle='#eeffff'
  ctx.beginPath()
  ctx.arc(298,78,24,0,tau)
  ctx.fill()
  for(let i=0;i<94;i++){
    const y=i*2.7, x=295+sin(i*36+t*.7)*(18+y*.23)
    ctx.globalAlpha=(.25+.15*cos(t*2+i))*(1-i/94)
    ctx.fillRect(x-12,112+y,24+sin(i*9+t)*19,1.35)
  }
  ctx.restore()
}
const names=['暖金','夜光','樱花粉','极光渐变','锦鲤','深蓝海底','月光浅海']
const ink=['#ffd685','#89efff','#ffabd9','#82ffe4','#fff4cf']
let gift=false, requested=null, awaitingReturn=false
function applyStyle(id) {
  if(id<5) paletteIndex=id
  else moon=id===6
  $('#tone').style.color=ink[paletteIndex]
}
function pickNib() {
  openPanel('画笔粗细','只影响接下来画的笔迹。','开始画',()=>{})
  for(const [i,label] of ['细','中','粗'].entries()) {
    const b=option(label,()=>{nib=i;closePanel()})
    b.setAttribute('aria-pressed',String(nib===i))
    b.style.borderBottomWidth=[2,4,7][i]+'px'
  }
}
function pickStyle() {
  openPanel('鱼群与海景','点选款式，试试不同的搭配。','继续画',()=>{})
  $('#panel').className='styles'
  names.forEach((name,i)=>{
    const locked=!gift && (i===6 || (i>=2 && i<=4))
    const b=option(name,()=>{
      if(locked) {closePanel();invite(i);return}
      applyStyle(i)
      pickStyle()
    })
    if(locked) b.dataset.lock='三连解锁'
    b.setAttribute('aria-pressed',String(i===paletteIndex || i===(moon?6:5)))
    const pic=document.createElement('canvas')
    pic.width=174
    pic.height=90
    const g=pic.getContext('2d')
    if(i<5) {
      for(let j=0;j<3;j++) g.drawImage(sprites[i][j][j+1],j*43-5,5+(j===1?12:-5),98,66)
    } else {
      if(surface.ready) g.drawImage(surface,0,0,174,136)
      if(i===6) {
        g.fillStyle='#38237caa'
        g.fillRect(0,0,174,90)
        g.shadowColor='white';g.shadowBlur=22
        g.fillStyle='white';g.beginPath();g.arc(126,24,15,0,tau);g.fill()
      }
    }
    b.prepend(pic)
  })
}
function invite(id=null,confirm=false) {
  if(gift) return
  requested=id
  $('#like').hidden=false
  $('#likeTitle').textContent=confirm?'请确认你已点赞、收藏并评论':id===null?'喜欢这片海吗？':'解锁更多海底风景'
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
