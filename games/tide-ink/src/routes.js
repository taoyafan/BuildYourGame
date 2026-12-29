// Geometry is separate from the user's ordered pen strokes and their timestamps.
const last = list => list[list.length-1]
const gap = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1])
function makeStroke(points) {
  const s={points:[],distance:0}
  for(const p of points) {
    const d=s.points.length ? gap(p,last(s.points)) : 0
    if(!d && s.points.length) continue
    s.distance+=d
    s.points.push([p[0],p[1],s.distance,p[3]||0])
  }
  return s
}

function connect(paths) {
  const tips=[], candidates=[], routes=new Map()
  for(const s of paths) {
    if(!s.distance) continue
    const ends=[0,1].map(end=>{
      const n=s.points.length, p=s.points[end?n-1:0], q=s.points[end?n-2:1]
      return {s,end,p,dx:(p[0]-q[0])/gap(p,q),dy:(p[1]-q[1])/gap(p,q)}
    })
    for(const a of ends) {
      for(const b of tips) {
        const d=gap(a.p,b.p)
        if(d>11 || (b.s===s && s.distance<32)) continue
        // At a shared junction prefer tangent continuity. Interior crossings never branch.
        const dot=a.dx*b.dx+a.dy*b.dy
        if(dot>.85 && d>2) continue
        candidates.push({a,b,cost:d+5*(1+dot)})
      }
      tips.push(a)
    }
    ends[0].other=ends[1]
    ends[1].other=ends[0]
  }
  candidates.sort((x,y)=>x.cost-y.cost)
  for(const {a,b} of candidates) {
    if(a.link || b.link) continue
    a.link=b
    b.link=a
  }
  // Start at free ends, then visit remaining closed cycles.
  for(const origin of tips.filter(t=>!t.link).concat(tips)) {
    if(routes.has(origin.s)) continue
    const path={points:[],distance:0,closed:false}
    function add(p) {
      const d=path.points.length?gap(last(path.points),p):0
      if(!d && path.points.length) return
      path.distance+=d
      path.points.push([p[0],p[1],path.distance])
    }
    let tip=origin
    while(tip && !routes.has(tip.s)) {
      add(tip.p)
      const offset=path.distance
      const s=tip.s
      for(let i=1;i<s.points.length;i++) add(s.points[tip.end?s.points.length-1-i:i])
      routes.set(s,{path,offset,flipped:!!tip.end})
      tip=tip.other.link
    }
    if(tip===origin) {add(origin.p);path.closed=true}
  }
  return routes
}

function locate(path,distance) {
  const {points,distance:len,closed}=path
  const period=closed?len:2*len
  const d=((distance%period)+period)%period
  const pos=d>len?period-d:d
  let lo=0,hi=points.length-1
  while(hi-lo>1) {
    const mid=(lo+hi)>>1
    if(points[mid][2]<=pos) lo=mid
    else hi=mid
  }
  const a=points[lo], b=points[hi], u=(pos-a[2])/(b[2]-a[2])
  return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]
}

// Split only the area swept by the eraser, retaining timing for every surviving piece.
function cut(paths,a,b,changes) {
  const dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy
  const inside=p=>{
    const u=length2?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length2)):0
    return Math.hypot(p[0]-a[0]-dx*u,p[1]-a[1]-dy*u)<15
  }
  const kept=[]
  for(const s of paths) {
    const pieces=[]
    let part=[],hit=false
    function savePart() {
      if(part.length) pieces.push({from:part[0][2],to:last(part)[2],stroke:{...makeStroke(part),nib:s.nib,group:s.group}})
      part=[]
    }
    function visit(p) {
      if(!inside(p)) {part.push(p);return}
      hit=true
      savePart()
    }
    visit(s.points[0])
    for(let i=1;i<s.points.length;i++) {
      const p=s.points[i-1], q=s.points[i], n=Math.ceil(gap(p,q)/4)
      for(let j=1;j<=n;j++) {
        const t=j/n
        visit(j===n?q:[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t,p[3]+(q[3]-p[3])*t])
      }
    }
    if(!hit) kept.push(s)
    else {
      savePart()
      changes.set(s,pieces)
      for(const piece of pieces) kept.push(piece.stroke)
    }
  }
  return kept
}
