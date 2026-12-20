import * as T from '../../../../node_modules/three/build/three.module.min.js'
import {createProceduralWolf} from '../../../../src/wolf.js'
import {buildSnowOutpostScene,buildBattleRoute} from '../../../../src/scene.js'
import {createSpearMesh} from '../../../../src/spear.js'
import {stationWatcher} from '../../../../src/watchers.js'
import {createTorchThrowerVisual,createTorchMesh,createFrostPoolVisual} from '../../../../src/roguelike.js'
const V=(...p)=>new T.Vector3(...p), {sin,cos,PI,exp,pow}=Math,TAU=2*PI
let seed=8114;Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const rand=Math.random,cl=x=>Math.min(1,Math.max(x,0)),mix=(a,b,s)=>a*(1-s)+b*s, ease=t=>cl(t)**2*(3-2*cl(t)),dec=t=>1-(1-cl(t))**4
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false,powerPreference:'high-performance'})
const W=window.width||1920,H=W*9/16,scale=W/1920
renderer.setSize(W,H)
const cv=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const out=cv(W,H),g=out.getContext('2d',{alpha:false}),low=cv(384,216),lg=low.getContext('2d')
let art=new Image();art.src=window.banner;window.ready=art.decode()
const scene=new T.Scene(),cam=new T.PerspectiveCamera(44,16/9,.035,180)
const land=new T.Group();scene.add(land)
const env=buildSnowOutpostScene(land)
scene.background=land.background;scene.fog=land.fog
const setPost=buildBattleRoute(land);setPost(2)
const sky=land.getObjectByName('night-sky')
sky.position.y=38;sky.scale.x=1.07
const fill=new T.HemisphereLight(0xaccdff,0x603757,.62);scene.add(fill)
const back=new T.DirectionalLight(0xc2f3ff,1.88);back.position.set(6,7,-14);scene.add(back)
const light=new T.PointLight(0xff922e,10,10);scene.add(light)
const glow=(col,r=1)=>{let s=new T.Sprite(new T.SpriteMaterial({map:halo,color:col,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false}));s.scale.setScalar(r);return s}
function fadeMap(stops) {let c=cv(128,128),p=c.getContext('2d'),gra=p.createRadialGradient(64,64,0,64,64,64);stops.forEach(([at,v])=>gra.addColorStop(at,'rgba(255,255,255,'+v+')'));p.fillStyle=gra;p.fillRect(0,0,128,128);return new T.CanvasTexture(c)}
const halo=fadeMap([[0,1],[.07,.76],[.16,.40],[.32,.16],[.62,.047],[1,0]]),shade=fadeMap([[0,.91],[.35,.72],[.75,.21],[1,0]])
const wolf=(king=false)=>{
 const v=createProceduralWolf({variant:king?'boss':'normal',enableEyeLight:false})
 scene.add(v.root)
 const eyes=[];v.root.traverse(o=>{if(o.material?.emissiveIntensity>2.9)eyes.push(o)})
 for(let eye of eyes){const a=glow(king?0xff3b08:0x00e6ff,.39);eye.add(a);a.position.z=.025}
 const floor=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x06102b,map:shade,transparent:true,depthWrite:false}));floor.rotation.x=-PI/2;scene.add(floor)
 v.update(rand()*.41);return {...v,floor,king}
}
let pack=Array.from({length:15},()=>wolf()),kings=[wolf(true),wolf(true),wolf(true)]
let delta=0,t=0
function run(v,x,z,s=1,a=0,hit=-1,rate=1){
 if(hit>.285)return
 let r=v.root,u=cl(hit/.28)
 v.update(delta*rate,'run',{speed:v.king?8.4:13})
 v.hitPose(sin(u*PI),x>0?1:-1)
 v.setFlash(hit<0?0:exp(-hit*18))
 let f=v.floor; r.visible=f.visible=true
 f.position.set(x,.031,z-.12);f.scale.set(s*1.86,s*3,1);f.material.opacity=.86*(1-u)
 r.rotation.set(-.35*u,a,.28*u);r.position.set(x+.18*u,.55*u,z-u*.95);r.scale.setScalar(s*(1-u*u))
}
const torch=createTorchThrowerVisual();scene.add(torch.root)
const pool=createFrostPoolVisual();scene.add(pool)
stationWatcher(torch,V(-3,2.85,-6))
const torso=torch.root.children[0]
function facePart(x,y,z,rx,ry,rz,col){
 let m=new T.Mesh(new T.DodecahedronGeometry(1,0), new T.MeshBasicMaterial({color:col}))
 m.scale.set(rx,ry,rz);m.position.set(x,y,z);torso.add(m)
}
facePart(0,1.34,-.215,.19,.163,.093,0x241e31)
for(let i of [-1,1])facePart(.064*i,1.35,-.303,.025,.042,.018,0xffe688)
const thrown=createTorchMesh();scene.add(thrown);thrown.add(glow(0xff740d,1.2));thrown.children.at(-1).position.z=.51
const orange=0xff8724
const spears=Array.from({length:3},()=>{
 const s=createSpearMesh({charged:true})
 const tip=glow(orange,.95);tip.position.z=.95;s.add(tip)
 const blaze=glow(0xff9c24,.36);blaze.position.z=.89;s.add(blaze)
 const steel=new T.MeshStandardMaterial({color:0xeec28a,metalness:.63,roughness:.36})
 for(let j=0;j<11;j++){let ring=new T.Mesh(new T.CylinderGeometry(.031,.032,.016,9),steel);ring.rotation.x=PI/2;ring.position.z=[-.65,-.33,-.3,.12,.16,.55,.58,.61,.64,.67,.68][j];s.add(ring)}
 s.children[0].material.color.setHex(0xae4924)
 let trails=[]
 for(let [w,c,op] of [[.031,0xfffbd4,1],[.07,0xff9116,.65],[.14,0xff6611,.12]]){
 let m=new T.Mesh(new T.CylinderGeometry(w*.24,w,1,5),new T.MeshBasicMaterial({color:c,transparent:true,opacity:op,blending:T.AdditiveBlending,depthWrite:false}))
 s.add(m);m.rotation.x=-PI/2;trails.push(m)
 }
 scene.add(s);return {s,tip,trails}
})
function spear(i,p,d,size=1,len=0){
 let {s,tip,trails}=spears[i];s.visible=true;s.position.copy(p);s.scale.setScalar(size);s.lookAt(p.clone().add(d));tip.material.opacity=.45+.12*sin(t*20)
 trails.forEach(m=>{m.visible=len>0;m.position.z=.42-len/2;m.scale.y=len})
 return p.clone().addScaledVector(d.clone().normalize(),size*.95)
}
const shardGeo=new T.OctahedronGeometry(1)
const materials=[0xffbe37,0xff5b12,0xfffbd7,0x42d6ff,0x9ffbff,0x299cff].map(color=>new T.MeshBasicMaterial({color}))
const bits=Array.from({length:700},(_,i)=>{const m=new T.Mesh(shardGeo,materials[i%3]);scene.add(m);return {m,ang:TAU*rand(),h:rand(),d:rand(),q:rand(),sz:rand()}})
const shocks=Array.from({length:10},()=>{const f=glow(orange,5);scene.add(f);const ring=new T.Mesh(new T.RingGeometry(.974,1,72),new T.MeshBasicMaterial({color:0xffc15e,side:T.DoubleSide,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));scene.add(ring);return {f,ring}})
let bi,si,flash,kick
function hit(pt,dt,r=1,ice=0,n=110,plane=false){
 if(dt<0||dt>1.1)return
 let {f,ring}=shocks[si++],u=dec(dt*1.65)
 f.visible=ring.visible=true;f.position.copy(pt);f.position.z+=.23;f.scale.setScalar((2+u*7)*r);f.material.opacity=1.75*exp(-dt*6.4);f.material.color.setHex(ice?0x48d6ff:orange)
 ring.material.color.setHex(ice?0x88faff:0xffbf57);ring.material.opacity=.84*(1-u)
 ring.position.copy(pt);ring.rotation.x=plane?-1.48:-.56;ring.scale.setScalar((.16+u*2.95)*r)
 flash=Math.max(flash,.32*exp(-dt*18));kick=Math.max(kick,exp(-dt*11))
 for(let i=0;i<n;i++){
 let {m,ang,h,d,q,sz}=bits[bi++%700],k=dt/(.29+q*.78)
 if(k>=1)continue
 let rad=r*(1-exp(-dt*4))*(.5+3.45*d),iceBit=ice&&i%4!==0
 m.visible=true;m.material=materials[(iceBit?3:0)+i%3]
 m.position.set(pt.x+cos(ang)*rad,pt.y+(h-.26)*1.48*rad-3.1*dt*dt,pt.z+sin(ang)*rad)
 let sz1=(.012+.052*sz)*r*(1-k*k)
 m.scale.set(sz1,sz1*(iceBit?5:3.6),sz1*.85);m.rotation.set(ang+dt*5,q*4+dt,-ang+1.4)
 }
}
const proj=v=>{let p=v.clone().project(cam);return [(p.x+1)*960,(1-p.y)*540]}
let shot,fx,title,scope,card,trail,heat
function camera(at,look,fov,roll=0){
 cam.position.copy(at);cam.fov=fov;cam.lookAt(look);cam.rotateZ(roll);cam.updateProjectionMatrix()
}
function lit(p,intensity,color=orange){light.position.copy(p);light.intensity=intensity;light.color.setHex(color)}
const haze=Array.from({length:210},()=>[rand()*1920,rand()*1080,rand(),rand()])
function action(){
 for(let v of [...pack,...kings])v.root.visible=v.floor.visible=false
 for(let o of spears)o.s.visible=false
 for(let {m} of bits)m.visible=false
 for(let {f,ring} of shocks)f.visible=ring.visible=false
 pool.visible=t>=10.5&&t<13.5;torch.root.visible=thrown.visible=false
 bi=si=0;flash=kick=0;scope=card=trail=title=heat=0;fx=[];light.intensity=0
 env.updateEnvironment(delta,t);land.visible=true
 setPost(t<5.5?2:t<8.5?5:t<13.5?1:10)
 scene.fog.density=.033
 scene.background=land.background
 let reverse=t>=8.5&&t<10.5;sky.scale.set(reverse?1.86:1.07,reverse?1.76:1,1);sky.position.y=reverse?70:38;sky.position.x=reverse?12:0;land.rotation.y=reverse?PI:0;land.position.z=reverse?-3:0
 if(t<1.5){
 let a=cl(t/.8),dt=t-1.08,fly=cl((t-.73)/.35)
 let z=-6.6+3.25*Math.min(t,1.08)
 run(pack[0],0,z,1.34,0,dt)
 for(let i=1;i<9;i++)run(pack[i],(i%2?1:-1)*(1.4+i%4*.51),z-1.3-i*1.59,1.28,i%2?-.1:.15)
 let focus=V(0,1.55,z+1)
 camera(V(.16*(1-a),2.2-.45*a,2.4-.9*a-.66*fly),focus,48-12*a+fly*9,.04*(1-a))
 let p=V(mix(.72,0,fly),mix(1.54-.18*a,1.51,fly)+.12*sin(fly*PI),mix(cam.position.z-.87,-1.84,fly))
 if(dt<.01){
 const tip=spear(0,p,V(-.31+.28*fly,.19-.21*fly,-1),1.08,fly*3)
 lit(tip,.94+a*1.4);fx.push([tip,.74]);scope=[focus,a]
 }else lit(V(0,1.4,z+1.4),32*exp(-dt*9))
 hit(V(0,1.46,z+1.1),dt,1.06)
 }else if(t<2.875){
 const u=t-1.5,f=dec(u*2.8);land.visible=false;scene.background=new T.Color(0x08172f)
 scene.fog.density=0;card=u
 camera(V(0,0,4.9-u*.42),V(0,0,0),34)
 for(let i of [-1,0,1]){
 let spread=i*dec((u-.18)*3.2),dir=V(.52+spread*.34,1-spread*.21,.19*cos(u*3))
 let p=V(1.02+spread*.64-(1-f)*1.22,-.15-(1-f)*2-.1*spread,-.38*Math.abs(i))
 const tip=spear(i+1,p,dir,i===0?1.25:1.02)
 fx.push([tip,.74])
 }
 lit(V(1,1,1),10)
 }else if(t<5.5){
 let u=t-2.875,dt=t-4.58,f=cl(u/1.705),v=dec((u-.05)*1.6)
 let z=-.25-f*14.6,y=2.3+1.42*sin(PI*f)-.88*f
 for(let i=-1;i<=1;i++){
 let x=i*2.43
 run(pack[1+i],x,-16.12+3.2*Math.min(dt,0),1.38,-i*.07,dt)
 hit(V(x,1.44,-15.03),dt,1.04,0,142)
 if(dt<0){
 let tip=spear(i+1,V(x*f,y-.2*Math.abs(i)*(1-f),z+.14*Math.abs(i)),V(x,4.46*cos(PI*f)-.88,-14.6),1.04,3.1+v)
 fx.push([tip,.95])
 }
 }
 for(let i=3;i<13;i++)run(pack[i],(i%2?-1:1)*(1.34+i%3*.85),-16.88-i*1.18+4.8*dt,1.28)
 lit(V(0,y+.48,z),dt<0?13:45*exp(-dt*5.8))
 let h=ease((u-.61)/1.38)
 camera(V(-2.8*(1-v)+h*1.6,y+.61+h*5.32,z+2.28+4*h),V(0,y-.32-h*1.2,z-1.42),49+6*v-7*h,-.19*(1-v)+.105*h)
 trail=1;title= [3.3,5.35,'一矛化三','三连齐射   /   满蓄释放']
 }else if(t<8.5){
 let u=t-5.5,z=-4-u*6.5
 for(let i=0;i<5;i++){
 let dt=u-.54-.48*i,z0=-4-6.5*(.54+.48*i)
 run(pack[i],0,z0-1.05+Math.min(0,dt)*2.1,1.36,0,dt)
 hit(V(0,1.43,z0),dt,.68+.078*i,0,105)
 }
 for(let i=5;i<10;i++)run(pack[i],-3.5,-i*3.6+u*3.7,1.35)
 const tip=spear(0,V(0,1.42,z+.81),V(0,-.015,-1),1.13,4.5);fx.push([tip,.86]);lit(tip,8)
 camera(V(4+sin(u*1.6),1.32+.64*cos(u*2),z+1.05+1.65*cos(u*1.5)),V(0,1.32,z-.45),37.5,.11-.12*u/3)
 title=[5.56,8.37,'穿星递增','连续贯穿，伤害递增']
 }
 else if(t<10.5){
 const u=t-8.5,f=cl((u-1.08)/.92)
 torch.root.visible=true;torch.root.position.set(-3,2.85,-6);torch.root.rotation.y=-.72
 if(u>=.99&&u-delta<.99)torch.triggerThrow()
 torch.update(delta,t)
 torch.root.children[0].children.find(c=>c.isGroup).children.at(-1).visible=u<1.08
 let p=V(-2.46+1.76*f,4.06+.78*sin(f*2.34),-6.15-2.21*f)
 if(u>=1.08){
 thrown.visible=true;thrown.position.copy(p);thrown.rotation.set(-1.25+f*8.8,-.55,.2)
 }
 lit(p,1.48);fx.push([f?thrown.localToWorld(V(0,0,.49)):p,f?.94:.37]);heat=1
 camera(V(-2.21+1.43*f,3.55+sin(u*2)*.24+.87*f*f,-9.22+.43*u-1.72*f),V(-2.52+1.55*f,3.58+f*1.21+.37*sin(PI*f),-6.2-1.82*f),36+14*f,.13*u-.15)
 title=[8.53,10.37,'火把掷手','同伴支援']
 }else if(t<13.5){
 const u=t-10.5,dt=u-1.65
 const r=cl(u/1.65)
 let p=V(-2.68*(1-r),1+(1-r)*3.3+sin(r*PI)*1.3,-6.8-5.2*r)
 if(dt<0){thrown.visible=true;thrown.position.copy(p);thrown.rotation.set(7.56+u*8.8,-.55,.2);fx.push([p,1.65]);lit(p,12)}
 for(let i=0;i<13;i++){
 let a=i*2.399,rad=i**.67*.73,lag=Math.max(0,rad-.6)*.091
 let x=cos(a)*rad,z=-12+sin(a)*rad+Math.min(dt,0)*1.5
 run(pack[i],x,z,1.26,-x*.06,dt-lag,.54)
 if(dt<lag+.1)fx.push([V(x,.12,z),.62,'ice'])
 if(i<5)hit(V(x,.86,z),dt-lag,.92,0,58,true)
 }
 hit(V(0,.4,-12),dt,1.94,1,293,true);for(let i=0;i<2;i++)run(pack[13+i],-1.3+2.6*i,-19.1+4.2*dt,1.42)
 if(dt>0)lit(V(0,1.6,-12),130*exp(-dt*4.5),0x54dfff)
 let s=ease(u/2.65)
 camera(V(-5+8.56*s,6.65+4.1*s,-1.45-2.5*s),V(-2*(1-r),.6+(1-r)*2.6,-11+4*(1-r)),46-12*r+8*dec(dt),-.18+.32*s)
 title=[10.68,13.45,'冰火骤裂','霜池减速，火焰引爆']
 }else{
 const u=t-13.5,r=cl(u/4)
 let z=-20+u*3.5
 for(let i=-1;i<=1;i++)run(kings[1+i],i*3.87,z-Math.abs(i)*1.42,2-.17*Math.abs(i),-i*.1,-1,.81)
 for(let i=0;i<9;i++)run(pack[i],(i%2?-1:1)*(.96+i%3*1.68),z-4-.7*i,1.48)
 lit(V(0,1.25,z+2.8),4,0xff3414)
 let d=dec((u-3.2)/.8)
 camera(V(3.7*cos(r*PI*.94)*(1-r),.52+1.26*r+.8*d,z+12-5.44*r-1.38*d),V(0,1.83+.45*d,z),41+5*sin(r*PI)-5*d,.105*(1-2*r))
 title=[13.54,16.67,'星辉岛挑战','三阶终局   ·   狼王狂潮']
 }
 cam.position.x+=kick*.079*cos(t*103);cam.position.y+=kick*.071*sin(t*122);cam.updateMatrixWorld()
}
const gold='#ffd881',pale='#fff7dd'
function line(x,y,x1,y1,col,w=2){g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.strokeStyle=col;g.lineWidth=w;g.stroke()}
function radial(x,y,r,rgb,op){const grd=g.createRadialGradient(x,y,0,x,y,r);grd.addColorStop(0,'rgba('+rgb+','+op+')');grd.addColorStop(.27,'rgba('+rgb+','+op*.39+')');grd.addColorStop(1,'rgba('+rgb+',0)');g.fillStyle=grd;g.fillRect(x-r,y-r,2*r,2*r)}
function flare(x,y,size,ice=false){
 g.save();g.globalCompositeOperation='lighter';g.translate(x,y);g.scale(size,size)
 const c=ice?'42,183,255':'255,121,15'
 radial(0,0,153,c,.58)
 g.scale(1,.049);radial(0,0,243,c,.5)
 g.restore()
}
function type(x,y,str,font,fill,align='left',space=0){
 g.font=font;g.fillStyle=fill;g.textAlign=align;g.letterSpacing=space+'px';g.fillText(str,x,y)
}
function label(x,y,head,sub,h=1){
 g.save();g.translate(x,y);g.scale(h,h)
 const grad=g.createLinearGradient(0,-95,0,8);grad.addColorStop(0,'#fffdef');grad.addColorStop(.6,'#ffe6a9');grad.addColorStop(1,'#ffb854')
 g.shadowColor='#020916';g.shadowBlur=16*scale;g.shadowOffsetY=4
 g.save();g.transform(1,-.028,-.136,1,0,0);type(-7,0,head,'106px STXingkai, KaiTi, serif',grad,'left',5);g.restore()
 let w=head.length*109
 line(3,30,w+23,30,'#efb25f',1.2)
 g.fillStyle=gold;g.beginPath();g.moveTo(0,30);g.lineTo(13,25);g.lineTo(29,30);g.lineTo(13,35);g.fill()
 type(3,89,sub,'bold 34px Microsoft YaHei',pale,'left',6);g.restore()
}
function graphics(){
 let end=t>=17.5
 if(!end){
 g.drawImage(renderer.domElement,0,0,1920,1080)
 lg.drawImage(renderer.domElement,0,0,384,216)
 g.save();g.globalCompositeOperation='screen';g.filter='blur('+7*scale+'px) contrast(165%) brightness(95%)';g.globalAlpha=.31;g.drawImage(low,0,0,1920,1080);g.restore()
 }else{g.drawImage(art,0,0,1920,1080)}
 if(card){
 g.save();g.globalCompositeOperation='screen'
 radial(1380,511,680,'20,100,183',.37)
 g.translate(1380,511);g.rotate(-.1*card)
 for(let i=0;i<108;i++){g.rotate(TAU/108);line(521,0,i%9===0?469:507,0,'#ffcc713d',i%9===0?3:1.4)}
 for(let r of [492,536]){g.beginPath();g.arc(0,0,r,0,TAU);g.lineWidth=1.4;g.strokeStyle='#f4c27b47';g.stroke()}
 g.restore()
 }
 for(let [p,k,what] of fx){let [x,y]=proj(p);flare(x,y,k,what==='ice')}
 let vg=g.createRadialGradient(960,501,359,960,500,1115);vg.addColorStop(0,'#02071400');vg.addColorStop(1,end?'#00071a27':'#02071dcc');g.fillStyle=vg;g.fillRect(0,0,1920,1080)
 g.save();g.globalCompositeOperation='lighter'
 for(let [a,b,d,h] of haze){
 let wind=card||heat||end
 let x=(a+t*(55+d*114))%1920,y=(1080*9+b+t*(wind?-1:1)*(73+h*126))%1080
 g.globalAlpha=.18+d*.57
 let s=.54+3*pow(h,6)
 if(trail){let k=.02+.04*d;line(x,y,x+(x-960)*k,y+(y-540)*k,'#b8e5ff88',s*.65)}
 else line(x,y,x+s,y+(wind?-1:1)*s*1.22,wind?'#ff9b39':'#d9f9ff',s)
 }
 g.restore()
 if(scope){
 let [[x,y],power]=[proj(scope[0]),scope[1]];g.save();g.translate(x,y)
 let r=45+49*(1-power);g.shadowBlur=7*scale;g.shadowColor='#392013'
 for(let i=0;i<4;i++){g.rotate(PI/2);line(r-8,0,r+13,0,pale,3);g.beginPath();g.arc(0,0,r,.19,.32+power*1.03);g.strokeStyle=gold;g.lineWidth=3;g.stroke()}
 g.fillStyle='white';g.fillRect(-3,-3,6,6);g.restore()
 }
 if(card){
 g.save();g.globalAlpha=dec(card*5);g.translate(182-88*(1-dec(card*4)),0)
 type(2,333,'射击肉鸽   /   本局强化','bold 36px Microsoft YaHei',gold,'left',8)
 label(0,545,'三连齐射','满蓄一掷，三矛齐发',1.69);g.restore()
 }
 if(title){
 let [s,e,h,sub]=title,a=dec((t-s)/.32)*ease((e-t)/.24)
 g.save();g.globalAlpha=a
 let gr=g.createLinearGradient(0,0,830,0);gr.addColorStop(0,'#000a20ac');gr.addColorStop(1,'#030b1f00')
 g.fillStyle=gr;g.fillRect(0,0,850,1080)
 label(110-(1-a)*92,842,h,sub,h.length>4?.86:.95)
 g.restore()
 }
 if(end){
 let a=dec((t-17.65)*2.2)
 g.globalAlpha=a;g.shadowBlur=13*scale;g.shadowColor='#000a22'
 type(490,593,'第一人称射击   ×   肉鸽构筑','bold 42px Microsoft YaHei',pale,'center',4)
 g.shadowBlur=0;g.globalAlpha=1
 }
 for(let cut of [1.5,2.875,5.5,8.5,10.5,13.5,17.5])if(t>=cut)flash=Math.max(flash,(cut===17.5?1:.32)*exp(-14*(t-cut)))
 if(flash>.01){g.fillStyle='rgba(255,239,193,'+flash+')';g.fillRect(0,0,1920,1080)}
}
window.frame=(tt,dt)=>{t=tt;delta=dt;g.setTransform(scale,0,0,scale,0,0);flash=0;fx=[];scope=card=title=heat=trail=0
 if(t<17.5){action();renderer.render(scene,cam)}
 graphics();return out.toDataURL('image/jpeg',.966).split(',')[1]}
