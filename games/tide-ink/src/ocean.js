const $ = s => document.querySelector(s)
const stage = $('main'), canvas = $('canvas'), ctx = canvas.getContext('2d')
const {sin, cos, PI, hypot, atan2, random} = Math
const tau = 2 * PI
const W = 400, H = 800, cap = 900
let cold = false, demo = true, pointer = null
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

function swim(x,y,a,size,shade,phase,opacity,bank=0) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(a)
  ctx.globalAlpha = opacity
  const pose = Math.min(4,Math.max(0,Math.round(2+2*sin(phase)-bank*2)))
  ctx.drawImage(sprites[+cold][shade][pose],-size*.9,-size*.6,size*1.8,size*1.2)
  ctx.restore()
}
const surface = $('#reef')
const crest = document.createElement('canvas')
function surfaceReady(){
  crest.width=800
  crest.height=220
  crest.getContext('2d').drawImage(surface,0,0,2*W,2*H)
  surface.ready=true
}
if(surface.naturalWidth) surfaceReady()
else surface.onload=surfaceReady
function light(t) {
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

// Soft coral grows from fixed anchors. Only the slender tips follow the current.
function garden(t) {
  ctx.save()
  for(const side of [0,1]) {
    ctx.save()
    if(side){ctx.translate(W,0);ctx.scale(-1,1)}
    const drift=sin(t*.73+side)*4
    ctx.lineCap='round'
    for(let i=0;i<19;i++) {
      const a=i/18, h=22+18*sin(a*PI)+8*sin(i*13)
      const x=side?48:36, y=side?697:675
      const end=x+34*(a-.5)+drift+2*sin(t*1.16+i*.45)
      ctx.strokeStyle=i%3===0?'#ffbd9ca8':'#ff9ca869'
      ctx.lineWidth=1.1
      ctx.beginPath()
      ctx.moveTo(x+(a-.5)*12,y)
      ctx.bezierCurveTo(x+(a-.5)*20,y-h*.35,end-5,y-h*.65,end,y-h)
      ctx.stroke()
      ctx.fillStyle='#ffe7b8bb'
      ctx.beginPath()
      ctx.arc(end,y-h,1.15,0,tau)
      ctx.fill()
    }
    for(let i=0;i<8;i++) {
      const x=55+i*5,y=798-i*2
      const dx=sin(i*14)*19+drift*1.6, h=35+sin(i*20)*21
      ctx.fillStyle=i%2?'#0b6f87a6':'#20a9aea0'
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.bezierCurveTo(x-8,y-22,x+dx-7,y-h+20,x+dx,y-h)
      ctx.bezierCurveTo(x+dx,y-h+17,x+5,y-17,x,y)
      ctx.fill()
    }
    const glow=ctx.createRadialGradient(30,665,2,30,665,55)
    glow.addColorStop(0,'#ffcbbd')
    glow.addColorStop(1,'#ff9b9b00')
    ctx.globalCompositeOperation='lighter'
    ctx.globalAlpha=.11+.08*sin(t*1.3+side)
    ctx.fillStyle=glow
    ctx.fillRect(0,610,90,110)
    ctx.restore()
  }
  ctx.restore()
}
const farFish=Array.from({length:38},(_,i)=>({x:random()*440,y:120+random()*530,p:random()*tau,alpha:0}))
function distanceFish(dt) {
  for(const f of farFish) {
    const x=(f.x+time*9)%440-20,y=f.y+sin(time*.6+f.p)*7
    const close=school.some(g=>Math.abs(g.px-x)<34 && Math.abs(g.py-y)<30)
    const alpha=close?0:strokes.length ? .12 : .32
    f.alpha+=(alpha-f.alpha)*Math.min(1,dt*6)
    swim(x,y,.3*cos(time*.6+f.p),8+sin(f.p)*3,1,time*6+f.p,f.alpha)
  }
}
let free=[], departing=[], autoAt=Infinity, lastMove=0
function wake() {
  stage.classList.remove('view')
  autoAt=demo || !strokes.length || done ? Infinity : time+5
}
function idleFish() {
  free=Array.from({length:36},(_,i)=>({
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
  free=visible.filter((f,i)=>i%Math.max(1,Math.ceil(visible.length/40))===0)
    .map(f=>({x:f.px,y:f.py,a:f.heading,size:f.size,shade:f.shade,p:f.p}))
  release(visible.filter((f,i)=>i%Math.max(1,Math.ceil(visible.length/40))!==0))
  school=[]
}
function createFish(x,y,a,spread) {
  const z=random(),side=x+W*(random()-.5)<W/2?-1:1
  const nearest=free.length && (school.length<3 || random()<.23) ? free.splice(free.reduce((best,f,i)=>
    hypot(f.x-x,f.y-y)<hypot(free[best].x-x,free[best].y-y)?i:best,0),1)[0] : null
  const deep=!nearest && random()<.72
  const group=Math.floor(school.length/8)
  const sx=nearest?nearest.x:deep?x+sin(group*7)*102+random()*36-18:side<0?-28:W+28
  const sy=nearest?nearest.y:deep?y+cos(group*7)*85+random()*40-20:
    Math.max(10,Math.min(H-10,y+random()*300-150))
  const distance=hypot(sx-x,sy-y)
  const f={x,y,a,z,sx,sy,deep,bank:0,reveal:time,offset:(random()+random()-1)*spread,
    shade:nearest?nearest.shade:z<.2?2:z<.52?1:0,
    p:nearest?nearest.p:random()*tau, size:nearest?nearest.size:7+random()**2*14,
    start:time+(nearest?0:random()*.34),duration:.58+distance/290+random()*.26,
    bend:sin(group)*Math.min(72,distance*.35),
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

// The route map is rebuilt on pen-up, never while a stroke is being sampled.
let routes=new Map(), replayEnd=0, revealEnd=0, replayStart=0
function follow(f,dt) {
  const s=f.stroke, route=routes.get(s)
  if(!route || time<revealEnd) return
  const {path,offset,flipped}=route
  const sign=(f.backward?-1:1)*(flipped?-1:1)
  const origin=offset+(flipped?s.distance-f.at:f.at)
  f.travel=(f.travel||0)+dt*(demo?15:9)
  const dist=origin+sign*f.travel
  const here=locate(path,dist), ahead=locate(path,dist+sign*4)
  const target=atan2(ahead[1]-here[1],ahead[0]-here[0])
  const delta=atan2(sin(target-f.a),cos(target-f.a))
  const turn=Math.max(-3.9*dt,Math.min(3.9*dt,delta))
  f.a+=turn
  f.bank+=(turn/Math.max(dt,.001)*.19-(f.bank||0))*Math.min(1,dt*10)
  // A small rounded arc replaces the instantaneous reversal at a free end.
  const dx=here[0]-f.x,dy=here[1]-f.y
  // A new stroke can extend a route after this fish has already turned around.
  // Catch up gradually instead of jumping across the new junction.
  const k=Math.min(1,dt*32,dt*24/Math.max(.001,hypot(dx,dy)))
  f.x+=dx*k
  f.y+=dy*k
}
function schedule(animate) {
  const timeline=new Map()
  let clock=0,previous=0
  for(const s of strokes) for(const p of s.points) {
    if(previous) clock+=Math.max(.001,Math.min(.38,(p[3]-previous)/1000))
    previous=p[3]
    timeline.set(p,clock)
  }
  const scale=clock?Math.min(4,Math.max(2,Math.min(10,clock))/clock):1
  replayStart=time
  revealEnd=animate?time+clock*scale:0
  replayEnd=animate?revealEnd+3.1:0
  for(const f of school) {
    const s=f.stroke, points=s.points
    let i=1
    while(i<points.length && points[i][2]<f.at) i++
    let t=timeline.get(points[0])
    if(i<points.length) {
      const a=points[i-1],b=points[i]
      t=timeline.get(a)+(timeline.get(b)-timeline.get(a))*(f.at-a[2])/(b[2]-a[2])
    }
    if(animate) {
      f.reveal=time+t*scale
      f.start=f.reveal+f.z*.13
    } else {f.reveal=time-5;f.start=time-4}
  }
}
function seed(s) {
  const f=createFish(s.points[0][0],s.points[0][1],0,6)
  f.owner=f.stroke=s
  f.at=0
}
function populate(mode='still') {
  school=[]
  free=[]
  departing=[]
  const total=strokes.reduce((n,s)=>n+s.distance,0)
  spacing=Math.max(demo?1.95:3.6,total/Math.max(1,cap*.76-strokes.length))
  for(const s of strokes) {
    s.step=s.next=spacing
    s.points[0][2]=0
    seed(s)
    for(let i=1;i<s.points.length;i++) feed(s.points[i-1],s.points[i],s)
    s.distance=last(s.points)[2]
  }
  routes=connect(strokes)
  if(!strokes.length) idleFish()
  if(mode!=='intro') schedule(mode==='process')
  controls()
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
function render(dt) {
  ctx.clearRect(0,0,W,H)
  if(surface.ready) ctx.drawImage(surface,0,0,W,H)
  light(time)
  garden(time)
  distanceFish(dt)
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
  if(strokes.length && free.length && pointer===null && (done || time>autoAt-4)) {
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
    if(time<f.reveal) {settled=false; continue}
    const u=Math.min(1,Math.max(0,(time-f.start)/f.duration))
    const arrival=f.start+f.duration
    const settle=Math.min(1,Math.max(0,(time-arrival)/.38))
    if(settle<1) settled=false
    if(!settle) bait(f,u)
    if(time<f.start) continue
    if(f.stroke && !(pointer!==null && f.stroke===strokes[strokes.length-1])) {
      if(u===1) follow(f,dt)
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
      swim(tx,ty,heading,f.size*(demo?1.13:.92),f.shade,time*10+f.p,.81+.18*cos(wave),f.bank)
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
    const depth=f.deep ? .18+.82*v : 1
    swim(x,y,angle,f.size*(demo?1.13:.92)*depth,f.shade,time*10+f.p,(.81+.18*cos(wave))*depth*depth)
  }
  if(!done && !eraser && !panel && settled && !departing.length && pointer===null && time>autoAt) {
    stage.classList.add('view')
    autoAt=Infinity
  }
  ctx.globalAlpha=1
}
function frame(ms) {
  if(!exporting) {
    const dt=Math.min(.05,Math.max(0,ms/1000-time))
    time=ms/1000
    render(dt)
    if(done && replayEnd && time>=replayEnd) {
      replayEnd=0
      showResult()
    }
  }
  requestAnimationFrame(frame)
}
