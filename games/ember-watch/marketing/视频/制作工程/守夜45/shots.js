import {createSupportAlly,createFrostHunterVisual,createSpikeBarricadeVisual,createFrostSpearMesh} from '../../../../src/roguelike.js'
let icons=new Image();icons.src=window.icons;window.ready=Promise.all([window.ready,icons.decode()])
const frost=createFrostHunterVisual(),bow=createSupportAlly('arbalest'),drum=createSupportAlly('drummer')
const posts=[torch,frost,bow,drum],postXY=[[2.65,1.55,.1],[-2.65,1.55,.1],[-4.35,2.24,-.86],[4.35,2.24,-.86]]
const fence=createSpikeBarricadeVisual().root
scene.add(fence)
for(let j=0;j<4;j++){
 let model=posts[j];if(j)scene.add(stationWatcher(model,V(...postXY[j])))
 let badge=new T.Mesh(new T.OctahedronGeometry(.131),new T.MeshBasicMaterial({color:[0xff9e3f,0x37ddff,0xffe6b1,0xeb88ff][j]}))
 model.root.add(badge);badge.position.set(0,-.46,.589)
 let lantern=glow([0xff560b,0x19acff,0xff9913,0xa239ff][j],1.38)
 badge.add(lantern);lantern.position.z=.1
}
const sign=x=>Math.sign(x),bounds=(a,b,x)=>ease((x-a)/(b-a))
const armOf=m=>m.root.children[0].children.find(x=>x.isGroup)
function post(i,h=1,attack=0){
 let m=posts[i],p=m.root,s=postXY[i]
 p.visible=h>0;p.position.set(s[0],s[1]-3.6*(1-h),s[2]);p.rotation.y=sign(s[0])*.25
 p.scale.setScalar(1.14);p.children[0].scale.setScalar(.99)
 m.update(delta,t)
 let a=armOf(m)
 a.rotation.x=i===3?.42+.73*sin(13.4*t):1.46*sin(PI*cl(attack))+.08*sin(t*4)
 m.root.children[0].rotation.x=.07*sin(7*t+i)+.14*attack
 if(i<2)a.children.at(-1).visible=attack<.46
}
const bolt=createFrostSpearMesh();scene.add(bolt)
const arrow=createSpearMesh();scene.add(arrow)
const streams=[0xff8024,0x48eaff,0xffc442,0xffe7b5,0xffe7b5,0xffe7b5].map(c=>{
 let m=new T.Mesh(new T.CylinderGeometry(.003,.042,1,6),new T.MeshBasicMaterial({color:c,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
 scene.add(m);return m
})
const up=V(0,1,0)
function beam(i,a,b,w=1){
 let m=streams[i];m.visible=true;m.position.lerpVectors(a,b,.5)
 m.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());m.scale.set(w,a.distanceTo(b),w)
}
function launch(i,a,b,u,arc=.2,size=1){
 if(u<0||u>=1)return
 let path=f=>a.clone().lerp(b,f).add(V(0,arc*4*f*(1-f),0))
 let p=path(u),m=[thrown,bolt,arrow][i]
 m.visible=true;m.position.copy(p);m.scale.setScalar(size);m.lookAt(path(u+.05))
 if(!i)m.rotateX(-.76+u*6)
 beam(i,p,path(Math.max(0,u-.21)),size*1.57)
 fx.push([p,.46*size,i===1?'ice':null])
}
const firePatch=new T.Group();scene.add(firePatch)
const coal=new T.Mesh(new T.PlaneGeometry(7.8,5.25),new T.MeshBasicMaterial({color:0x721512,transparent:true,map:shade,opacity:.97,depthWrite:false}));coal.rotation.x=-PI/2;firePatch.add(coal)
const coals=Array.from({length:116},(_,i)=>{let m=new T.Mesh(shardGeo,materials[i%3]);firePatch.add(m);return [m,rand()*5.22-2.61,rand()*3.4-1.7,rand(),rand()]})
const flames=Array.from({length:83},(_,i)=>{
 let a=rand()*TAU,r=rand()**.55, c=new T.Group();firePatch.add(c)
 c.position.set(3.1*r*cos(a),0,2.02*r*sin(a))
 for(let j=0;j<2;j++){
 let m=new T.Mesh(shardGeo,new T.MeshBasicMaterial({color:j?0xffe275:i%2?0xfb3f0b:0xff7609}));c.add(m)
 m.position.set(0,j?.165:.25,j?.11:0);m.scale.set(j?.114:.185,j?.27:.48,j?.112:.18)
 }
 if(i%3===0){let a=glow(0xff5a11,2.42);c.add(a);a.position.set(0,.23,.28)}
 return [c,.55+rand()*.83,r]
})
function fire(dt,x=0,z=-11,r=1){
 if(dt<0)return
 firePatch.visible=true;firePatch.position.set(x,.06,z)
 firePatch.scale.setScalar(r*(.37+.63*dec(dt*2.3)))
 for(let [m,x,z,b,c] of coals){let q=(b+dt*(.68+c*.82))%1;m.position.set(x+q*.43,.17+q*(1.8+.82*c),z);m.scale.setScalar((1-q)*.059);m.scale.y*=1.91}
 for(let [o,h,k] of flames){
 let v=sin(t*11+o.id)*.26+sin(t*18+o.id*3)*.16
 o.scale.y=(h+v)*dec((dt-.094*k)*5);o.rotation.z=.22*sin(o.id-t*9)
 }
 lit(V(x,.9,z),19+5*sin(t*12),0xff6717)
}
let useOld=false
function reset(){
 for(let m of posts){m.root.visible=false;m.root.scale.setScalar(1);m.root.children[0].scale.setScalar(.78);m.root.children[0].rotation.x=0}
 for(let o of [thrown,bolt,arrow,fence,firePatch,...streams])o.visible=false
 thrown.scale.setScalar(1);pool.scale.set(1,1,1)
 for(let v of [...pack,...kings])v.root.visible=v.floor.visible=false
 for(let o of spears)o.s.visible=false
 for(let {m} of bits)m.visible=false
 for(let {f,ring} of shocks)f.visible=ring.visible=false
 pool.visible=false;bi=si=0;flash=kick=scope=card=trail=title=heat=0;fx=[];light.intensity=0;useOld=false
 scene.fog.density=.034;land.rotation.y=0;land.position.z=0;sky.scale.set(1.07,1,1);sky.position.set(0,38,-85)
}
function legacy(time,factor=1){
 let prev=t,pre=delta;t=time;delta*=factor;action();t=prev;delta=pre;useOld=true
}
function first(){
 if(t<.8){legacy(t*1.06,1.06);return}
 let v=cl((t-2.75)/1.6),hang=cl((t-.8)/1.95),dt=t-4.35
 let z=-2.4-.95*hang-13*v, y=1.65+.29*hang+.85*sin(v*PI)-.56*v
 const spread=dec((t-2.66)/.69)
 for(let i=-1;i<=1;i++){
  let x=i*2.57,drift=dt>0?0:(1-v)*-5.5-.4*(1-hang)
  run(pack[i+1],x,-17.66+drift,1.46,-.08*i,dt,t<2.76?.09:1)
  if(dt<0&&(i===0||spread>0)){
   let pt=V(x*(.32+.68*v)*spread,y-.11*Math.abs(i),z+.28*Math.abs(i))
   let tip=spear(i+1,pt,V(i*.13,.05+.12*cos(v*PI),-1),1.08,.44+3.55*spread)
   fx.push([tip,.8])
  }
  hit(V(x,1.46,-16.61),dt,1,0,100)
 }
 for(let i=3;i<13;i++)run(pack[i],(i%2?1:-1)*(1.33+i%3),-19-1.27*i-4*(1-v)+3*cl(dt),1.3,0,-1,t<2.75?.1:1)
 let dive=ease(v),pan=ease((t-.8)/.39)
 camera(V((-.42-.95*pan+.24*hang)*(1-dive),y+.48+6.25*dive,z+2.41+4.39*dive),V(0,y+.05-1.7*dive,z-.38-1.28*sin(PI*v)),42+6*dive,-.12*sin(hang*PI)-.11*sin(v*PI))
 lit(V(0,y+.6,z),dt<0?4:47*exp(-dt*6))
 trail=t>=2.78
}
function camp(){
 const u=t-5,f=ease((u-2.77)/1.28)
 legacy(8.52+f*.48)
 torch.root.rotation.y=-.72+.51*(1-f);torch.root.children[0].rotation.y=.11*sin(2*t)
 camera(V(-3+f*1.22,3.63+.055*sin(2*t),-10.61+.66*f),V(-3+.35*f,3.68-.05*(1-f),-6),33-2*f,.039*f)
 heat=1
}
function rescue(){
 let u=t-10
 let fireball=cl(u/.642),pull=ease((u-1.81)/1.25)
 camera(V(.2-1.1*sin(u*1.51),2.6+3.75*pull,3.4+5.5*pull),V(-.48,.93,-9),53-.8*u)
 for(let i=0;i<12;i++){
  let leader=i===0,lag=leader?t-10.64:i===1?t-12.79:-1
  let z=leader?-9.42+ Math.min(0,lag)*5:i===1?-13.75+2.8*u:-17.6-i*1.13+u*4
  run(pack[i],leader?0:i===1?-1.26:sin(i*47)*3.3,z,1.46,-.05,lag)
 }
 launch(0,V(2.65,2.93,.12),V(0,1,-8.65),fireball,1.32,1.35)
 hit(V(0,1.22,-8.65),t-10.64,1.22)
 if(u>.72&&u<1.32){for(let i=-1;i<=1;i++){
  let h=(u-.72)/.6;spear(i+1,V(i*2.1*h,2.34+sin(h*PI)*1.19-h,-12*h+1.1),V(.15*i,-.14,-1),1.11,3.8)
 }}
 post(0);post(1,dec((t-12.11)*2.33),cl((t-12.28)/.45))
 launch(1,V(-2.62,2.83,0),V(-1.23,1.26,-5.25),(t-12.42)/.37,.4,1.3)
 hit(V(-1.23,1.24,-5.25),t-12.79,.89,1)
}
function army(elite=false){
 let u=t-13,full=t>=21,base=elite?33:13
 let f=elite?1:cl(u/10),k=t-base
 let pose=elite?ease(k/.95):0
 camera(V(.18*sin(k*1.66)*(1-pose),mix(6.35,2.66,pose),mix(8.95,3.86,pose)),V(0,1,-8.8),mix(49,56,pose))
 let clock=elite?t-33:u+.7*cl((u-1.4)/4.8)+.83*cl((u-4)/2.8)
 let speed=elite?1:1+.35*f
 for(let j=0;j<4;j++){
  let h=elite?1:dec((t-[5,12,15.87,18.13][j])*2.55)
  let a=elite?cl((k-[1.72,1.04,.82,0][j])/.38):cl(((clock+[0,.83,1.36,.12][j])%1.51)/.355)
  post(j,h,a)
 }
 let b=elite?1:dec((t-15.02)/.45);fence.visible=b>0;fence.scale.y=b
 let p=elite?1:dec((t-16.91)/.67);pool.visible=p>0;pool.scale.set(p,1,p)
 let fill=elite?22:Math.floor(9+f*14)
 for(let j=0;j<fill;j++){
   let cycle=(clock*(.95+.041*(j%4))+j*1.281)%4.66,dist=cycle*5.4
   let x=sin(j*2.391+.32)*3.52+cos(j*2.4+t*1.33)*.36
   let z=elite?-12-.6*j+2.39*k:-32.4+Math.min(24,dist)
   let dt=elite?-1:cycle-4.34
   run(pack[j],x,z,1.11+.14*(j%3),-.05*x,dt,speed*(z>-15?.65:1.25))
   if(!elite&&dt>=0)hit(V(x,1.12,z+.75),dt,.53,j%3===1,32)
 }
 for(let j=0;j<3;j++){
   if(!posts[j].root.visible)continue
   let dt=elite?k-[1.86,1.19,1][j]:(clock+[0,.83,1.36][j])%1.51-.155
   let to=V(j===1?-1.47:j===0?.28:2.2,1.1,-10.11)
   let from=V(postXY[j][0],postXY[j][1]+1.24,0)
   let d=elite?[1.29,.65,.53][j]:[.96,.67,.56][j]
   launch(j,from,to,dt/d,j? .53:2.88,1.27)
   if(dt>=d)hit(to,dt-d,.7,j===1,41)
 }
 let dur=t>14.66?.87:1.28
 let f0=elite?(k-1.18)/.62:(clock%dur)/dur
 if(elite&&f0<0){
  let focus=V(0,1.34,-9.33)
  if(k>.71){let tip=spear(0,V(.71,1.92,2.66),V(-.27,.18,-1),1.2);scope=[focus,cl((k-.72)/.42)];fx.push([tip,.6])}
 }else if(f0<=.86){
  let a=f0/.86
  for(let i=-1;i<=1;i++){
   let v=V(i*1.78*a,2.62-1.36*a+1.2*sin(PI*a),2.82-14*a)
   let tip=spear(i+1,v,V(.13*i,.22*cos(a*PI)-.12,-1),1.13,2.4)
   fx.push([tip,.42])
  }
 }
 if(elite)for(let j=-1;j<=1;j++)hit(V(j*1.75,1.26,-10.66),k-1.71,.9,0,76)
 if(!elite&&t>17.98){let k=(t-18.1)%.61;hit(V(4.3,3.5,-.84),k,.48,0,26,true)}
}
function pierce(){
 legacy(5.5+(t-19.18)*1.61,1.61)
}
function crossbow(u){
 let z=-4.7-5.1*u
 for(let i=0;i<4;i++){
 let dt=u-.31-.5*i,z0=-4.7-5.1*(.31+.5*i)
 run(pack[i],0,z0-.88+Math.min(0,dt)*2.05,1.23,.04,dt,1)
 hit(V(0,1.32,z0),dt,.67,0,90)
 }
 for(let i=5;i<10;i++)run(pack[i],-3.5,-16-i*1.73+u*2.35,1.33)
 arrow.visible=true;arrow.scale.setScalar(.71);arrow.position.set(0,1.25,z+.54);arrow.lookAt(0,1.23,z-1.4)
 beam(2,V(0,1.23,z),V(0,1.26,z+5),1.33)
 fx.push([V(0,1.26,z),.78]);lit(V(0,1.19,z),7)
 camera(V(5.34,1.15+.46*sin(u*2),z+1.8),V(0,1.16,z-.46),39,-.069)
}
function tar(u){
 let dt=u-.58
 for(let i=0;i<14;i++){
 let lag=dt-.29*i,x=sin(i*41)*2.4,z=-11.4+Math.min(lag,0)*3.8
 run(pack[i],x,z,1.22,-x*.08,lag)
 if(lag>0)hit(V(x,.74,z),lag,.6,0,44)
 }
 launch(0,V(2.5,3.62,-4.8),V(0,.5,-11),u/.58,.95,1.25)
 hit(V(0,.33,-11),dt,1.2,0,109)
 fire(dt)
 camera(V(2.7*cos(.84*u),4.6-.42*sin(u*1.2),-2.83-1.2*sin(.58*u)),V(0,.93,-12),44,.035*cos(1.7*u))
}
function finish(){
 let u=t-35,dt=u-1.52
 pool.visible=true
 for(let i=0;i<18;i++){
  let a=i*2.399,rad=i**.67*.66,lag=Math.max(0,rad-.33)*.108,x=cos(a)*rad,z=-12+sin(a)*rad+Math.min(dt,0)*1.83
  run(pack[i],x,z,1.24,-x*.06,dt-lag,.56)
  if(dt<lag+.1)fx.push([V(x,.18,z),.59,'ice'])
  if(i<5)hit(V(x,.86,z),dt-lag,.94,0,59,true)
 }
 let h=ease((u-.14)/1.86)
 launch(0,V(2.35,3.96,-1),V(0,.46,-12),u/1.52,1.31,1.49)
 if(dt>-.18)fire(dt+.18,0,-12,1.45)
 hit(V(0,.5,-12),dt,2.22,1,389,true)
 hit(V(0,.57,-12),dt-.16,2.52,0,120,true)
 camera(V(1.79-6.5*h,4.9+7*h,-.18-4*h),V(1.52*(1-h),1+2*(1-h),-6.18-h*5.97),45-7*h+7*dec(dt),-.205+.31*h)
 if(dt>0)lit(V(0,1.42,-12),149*exp(-dt*4.4)+13,dt<.68?0x54ddff:orange)
}
function king(){
 let u=t-38,v=ease((u-.31)/1.2),a=ease((u-2.76)/1.17)
 let z=-22+u*3.25
 for(let i=-1;i<=1;i++)run(kings[1+i],i*(4.3+10.4*(1-v)),z-Math.abs(i)*(1.2+4*(1-v)),2.05-.28*Math.abs(i),-i*.1,-1,.83)
 for(let i=0;i<7;i++)run(pack[i],(i%2?-1:1)*(.96+i%3*1.68),z-4-.7*i,1.48)
 lit(V(0,1.43,z+2.8),4.8,0xff430a)
 camera(V(1.64*(1-v),.8+1.48*a,z+10.8+2*v-4.6*a),V(0,2.32,z),36+8*v-5*a,.053*(1-v))
 if(u>3.04){
 let r=cl((u-3.04)*1.6),f=cl((u-3.82)*4)
 let p=V(.81-.26*r,1.14+.68*r,cam.position.z-1.14)
 if(f>0)for(let i=-1;i<=1;i++)spear(i+1,V(i*3.25*f,1.85+sin(PI*f),p.z-6*f),V(.4*i,.1,-1),1.11,2.4)
 else{let tip=spear(0,p,V(-.26,.15,-1),1.23);fx.push([tip,.75]);scope=[V(0,2.25,z+2),r]}
 }
}
