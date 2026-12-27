const $ = s => document.querySelector(s)
const stage = $('main'), canvas = $('canvas'), ctx = canvas.getContext('2d')
const {sin, cos, PI, hypot, atan2, random} = Math
const tau = 2 * PI
const W = 400, H = 800, cap = 900
let cold = false, demo = true, pointer = null, saved = null
let spacing = 3.6
let strokes = [], school = [], time = 0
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
const drifters = Array.from({length:21},()=>[random()*W,random()*H,random()])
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
function createFish(x,y,a,spread,quick=false) {
  const p=random()*tau, z=random()
  const f = {x,y,a,p,z,shade:z<.2?2:z<.52?1:0,offset:(random()+random()-1)*spread,
    size:7+random()**2*14, start:time, duration:quick ? .18 : .55+random()*.75,
    dx:cos(p)*(quick?16:70+100*random()),dy:sin(p)*(quick?16:70+100*random())}
  school.push(f)
  return f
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
function feed(a,b,stroke,quick=false) {
  const dx=b[0]-a[0],dy=b[1]-a[1],dist=hypot(dx,dy)
  if(!dist) return
  const angle=atan2(dy,dx)
  let d=stroke.next
  for(;d<=dist;d+=stroke.step) {
    const x=a[0]+dx*d/dist, y=a[1]+dy*d/dist
    const f=createFish(x,y,angle,demo?30:12,quick)
    f.stroke=stroke
    f.at=a[2]+d
    f.backward=school.length%2===0
  }
  stroke.next=d-dist
  b[2]=a[2]+dist
}
function populate(quick=false) {
  school=[]
  const total=strokes.reduce((n,s)=>n+s.distance,0)
  spacing=Math.max(demo?1.95:3.6,total/Math.max(1,cap*.78-strokes.length))
  for(const s of strokes) {
    s.step=s.next=spacing
    const first=s.points[0]
    first[2]=0
    createFish(first[0],first[1],0,6,quick)
    for(let i=1;i<s.points.length;i++) feed(s.points[i-1],s.points[i],s,quick)
    s.distance=s.points[s.points.length-1][2]
  }
  controls()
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
  s.points.push(b)
  s.distance+=dist
  feed(a,b,s)
  if(school.length>cap) populate(true)
}
function leaveView() {stage.classList.remove('view')}
canvas.onpointerdown=e=>{
  if(stage.classList.contains('view')) return leaveView()
  if(pointer!==null || e.button!==0) return
  if(demo) {demo=false; strokes=[]; school=[]; spacing=3.6}
  if(strokes.length>=cap) return
  saved=null
  pointer=e.pointerId
  canvas.setPointerCapture(pointer)
  const point=position(e)
  strokes.push({points:[point],distance:0,next:spacing,step:spacing})
  createFish(point[0],point[1],0,6)
  if(school.length>cap) populate(true)
  controls()
}
canvas.onpointermove=append
function finish(e) {
  if(e.pointerId!==pointer) return
  strokes[strokes.length-1].finished=time
  pointer=null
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
  if(saved) {strokes=saved.strokes; demo=saved.demo; saved=null}
  else {strokes.pop(); demo=false}
  populate(true)
}
$('#clear').onclick=()=>{
  if(pointer!==null) return
  saved={strokes,demo}
  strokes=[]
  demo=false
  populate()
}
$('#again').onclick=()=>{if(pointer===null) populate()}
$('#preview').onclick=()=>{if(pointer===null) stage.classList.add('view')}
document.onkeydown=e=>{if(e.key==='Escape') leaveView()}
for(const name of ['contextmenu','selectstart','gesturestart','touchstart','touchmove'])
  canvas.addEventListener(name,e=>e.preventDefault(),{passive:false})

function frame(ms) {
  time=ms/1000
  ctx.clearRect(0,0,W,H)
  ctx.fillStyle='#bcfaff'
  for(const [x,y,z,p] of plankton) {
    ctx.globalAlpha=.16+.48*z*(.5+.5*sin(time*1.5+p))
    ctx.beginPath()
    ctx.arc(x+6*sin(time*.5+p),((y-time*(2+z*5))%H+H)%H,.3+z**4*1.15,0,tau)
    ctx.fill()
  }
  for(const [x,y,z] of drifters) {
    const right=z>.5
    swim(((x+time*(right?1:-1)*(9+z*12))%450+450)%450-25,y+sin(time+x)*6,
      (right?0:PI)+.22*cos(time+x),9+z*15,0,time*7+x,.1+.3*z)
  }
  for(const f of school) {
    const u=Math.min(1,Math.max(0,(time-f.start)/f.duration))
    // Keep the target still until the pen lifts, even during a long stroke.
    if(f.stroke && !(pointer!==null && f.stroke===strokes[strokes.length-1])) {
      follow(f,Math.max(0,time-Math.max(f.start+1,f.stroke.finished||0)))
    }
    const approach=(1-u)**2
    const wave=time*(.85+f.z*.45)+f.p
    const cross=f.offset+sin(wave*1.3)*(demo?5:2)
    const along=sin(wave)*(demo?3:1.4)
    const x=f.x+cos(f.a)*along-sin(f.a)*cross+approach*f.dx
    const y=f.y+sin(f.a)*along+cos(f.a)*cross+approach*f.dy
    const heading=f.a+.26*sin(wave*2)+.13*sin(wave*5)
    const delta=atan2(-f.dy,-f.dx)-heading
    const angle=heading+atan2(sin(delta),cos(delta))*approach
    if(u<1) {
      ctx.globalAlpha=1-u
      ctx.fillStyle=cold?'#82ffff':'#ffe284'
      ctx.fillRect(f.x-1,f.y-1,2,2)
    }
    swim(x,y,angle,f.size*(demo?1.13:.92),f.shade,time*10+f.p,(.81+.18*cos(wave))*Math.min(1,u*5))
  }
  ctx.globalAlpha=1
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
