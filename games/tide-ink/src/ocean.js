const $ = s => document.querySelector(s)
const stage = $('main'), canvas = $('canvas'), ctx = canvas.getContext('2d')
const {sin, cos, PI, hypot, atan2, random} = Math
const tau = 2 * PI
const W = 400, H = 800, cap = 900
let cold = false, demo = true, pointer = null, saved = null
let spacing = 3.6
let strokes = [], school = [], time = performance.now()/1000
function resize() {
  const ratio = Math.min(devicePixelRatio, 2)
  canvas.width = Math.round(canvas.clientWidth * ratio)
  canvas.height = Math.round(canvas.clientHeight * ratio)
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
}
if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(canvas)
else window.addEventListener('resize',resize)
resize()

// Cache curved body and fin poses so a school costs one draw call per fish.
function sprite([light, mid, edge], bend) {
  const tile = document.createElement('canvas')
  tile.width = 144
  tile.height = 96
  const g = tile.getContext('2d')
  g.translate(72,48)
  const glow = g.createRadialGradient(5,0,2,5,0,48)
  glow.addColorStop(0,mid+'77')
  glow.addColorStop(1,edge+'00')
  g.fillStyle = glow
  g.fillRect(-50,-48,110,96)
  const color = g.createLinearGradient(0,-10,2,11)
  color.addColorStop(0,edge)
  color.addColorStop(.4,mid)
  color.addColorStop(.62,light)
  color.addColorStop(1,edge)
  g.fillStyle = color
  g.beginPath()
  g.moveTo(-19,bend*.5)
  g.quadraticCurveTo(-29,bend-11,-41,bend-12)
  g.quadraticCurveTo(-30,bend,-41,bend+12)
  g.quadraticCurveTo(-28,bend+9,-19,bend*.5)
  g.fill()
  g.beginPath()
  g.moveTo(36,0)
  g.bezierCurveTo(26,-14,2,-13,-22,bend*.5)
  g.bezierCurveTo(2,13,24,13,36,0)
  g.fill()
  g.fillStyle=light+'bb'
  g.beginPath()
  g.moveTo(10,2)
  g.lineTo(-6,13)
  g.lineTo(-1,4)
  g.fill()
  g.fillStyle='#15233f'
  g.beginPath()
  g.arc(26,-1,1.8,0,tau)
  g.fill()
  return tile
}
const sprites = [
  [['#fff9d4','#ffbc47','#f65a0f'],['#fffdec','#fff095','#ff9c29'],['#fffbd6','#ff9576','#e84229']],
  [['#ffffff','#64feff','#009fff'],['#e5ffff','#8bbfff','#555dfa'],['#ffffff','#c8b6ff','#9774ff']]
].map(palette => palette.map(colors => [-9,-5,0,5,9].map(b=>sprite(colors,b))))
const plankton = Array.from({length:230},()=>[random()*W,random()*H,random(),random()*tau])

function swim(x,y,a,size,shade,phase,opacity) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(a)
  ctx.globalAlpha = opacity
  const pose = Math.round(2+2*sin(phase))
  ctx.drawImage(sprites[+cold][shade][pose],-size*.9,-size*.6,size*1.8,size*1.2)
  ctx.restore()
}
function controls() {
  $('header').hidden = !demo
  $('#hint').hidden = !demo && !!strokes.length
  $('#undo').disabled = !saved && !strokes.length
  $('#clear').disabled = $('#again').disabled = !strokes.length
}
const surface = new Image()
// Crop once: repeated ripple strips should never rescale the entire reef.
const crest = document.createElement('canvas')
surface.onload=()=>{
  crest.width=800
  crest.height=220
  crest.getContext('2d').drawImage(surface,0,0,2*W,2*H)
  surface.ready=true
}
surface.src = './reef.png'
function light(t) {
  // Only the surface ripples. Leave the painting and reef perfectly still.
  if (!surface.ready) return
  for(let y=0;y<104;y+=3) {
    const k=(1-y/104)**2
    const shift=k*(5*sin(y*.17+t*1.6)+3*sin(t*.9-y*.31))
    const sy=Math.max(0,y+k*1.9*sin(t*1.35+y*.28))
    ctx.drawImage(crest,0,sy*2,crest.width,6.6,shift,y,W,3.4)
  }
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  for(let i=0;i<4;i++) {
    const x=260+sin(t*.33+i)*10+i*11
    const end=70+i*63+sin(t*.45+i*1.8)*26
    const grad=ctx.createLinearGradient(x,15,end,360)
    grad.addColorStop(0,'rgba(129,255,248,.06)')
    grad.addColorStop(1,'rgba(65,192,255,0)')
    ctx.globalAlpha=.55+.35*sin(t*.78+i)
    ctx.fillStyle=grad
    ctx.beginPath()
    ctx.moveTo(x,12)
    ctx.lineTo(end-56,350)
    ctx.lineTo(end+48,350)
    ctx.lineTo(x+12,12)
    ctx.fill()
  }
  ctx.restore()
}

let free=[], departing=[], autoAt=Infinity, lastMove=0
function wake() {
  stage.classList.remove('view')
  autoAt=demo || !strokes.length ? Infinity : time+4
}
function idleFish() {
  free=Array.from({length:16},(_,i)=>({
    x:random()*W,y:120+random()*510,size:11+random()*9,
    a:i%2?0:PI,shade:i%3,p:random()*tau
  }))
}
function release(fishes) {
  for(const f of fishes) {
    if(f.px===undefined) continue
    departing.push({x:f.px,y:f.py,a:f.heading,size:f.size,shade:f.shade,p:f.p,start:time})
  }
}
function recycle() {
  // Reuse the nearest visible swimmers before calling more from beyond the edges.
  const visible=school.filter(f=>f.px>0 && f.px<W && f.py>0 && f.py<H)
  free=visible.filter((f,i)=>i%Math.max(1,Math.ceil(visible.length/24))===0)
    .map(f=>({x:f.px,y:f.py,a:f.heading,size:f.size,shade:f.shade,p:f.p}))
  release(visible.filter((f,i)=>i%Math.max(1,Math.ceil(visible.length/24))!==0))
  school=[]
}
function createFish(x,y,a,spread) {
  const z=random(),side=x+W*(random()-.5)<W/2?-1:1
  const nearest=free.length ? free.splice(free.reduce((best,f,i)=>
    hypot(f.x-x,f.y-y)<hypot(free[best].x-x,free[best].y-y)?i:best,0),1)[0] : null
  const sx=nearest?nearest.x:side<0?-22-random()*30:W+22+random()*30
  const sy=nearest?nearest.y:Math.max(10,Math.min(H-10,y+random()*300-150))
  const distance=hypot(sx-x,sy-y)
  const f={x,y,a,z,sx,sy,offset:(random()+random()-1)*spread,
    shade:nearest?nearest.shade:z<.2?2:z<.52?1:0,
    p:nearest?nearest.p:random()*tau, size:nearest?nearest.size:7+random()**2*14,
    start:time+(nearest?0:random()*.34),duration:.42+distance/290+random()*.26,
    bend:(random()-.5)*Math.min(180,distance*.85),
    foodX:x+(random()-.5)*6,foodY:y+(random()-.5)*5,r:.65+random()**2*1.4}
  school.push(f)
  return f
}
function bait(f,u) {
  const age=Math.max(0,time-f.start)
  const x=f.foodX+sin(age*3+f.p)*1.7,y=f.foodY+age*3.4
  f.biteX=x
  f.biteY=y
  ctx.globalAlpha=Math.min(1,(1-u)*18)
  ctx.fillStyle='#ffbf4533'
  ctx.beginPath()
  ctx.arc(x,y,f.r*2.2,0,tau)
  ctx.fill()
  ctx.fillStyle=f.z>.45?'#ffdd87':'#ffc055'
  ctx.beginPath()
  ctx.arc(x,y,f.r,0,tau)
  ctx.fill()
  if(f.z<.09) {
    ctx.strokeStyle='#cbffff91'
    ctx.lineWidth=.65
    ctx.beginPath()
    ctx.arc(x+4*sin(age*4),y-age*30,1+age*1.3,0,tau)
    ctx.stroke()
  }
}
function heart() {
  const points=[]
  for(let i=0;i<=300;i++) {
    const t=tau*i/300
    points.push([200+136*sin(t)**3,369-8*(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t))])
  }
  return {points,distance:0}
}

// Once gathered, the fish travel along the original path, turning at open ends.
function follow(f,elapsed) {
  const s=f.stroke
  if(!s || !s.distance) return
  const start=!demo && f.backward ? 2*s.distance-f.at : f.at
  const distance=start + elapsed*(demo?15:9)
  const phase=(distance/s.distance)%2
  const reverse=!demo && phase>=1
  const pos=(reverse?2-phase:phase%1)*s.distance
  let lo=0,hi=s.points.length-1
  while(hi-lo>1) {
    const mid=(lo+hi)>>1
    if(s.points[mid][2]<=pos) lo=mid
    else hi=mid
  }
  const a=s.points[lo], b=s.points[hi]
  const u=(pos-a[2])/(b[2]-a[2])
  f.x=a[0]+(b[0]-a[0])*u
  f.y=a[1]+(b[1]-a[1])*u
  const angle=atan2(b[1]-a[1],b[0]-a[0])+(reverse?PI:0)
  f.a+=.24*atan2(sin(angle-f.a),cos(angle-f.a))
}
// Arc-length spacing keeps slow strokes and quick flicks equally bright.
function feed(a,b,stroke) {
  const dx=b[0]-a[0],dy=b[1]-a[1],dist=hypot(dx,dy)
  if(!dist) return
  const angle=atan2(dy,dx)
  let d=stroke.next
  for(;d<=dist;d+=stroke.step) {
    const x=a[0]+dx*d/dist, y=a[1]+dy*d/dist
    const f=createFish(x,y,angle,demo?30:12)
    f.stroke=stroke
    f.at=a[2]+d
    f.backward=school.length%2===0
  }
  stroke.next=d-dist
  b[2]=a[2]+dist
}
function populate() {
  school=[]
  const total=strokes.reduce((n,s)=>n+s.distance,0)
  spacing=Math.max(demo?1.95:3.6,total/Math.max(1,cap*.76-strokes.length))
  for(const s of strokes) {
    s.step=s.next=spacing
    const first=s.points[0]
    first[2]=0
    const seed=createFish(first[0],first[1],0,6)
    seed.owner=s
    for(let i=1;i<s.points.length;i++) feed(s.points[i-1],s.points[i],s)
    s.distance=s.points[s.points.length-1][2]
  }
  if(!strokes.length) idleFish()
  controls()
  wake()
}
function limitSchool() {
  if(school.length<=cap) return
  // Thin the existing shoal in place instead of replaying every stroke.
  const keep=[],leave=[]
  let index=0
  for(const f of school) {
    if(f.owner || (++index%3)) keep.push(f)
    else leave.push(f)
  }
  release(leave)
  school=keep
  spacing*=1.5
  strokes[strokes.length-1].step=spacing
}
strokes.push(heart())
populate()
function position(e) {
  const r=canvas.getBoundingClientRect()
  return [W*(e.clientX-r.left)/r.width,H*(e.clientY-r.top)/r.height,0]
}
function append(e) {
  if(pointer!==e.pointerId) return
  const s=strokes[strokes.length-1], a=s.points[s.points.length-1], b=position(e)
  const dist=hypot(b[0]-a[0],b[1]-a[1])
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
canvas.onpointerdown=e=>{
  if(stage.classList.contains('view')) return wake()
  if(pointer!==null || e.button!==0) return
  if(demo) {recycle(); demo=false; strokes=[]; spacing=3.6}
  if(strokes.length>=cap) return
  saved=null
  autoAt=Infinity
  pointer=e.pointerId
  canvas.setPointerCapture(pointer)
  lastMove=e.timeStamp
  tideAudio.start()
  tideAudio.stroke(100)
  const point=position(e)
  const s={points:[point],distance:0,next:spacing,step:spacing}
  strokes.push(s)
  createFish(point[0],point[1],0,6).owner=s
  limitSchool()
  controls()
}
canvas.onpointermove=append
function finish(e) {
  if(e.pointerId!==pointer) return
  strokes[strokes.length-1].finished=time
  pointer=null
  tideAudio.stop()
  wake()
}
canvas.onpointerup=e=>{append(e); finish(e)}
canvas.onlostpointercapture=canvas.onpointercancel=finish
$('#tone').onclick=()=>{
  cold=!cold
  $('#tone').classList.toggle('cold',cold)
  $('#tone span').textContent=cold?'夜光':'暖金'
}
$('#undo').onclick=()=>{
  if(pointer!==null) return
  if(saved) {
    strokes=saved.strokes
    demo=saved.demo
    saved=null
    populate()
    return
  }
  const last=strokes.pop()
  demo=false
  const removed=f=>f.owner===last || f.stroke===last
  release(school.filter(removed))
  school=school.filter(f=>!removed(f))
  if(!strokes.length) {spacing=3.6; idleFish()}
  controls()
  wake()
}
$('#clear').onclick=()=>{
  if(pointer!==null) return
  saved={strokes,demo}
  release(school)
  strokes=[]
  demo=false
  populate()
}
$('#again').onclick=()=>{
  if(pointer!==null) return
  release(school)
  free=[]
  populate()
}
$('#preview').onclick=()=>{if(pointer===null) stage.classList.add('view')}
document.onkeydown=e=>{if(e.key==='Escape') wake()}
for(const name of ['contextmenu','selectstart','gesturestart','touchstart','touchmove'])
  canvas.addEventListener(name,e=>e.preventDefault(),{passive:false})

function frame(ms) {
  const dt=Math.min(.05,ms/1000-time)
  time=ms/1000
  ctx.clearRect(0,0,W,H)
  light(time)
  ctx.fillStyle='#bcfaff'
  for(const [x,y,z,p] of plankton) {
    ctx.globalAlpha=.16+.48*z*(.5+.5*sin(time*1.5+p))
    ctx.beginPath()
    ctx.arc(x+6*sin(time*.5+p),((y-time*(2+z*5))%H+H)%H,.3+z**4*1.15,0,tau)
    ctx.fill()
  }
  for(const f of free) {
    f.x=(f.x+30+cos(f.a)*dt*17+460)%460-30
    f.y+=cos(time+f.p)*dt*6
    swim(f.x,f.y,f.a+.2*cos(time+f.p),f.size,f.shade,time*7+f.p,.65)
  }
  if(strokes.length && free.length && pointer===null && time>autoAt-3) {
    release(free.map(f=>({...f,px:f.x,py:f.y,heading:f.a})))
    free=[]
  }
  departing=departing.filter(f=>{
    const t=(time-f.start)/.7
    if(t>=1) return false
    swim(f.x+cos(f.a)*t*64,f.y+sin(f.a)*t*64,f.a,f.size,f.shade,time*11+f.p,.65*(1-t))
    return true
  })
  let settled=true
  for(const f of school) {
    const u=Math.min(1,Math.max(0,(time-f.start)/f.duration))
    const arrival=f.start+f.duration
    const settle=Math.min(1,Math.max(0,(time-arrival)/.38))
    if(settle<1) settled=false
    if(!settle) bait(f,u)
    if(time<f.start) continue
    if(f.stroke && !(pointer!==null && f.stroke===strokes[strokes.length-1])) {
      follow(f,Math.max(0,time-Math.max(f.start+f.duration,f.stroke.finished||0)))
    }
    const wave=time*(.85+f.z*.45)+f.p
    const cross=f.offset+sin(wave*1.3)*(demo?5:2)
    const along=sin(wave)*(demo?3:1.4)
    const tx=f.x+cos(f.a)*along-sin(f.a)*cross
    const ty=f.y+sin(f.a)*along+cos(f.a)*cross
    const heading=f.a+.23*sin(wave*2)+.11*sin(wave*5)
    if(settle===1) {
      f.px=tx
      f.py=ty
      f.heading=heading
      swim(tx,ty,heading,f.size*(demo?1.13:.92),f.shade,time*10+f.p,.81+.18*cos(wave))
      continue
    }
    // Curved approach, with direction derived from the trajectory tangent.
    const v=u*(1.55-.55*u), arc=4*v*(1-v)
    const dx=(f.biteX===undefined?f.x:f.biteX)-f.sx
    const dy=(f.biteY===undefined?f.y:f.biteY)-f.sy
    const aim=atan2(dy+4*(1-2*v)*f.bend,dx)
    const mix=settle*settle*(3-2*settle)
    const x=(f.sx+dx*v-cos(aim)*f.size*.35*v)*(1-mix)+tx*mix
    const y=(f.sy+dy*v+arc*f.bend-sin(aim)*f.size*.35*v)*(1-mix)+ty*mix
    const angle=aim+atan2(sin(heading-aim),cos(heading-aim))*mix
    f.px=x
    f.py=y
    f.heading=angle
    swim(x,y,angle,f.size*(demo?1.13:.92),f.shade,time*10+f.p,.81+.18*cos(wave))
  }
  if(settled && !departing.length && pointer===null && time>autoAt) {
    stage.classList.add('view')
    autoAt=Infinity
  }
  ctx.globalAlpha=1
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
