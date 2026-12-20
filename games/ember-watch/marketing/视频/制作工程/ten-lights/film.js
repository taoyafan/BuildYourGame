import * as T from '../../../../node_modules/three/build/three.module.min.js';
import {buildSandscape} from '../../../../src/sandscape.js';
import {createWatcher,stationWatcher} from '../../../../src/watchers.js';
import {createProceduralWolf} from '../../../../src/wolf.js';
import {createSpearMesh} from '../../../../src/spear.js';
import {createSpikeBarricadeVisual,createFrostPoolVisual,createFlameGateVisual} from '../../../../src/roguelike.js';
import {OUTPOSTS} from '../../../../src/campaign.js';
const pi=Math.PI, tau=pi*2, {sin,cos,exp,pow}=Math;
let seed=970;
function rd(){return ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
const cl=x=>Math.min(1,Math.max(0,x)),sm=x=>cl(x)**2*(3-2*cl(x)),ease=(t,a,b)=>sm((t-a)/(b-a)), mix=(x,y,s)=>x+(y-x)*s;
const V=(x,y,d)=>new T.Vector3(x,y,-d);
const H=window.filmHeight||1280,W=H*9/16,S=W/720;
const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
const g=canvas.getContext('2d',{alpha:false});
const R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
R.setSize(W,H,false);R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(56,W/H,.035,130);
const X=i=>i===8?0:i>=2&&i<=4?0:Math.sin(i*1.1)*2.4;
const positions=OUTPOSTS.map((_,i)=>V(X(i),.26,i*5.8));
buildSandscape(scene,positions).show(10,1);
scene.background=null;
scene.fog=new T.FogExp2(0x456596,.066);
scene.children.filter(m=>m.isMesh).forEach(m=>{m.material.onBeforeCompile=()=>{};m.material.color.set(0xa1b9e0);});
const sun=scene.children.find(l=>l.isDirectionalLight);sun.shadow.mapSize.set(1536,4096);sun.intensity=1.7;sun.color.setHex(0xcee5ff);
scene.children.find(l=>l.isHemisphereLight).intensity=1.05;
const rim=new T.DirectionalLight(0x83deff,1.6);rim.position.set(4,4,-8);scene.add(rim);
const sky=new T.Mesh(new T.SphereGeometry(104,44,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{t:{value:0}},
  vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;uniform float t;
  float h(vec2 v){return fract(sin(dot(v,vec2(112.4,53.7)))*5634.46);}
  float f(float x){return mix(h(vec2(floor(x),1.)),h(vec2(floor(x)+1.,1.)),fract(x));}
  void main(){
  vec3 d=normalize(v);float y=d.y;float x=atan(d.x,-d.z);
  vec3 c=mix(vec3(.115,.23,.39),vec3(.002,.006,.036),smoothstep(-.15,.38,y));
  for(int i=0;i<3;i++){float b=x*3.+float(i)*1.7+t*.09;
  float a=y-.22-.078*sin(b*1.55)-.055*sin(b*.94+.8)-float(i)*.04;
  c+=mix(vec3(.008,.48,.31),vec3(.005,.12,.36),smoothstep(0.,.22,a))*exp(-abs(a)*(a>0.?11.:74.))*(.13+.34*f(9.*b)+.15*f(b*53.));}
  vec2 p=vec2(x,y)*92.; c+=smoothstep(.985,.998,h(floor(p)))*exp(-length(fract(p)-.5)*15.)*1.45;
  float r=distance(d,normalize(vec3(-.087,.175,-1.)));
  c+=vec3(1.,.83,.54)*(1.-smoothstep(.057,.058,r)) + vec3(.95,.68,.44)*exp(-r*17.)*.72;
  for(int i=0;i<3;i++){float k=float(i);float u=x*6.+k*33.;float peak=.022-.031*k+.1*f(u)+.027*f(3.*u)+.011*f(13.*u);
  if(y<peak)c=mix(vec3(.046,.098,.21),vec3(.013,.032,.089),k*.36)+vec3(.066,.145,.195)*smoothstep(peak-.033*f(24.*u),peak,y);}
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }`}));
sky.renderOrder=-4;scene.add(sky);
const torch=new T.PointLight(0xff9435,9,6,1.7), impact=new T.PointLight(0xff8820,0,7,1.65), fill=new T.PointLight(0xff9345,11,9,2);
scene.add(torch,impact,fill);
const add=(m,x,y,d,s=1)=>{scene.add(m);m.position.copy(V(x,y,d));m.scale.multiplyScalar(s);return m};
function tex(isShadow=false){
 const c=document.createElement('canvas');c.width=c.height=128;
 const p=c.getContext('2d'),grad=p.createRadialGradient(64,64,0,64,64,64);
 for(const [s,v] of (isShadow?[[0,.98],[.54,.58],[1,0]]:[[0,1],[.12,.79],[.32,.31],[.66,.065],[1,0]])) grad.addColorStop(s,'rgba(255,255,255,'+v+')');
 p.fillStyle=grad;p.fillRect(0,0,128,128);return new T.CanvasTexture(c);
}
const startex=tex(),flattex=tex(true);
function glow(x,y,d,size,col=0xff991b,str=.8){
 const m=new T.Sprite(new T.SpriteMaterial({map:startex,color:col,opacity:str,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false}));
 m.renderOrder=3;return add(m,x,y,d,size);
}
function shadow(x,y,d,w,h){
 const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:flattex,color:0x050d26,opacity:.72,transparent:true,depthWrite:false}));m.rotation.x=-pi/2;return add(m,x,y+.013,d);
}
const lights=[];
function lamp(x,y,d,s=1){const a=glow(x,y,d,s*1.84,0xff8c18,.88);lights.push(a);glow(x,y,d,s*.48,0xffdf62,.94);}
for(let side of [-1,1]){
 for(let d of [11.55,15.3,19.5,23.25])lamp(side*1.61,1.81,d-.13,1.2);
 for(let i of [6,7]) lamp(X(i)+side*1.74,1.25,i*5.8+.66,1.3);
 lamp(X(5)+side*1.67,.9,28.3,1);
 for(let i of [4,8])lamp(X(i)+side*2.38,i===4?1.48:2.36,i*5.8+(i===4?0:-.72),1);
 glow(X(9)+side*2.3,1.4,52.7,4,0xde44ff);
}
lamp(.27,.5,5.75,2);lamp(2.32,1.35,-.58);lamp(-3.6,.9,-.4);
function floor(d){return d>11.3&&d<23.55?.19:0}
const wall=add(createSpikeBarricadeVisual().root,0,.19,12.4,.64);
const gate=createFlameGateVisual();add(gate.root,X(5),0,29.5,.56);
const pool=add(createFrostPoolVisual(),0,.208,18.1,.43);
const pool2=add(createFrostPoolVisual(),X(9),.034,49.5,.58);
const allies=[];
function ally(role,x,d,h,fire){
 let a=createWatcher(role);stationWatcher(a,V(x,h,d));scene.add(a.root);a.root.rotation.y=x>0?1.0:-1;allies.push({a,fire});return a;
}
ally('torch_thrower',.65,4.95,.92,4.08);
ally('frost_hunter',-1.29,15.85,1.1,8.78);
ally('arbalest',1.26,22.52,1.3,11.1);
ally('torch_thrower',X(6)-1.91,33.55,1.24,14);
ally('frost_hunter',X(8)+1.56,45,1.5,17.25);
const mobs=[];
function wolf(x,d,time,size=.59,variant='normal',speed=2.35,die=true){
 const w=createProceduralWolf({variant,enableEyeLight:false});
 const sh=shadow(x,floor(d),d,size*1.9,size*3.5);add(w.root,x,floor(d),d,size);
 const eyes=[];w.root.traverse(n=>{n.castShadow=false;if(n.geometry?.parameters?.radius===.032)eyes.push(n)});
 for (let eye of eyes){const sp=glow(0,0,0,.235,variant==='normal'?0x2adfff:0xff4310,.95);eye.add(sp);sp.position.z=.042;}
 w.update(rd()*.54);
 mobs.push({w,x,d,time,size,speed,sh,die,variant});
}
wolf(0,.46,2,.98,'normal',1.63);wolf(.07,2.59,2.43,.75,'normal',2.2);
wolf(1.61,6.9,5.05,.64,'elite');wolf(2.42,7.3,5.19);wolf(3.16,7.56,5.31);
for(let j=-1;j<=1;j++)wolf(j*.69,13.62+Math.abs(j)*.24,7.34+.11*j,.57,'normal',2.6,false);
for(let j=-1;j<=1;j++)wolf(j*.68,18.2+Math.abs(j)*.42,9.6+.09*j,.51,j?'normal':'elite',2.62,false);
wolf(.1,24.45,11.75,.77,'elite');wolf(-.96,24.87,12.03);
wolf(-1.48,30.1,13.4,.6);wolf(-2.55,30.25,13.24);wolf(-.63,30.61,13.58);
wolf(.8,35.44,14.82,.71,'elite');wolf(1.87,35.92,15);
wolf(1.78,41.75,16.53,.79,'elite');wolf(2.9,42.02,16.62);
wolf(.28,47.35,18.2,.63,'elite');wolf(1.43,47.62,18.28);
wolf(X(9),52.83,20.6,1.45,'boss',1.44,false);
const boss=mobs.at(-1);
const spear=add(createSpearMesh({charged:true}),0,0,0,.86);
const rock=new T.OctahedronGeometry(.064),gem=new T.Mesh(rock,new T.MeshBasicMaterial({color:0xfff8cc}));scene.add(gem);
const halo=glow(0,0,0,1.4,0xff9518),heart=glow(0,0,0,.49,0xffe185);
const shards=Array.from({length:18},(_,i)=>{
 const m=new T.Mesh(new T.OctahedronGeometry(.106),new T.MeshStandardMaterial({emissive:0x0b98aa,color:0x85faff,flatShading:true}));scene.add(m);m.add(glow(0,0,0,.69,0x37deff,.66));return m;});
const flakes=[];for(let i=0;i<3100;i++)flakes.push([rd()*19-9.5,rd()*10,rd()*74-6,.4+rd(),rd()]);

// Time, camera x-height-distance, aim x-height-distance, vertical field of view, roll.
const path=[
[0,-.32,1.06,-.41,0,1.11,2.3,44,-.035],[.82,.14,1.05,-1.15,0,1.01,1.4,51,.018],[1.65,.39,1.19,-2.42,0,.83,.6,59,.008],
[2,.22,1.24,-2.33,0,.96,.7,53,0],[2.5,.06,1.55,-1.6,.19,.91,2.65,62,-.04],
[3.37,-.2,3.71,1.28,1.39,.68,5.62,61,-.095],
[4.28,.22,2.59,3.04,1.56,1.24,5.76,64,-.044],
[5.08,2.79,2.67,4.33,1.98,.84,7.03,60,.047],
[6.16,1.88,3.67,6.58,.07,.42,11.95,66,.09],
[7.34,-.16,2.32,10.27,0,.67,13.51,59,.007],
[8.17,-.32,1.7,12.33,-.47,1.13,16.9,64,-.053],
[8.99,.18,2.9,13.56,-.53,.98,17.44,64,-.045],
[9.78,.53,3.91,15.74,0,.12,18.64,60,.07],
[10.84,-.27,2.9,18.96,.26,.97,23.57,68,.062],
[11.78,-.32,2.37,21.44,-.32,.82,24.7,60,-.04],
[12.38,-.39,4.81,23.21,-1.52,.4,29.9,63,-.087],
[13.4,-2.34,3.78,26.39,-1.95,.84,30.47,65,.01],
[14.05,-2.14,5.54,29.48,.44,1.07,34.9,68,.11],
[14.86,.12,2.16,32.17,.63,.91,35.83,61,.035],
[15.71,.79,1.22,35.48,1.48,1.12,39.96,65,-.006],
[16.49,1.79,1.45,38.25,2.21,1.04,42.4,61,-.03],
[17.26,2.24,1.49,41.46,1.15,1.56,45.61,68,-.065],[17.56,1.72,2.06,42.54,.48,1.37,46.4,68,-.061],
[18.27,-.26,2.92,44.23,.48,.86,47.81,62,-.04],
[19.24,-.22,1.24,46.76,-1.05,1.64,51.5,55,.048],
[20.43,-1.33,2.13,47.68,-1.12,1.81,52.53,51,.005],
[21.52,-1.44,4.15,46.67,-1.1,3.55,51.74,62,0],
[24,-.84,4.46,46.89,-1.1,3.39,51.8,58,0]];
function spline(arr,t){
 let j=0;while(j<arr.length-2&&arr[j+1][0]<t)j++;
 const p=arr[Math.max(0,j-1)],a=arr[j],b=arr[j+1],q=arr[Math.min(arr.length-1,j+2)],dt=b[0]-a[0],s=cl((t-a[0])/dt);
 return a.slice(1).map((v,i)=>{i++;return mix(v,b[i],sm(s))+s*(1-s)*dt*((1-s)*(b[i]-p[i])/(b[0]-p[0])-s*(q[i]-a[i])/(q[0]-a[0]))})
}
const keys=[
[0,.03,.14,.75],[1.52,.17,.95,-1.15],[2,0,.98,-.1],[2.43,.07,.81,2.14],[2.91,-.54,1.26,3.7],[3.67,.67,1.68,4.58],[4.11,.88,1.92,4.96],[4.7,1.33,2.16,6.36],[5.06,1.74,.62,6.84],[5.57,2.39,.74,8.44],[6.21,.21,1.27,10.64],[6.93,-.77,.95,12.23],[7.36,.06,.79,13.48],[7.97,1.03,1.56,14.76],[8.78,-1.18,2.07,16.03],[9.62,0,.51,18.15],[10.04,.74,1.22,19.07],[10.76,-.72,1.64,21.41],[11.16,1.2,2.06,22.56],[11.75,.12,.84,24.17],[12.3,-1.1,1.19,26.83],[12.92,-2.6,1.6,28.92],[13.42,-1.5,.81,30.7],[14.1,-.24,2.37,33.47],[14.85,.74,.98,35.3],[15.61,.75,1.11,37.9],[16.51,1.78,.91,41.45],[17.12,2.37,1.48,43.04],[17.69,1.19,2.34,45.72],[18.2,.51,.76,47.21],[18.77,-1.56,1.18,48.26],[19.56,-.63,.93,49.21],[20.39,-.84,1.29,49.62],[21.32,-.94,2.92,49.05],[24,-1.13,3.71,50.4]];
const fly=t=>V(...spline(keys,t));
const shocks=[2,2.43,5.06,7.36,9.62,11.75,13.4,14.83,16.5,18.21,21.32];
const cold=i=>i===4||i===9;
const flash=t=>shocks.reduce((v,e)=>v+((t-e)>=0?exp(-15*(t-e)):0),0);
const scratch=new T.Vector3();
function project(v){
 let p=scratch.copy(v).project(camera);
 return [(1+p.x)*360,(1-p.y)*640,p.z<1&&p.z>-1];
}
function line(x,y,X,Y,w,c){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()}
function circle(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()}
function flare(x,y,r,col,k=1){
 let gr=g.createRadialGradient(x,y,0,x,y,r);
 gr.addColorStop(0,'rgba('+col+','+k+')');gr.addColorStop(.24,'rgba('+col+','+.39*k+')');gr.addColorStop(.62,'rgba('+col+','+.092*k+')');gr.addColorStop(1,'rgba('+col+',0)');
 g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);
}
function paint(t,dt){
 const [x,y,d,u,v,f,angle,roll]=spline(path,t);
 const kick=flash(t);
 camera.position.copy(V(x+.026*kick*sin(t*210),y+.034*kick*cos(t*197),d));camera.lookAt(V(u,v,f));camera.rotateZ(roll+.012*kick);camera.fov=angle+kick*2;camera.updateProjectionMatrix();camera.updateMatrixWorld();
 sky.position.copy(camera.position);sky.material.uniforms.t.value=t;
 const point=fly(t),isIce=t>8.44&&t<10.4||t>17.4&&t<18.6;
 torch.position.copy(point);torch.position.y+=.28;torch.color.setHex(isIce?0x24ddff:0xff8822);torch.intensity=t<1.78?2+ease(t,1,1.75)*5:10;
 fill.position.copy(V(x+.9,y+.6,d+1.18));fill.intensity=4+ease(t,18.5,20)*10;
 impact.intensity=0;
 for(let i=0;i<shocks.length;i++){
 let since=t-shocks[i];if(since>=0&&since<.84){impact.position.copy(fly(shocks[i]));impact.color.setHex(cold(i)?0x44eeff:0xff5508);impact.intensity=56*exp(-since*6);}
 }
 for(const m of [halo,heart,gem]){m.position.copy(point);m.visible=t>1.72&&t<21.32;}
 halo.material.color.copy(torch.color);halo.scale.setScalar(1.11+.11*sin(t*29));
 spear.visible=t<2.55||t>19.7&&t<21.32;
 const dir=fly(t+.026).sub(fly(t-.026)).normalize();
 if(t<1.65)dir.copy(V(-.2,.12,1).normalize());
 if(t>19.7){dir.copy(V(-.27,.43,1).normalize());spear.scale.setScalar(.86*ease(t,19.7,20.09)*(1-ease(t,21.13,21.32)));}
 spear.position.copy(point).addScaledVector(dir,-.83);
 spear.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),dir);
 lights.forEach((a,i)=>a.material.opacity=.74+.18*sin(t*10+i*2));
 for(const {a,fire} of allies){if(t>=fire-.19&&t<fire-.19+dt)a.triggerThrow();a.update(dt,t)}
 gate.update(t);
 pool.visible=t>9.48;pool.scale.setScalar(.43*ease(t,9.48,9.89));
 pool2.visible=t>18.15;pool2.scale.setScalar(.58*ease(t,18.15,18.8));
 wall.scale.y=.64*ease(t,6.38,6.96);gate.root.visible=t>10.8;gate.root.scale.y=.31*ease(t,11.82,12.72);
 for(const m of mobs){
 const {w,sh,time,size,speed}=m;let age=t-time;
 const king=m===boss;
 const dist=m.d+speed*Math.max(0,-age);
 w.root.visible=sh.visible=(king?t>15:age>-2.38)&&age<(m.die?.28:king?6:1.97)&&dist>d-.8;
 if(!w.root.visible)continue;
 let a=king?0:Math.max(0,age);
 let lift=m.die?a*2:0;
 const z=dist+lift*.5;
 sh.position.copy(V(m.x,floor(z)+.021,z));
 w.root.position.copy(V(m.x,floor(z)+lift,z));
 w.root.scale.setScalar(size*(m.die?1-ease(a,.024,.247):1));
 sh.material.opacity=.7*(m.die?1-ease(a,0,.2):1);
 w.setFlash(m.die&&age>=0?exp(-a*21):0);
 if(king&&t>20.3){
 const p=.824*ease(t,20.32,21.42)+.009*ease(t,21.42,24);
 w.root.position.z=-52.83+ease(p,.34,.76)*.64;
 w.update(0,'pounce',{progress:p});
 }else w.update(dt*(age>=0&&!m.die?.24:1),'run',{speed:king?8.4:13});
 }
 for(const [j,m] of shards.entries()){
 const hit=[2,2.43,5.06,11.75,14.83,16.51][Math.floor(j/3)],q=(t-hit)/(.72+.14*(j%3));m.visible=q>.03&&q<1;
 if(m.visible){const p=fly(hit);p.x+=sin(j*2.1)*q*1.77;p.z-=.68*q*cos(j*2.1);p.y+=.51*sin(q*pi*1.5);m.position.copy(p.lerp(point,sm((q-.42)/.58)));m.rotation.set(.37,t*6+j,.23);m.scale.set(1,1.56,1).multiplyScalar(Math.sin(q*pi));}
 }
 R.render(scene,camera);g.setTransform(1,0,0,1,0,0);g.drawImage(R.domElement,0,0);g.setTransform(S,0,0,S,0,0);
 g.save();g.globalCompositeOperation='lighter';
 for(const [a,b,c,s,k] of flakes){
 let z=c,delta=z-d;if(delta<.55||delta>15)continue;
 const p=project(V(a+.35*sin(t+k*9)+.16*t,(b-t*s*.75+40)%10,z));
 if(!p[2]||p[0]<0||p[0]>720||p[1]<0||p[1]>1280)continue;
 const r=Math.min(3,5.2*s/delta);
 circle(p[0],p[1],r,'rgba(199,230,251,'+(.45*cl(delta/3)*(1-delta/16))+')');
 }
 if(t>1.65&&t<21.77){
 let o;
 const col=isIce?'47,192,255':'255,115,19';
 for(let j=40;j>=0;j--){
 const a=j/40,tt=Math.min(t,21.32)-a*.53;
 const p=project(fly(tt)),k=(1-a)*ease(tt,1.65,1.84)*(1-ease(t,21.32,21.77));
 if(p[2]&&o?.[2]){
 for(let [r,alpha] of [[39,.083],[21,.19],[10,.52],[4.5,.96]])line(p[0],p[1],o[0],o[1],r*k+.05,'rgba('+(r<5?'255,247,178':col)+','+k*alpha+')');
 if(j%2===0){let b=tt*8;circle(p[0]+a*37*sin(j*57+b),p[1]+a*61*cos(j*317+b),1.9*k,'rgba(255,203,93,.8)')}
 }
 o=p;
 }
 }
 shocks.forEach((at,i)=>{
 const a=t-at;if(a<0||a>1.24)return;
 const center=fly(at),[cx,cy,ok]=project(center);if(!ok)return;
 const ice=cold(i),col=ice?'55,205,255':'255,129,24';
 const k=exp(-a*6);
 flare(cx,cy,360,col,k);
 line(cx-370,cy,cx+370,cy,3,'rgba(255,227,169,'+k+')');
 const p0=center.clone();p0.y=floor(-center.z)+.09;
 let prev;
 for(let j=0;j<=66;j++){
 const r=1.66*(1-exp(-a*4.2)),b=j/66*tau;
 const q=project(p0.clone().add(V(r*cos(b),.04,r*sin(b))));
 if(prev?.[2]&&q[2])line(...prev.slice(0,2),...q.slice(0,2),3,'rgba('+col+','+exp(-a*3.9)+')');prev=q;
 }
 for(let j=0;j<89;j++){
 const q=j*5.231+i*8,r=(1+.7*sin(j*341.37))*(1-exp(-a*3.1)),dy=(1.7+1.86*sin(j*31.39))*a-3.1*a*a;
 const h=center.clone().add(V(r*cos(q),dy,r*sin(q)));if(h.y<0)continue;
 const [x,y,vis]=project(h);if(!vis||x<-90||x>810||y<-80||y>1360)continue;
 const b=cl(1-a*(1+.3*sin(j*81)));
 if(j%6===2)flare(x,y,21,col,b*.7);
 line(x,y,mix(x,cx,k*.15),mix(y,cy,k*.15)+2,1+3*b,'rgba('+(j%3?col:'255,245,188')+','+b+')');
 }
 });
 g.restore();
 if(t<2){
 const [px,py]=project(fly(t));g.save();g.globalCompositeOperation='lighter';
 flare(px,py,128,'255,144,28',.52+.43*ease(t,.5,1.57));
 g.restore();
 }
 g.save();const vig=g.createRadialGradient(360,615,165,360,640,748);vig.addColorStop(0,'#02061700');vig.addColorStop(.73,'#02091d33');vig.addColorStop(1,'#020417c4');g.fillStyle=vig;g.fillRect(0,0,720,1280);g.restore();
}
let prev=0;
window.renderFrame=(t)=>{paint(t,Math.min(1/24,Math.max(0,t-prev)));prev=t;return canvas.toDataURL('image/jpeg',.963).split(',')[1]};
