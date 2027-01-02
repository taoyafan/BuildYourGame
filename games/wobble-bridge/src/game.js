import * as T from 'three';
const $=id=>document.getElementById(id), clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), lerp=(a,b,t)=>a+(b-a)*t;
// Canvas fallback projects the same 3-D scene graph, animated joints and gameplay.
class CanvasRenderer {
 constructor(){this.domElement=document.createElement('canvas');this.ctx=this.domElement.getContext('2d');this.ratio=1;}
 setPixelRatio(x){this.ratio=Math.min(1.5,x)}
 setSize(w,h){this.w=w;this.h=h;this.domElement.width=Math.floor(w*this.ratio);this.domElement.height=Math.floor(h*this.ratio);}
 render(scene,cam){
  const g=this.ctx,W=this.w,H=this.h,R=this.ratio;g.setTransform(R,0,0,R,0,0);
  let bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#8dd8fa');bg.addColorStop(.34,'#d7f3ff');bg.addColorStop(.35,'#77d8d2');bg.addColorStop(1,'#1797b4');g.fillStyle=bg;g.fillRect(0,0,W,H);
  scene.updateMatrixWorld(true);cam.updateMatrixWorld(true);
  const list=[],v=new T.Vector3(),C=new T.Vector3();
  const screen=(x,y,z,m)=>{v.set(x,y,z).applyMatrix4(m).project(cam);return [(v.x*.5+.5)*W,(.5-v.y*.5)*H,v.z]};
  function rgb(m,f=1){let c=m.color.clone().convertLinearToSRGB();return 'rgb('+[c.r,c.g,c.b].map(v=>Math.round(clamp(v*f,0,1)*255)).join(',')+')'}
  function add(model){
   const m=model.matrixWorld,geo=model.geometry,mt=model.material,kind=geo.type;if(m.elements[13]<-.06){let a=model.parent;while(a){if(a.userData.floating)return;a=a.parent}}
   if(kind==='PlaneGeometry'&&model.scale.x===1&&geo.parameters.width>20)return;
   let p=screen(0,0,0,m);if(!isFinite(p[0])||p[2]>1||p[2]<-1||p[0]<-W*2||p[0]>W*3||p[1]<-H*2||p[1]>H*3)return;
   if(kind==='BoxGeometry'){
    const pts=[];for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5])pts.push(screen(x,y,z,m));
    for(let [ids,shade] of [[[0,1,3,2],.76],[[4,6,7,5],.90],[[0,4,5,1],.68],[[2,3,7,6],1.12],[[0,2,6,4],.91],[[1,5,7,3],1.01]]){const q=ids.map(i=>pts[i]);const depth=q.reduce((a,b)=>a+b[2],0)/4;list.push({z:depth,fn:()=>{g.fillStyle=rgb(mt,shade);g.beginPath();g.moveTo(q[0][0],q[0][1]);for(let t of q.slice(1))g.lineTo(t[0],t[1]);g.closePath();g.fill();g.strokeStyle=rgb(mt,shade*.95);g.lineWidth=.35;g.stroke()}})}
   }else if(kind==='PlaneGeometry'||kind==='CircleGeometry'||kind==='RingGeometry'){
    const ring=kind==='RingGeometry',plane=kind==='PlaneGeometry',rad=geo.parameters.radius||1,rx=plane?geo.parameters.width/2:rad,ry=plane?geo.parameters.height/2:rad;
    let points=[];let n=plane?4:24;for(let i=0;i<n;i++){let t=2*Math.PI*i/n;let x=plane?Math.sign(Math.cos(t+Math.PI/4))*rx:Math.cos(t)*rx,y=plane?Math.sign(Math.sin(t+Math.PI/4))*ry:Math.sin(t)*ry;points.push(screen(x,y,0,m))}list.push({z:p[2],fn:()=>{g.globalAlpha=mt.opacity??1;g.beginPath();g.moveTo(points[0][0],points[0][1]);for(let q of points.slice(1))g.lineTo(q[0],q[1]);g.closePath();if(ring){g.strokeStyle=rgb(mt,1);g.lineWidth=2;g.stroke()}else{g.fillStyle=rgb(mt,1);g.fill()}g.globalAlpha=1}})
   }else{
    const cyl=kind==='CylinderGeometry';let U=screen(1,0,0,m),V=screen(0,cyl?.5:1,0,m),Z=screen(0,0,1,m);
    let xx=0,xy=0,yy=0;for(const q of [U,V,Z]){let x=q[0]-p[0],y=q[1]-p[1];xx+=x*x;yy+=y*y;xy+=x*y}
    let d=Math.sqrt((xx-yy)**2+4*xy*xy),a=Math.sqrt(Math.max(0,(xx+yy+d)/2)),b=Math.sqrt(Math.max(0,(xx+yy-d)/2)),ang=.5*Math.atan2(2*xy,xx-yy);if(a<.3||b<.15||a>W*2)return;
    list.push({z:p[2],fn:()=>{g.save();g.translate(p[0],p[1]);g.rotate(ang);g.scale(a,b);const grad=g.createRadialGradient(-.27,-.29,.06,0,0,1.2);grad.addColorStop(0,rgb(mt,1.23));grad.addColorStop(.68,rgb(mt,1));grad.addColorStop(1,rgb(mt,.70));g.fillStyle=grad;g.beginPath();g.arc(0,0,1,0,Math.PI*2);g.fill();g.restore()}})
   }
  }
  scene.traverseVisible(o=>{if(o.isMesh)add(o)});list.sort((a,b)=>b.z-a.z);for(let item of list)item.fn();
 }
}
let renderer;
try{renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch(e){renderer=new CanvasRenderer();document.body.dataset.renderer='canvas'}
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;$('game').append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color(0xa5dff6);scene.fog=new T.Fog(0xbdebef,23,52);
const cam=new T.PerspectiveCamera(35,1,.1,100);cam.position.set(0,3.25,5.9);cam.lookAt(0,1.95,-3.0);
scene.add(new T.HemisphereLight(0xfff4d7,0x5e99aa,3.0));const sun=new T.DirectionalLight(0xffe2af,3.2);sun.position.set(-6,10,4);scene.add(sun);
const mats=new Map();function mat(color,rough=.79){let k=color+':'+rough;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color,roughness:rough,metalness:0}));return mats.get(k)}
const sphere=new T.SphereGeometry(1,12,9),box=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(1,1,1,12),cap=new T.CapsuleGeometry(1,1,4,8);
function mesh(parent,geo,c,x,y,z,sx,sy,sz){const m=new T.Mesh(geo,mat(c));m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m}
const ball=(p,c,x,y,z,sx,sy=sx,sz=sx)=>mesh(p,sphere,c,x,y,z,sx,sy,sz);
const cube=(p,c,x,y,z,sx,sy,sz)=>mesh(p,box,c,x,y,z,sx,sy,sz);
const column=(p,c,x,y,z,sx,sy,sz)=>mesh(p,cyl,c,x,y,z,sx,sy,sz);
function group(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);p.add(g);return g}
const water=mesh(scene,new T.PlaneGeometry(85,85),0x43babe,0,-.12,0,1,1,1);water.rotation.x=-Math.PI/2;
let waves=[];for(let i=0;i<60;i++){const x=(Math.random()-.5)*28,z=(Math.random()-.5)*28;const m=mesh(scene,new T.PlaneGeometry(.8+Math.random()*1.5,.055),0xc5f0e7,x,-.10,z,1,1,1);m.rotation.x=-Math.PI/2;m.rotation.z=Math.random()*.3;waves.push({m,x,z,p:Math.random()*6.28})}
function island(z){let base=group(scene,0,0,z);ball(base,0xe8b773,0,-.1,0,3.7,0.7,2.55);ball(base,0x91d7a0,0,.32,0,3.4,.26,2.2);for(let x of [-2.6,2.6]){let tree=group(base,x,.55,0);column(tree,0xb48053,0,.75,0,.12,1.5,.12).rotation.z=x>0?.17:-.17;for(let j=0;j<5;j++){let leaf=ball(tree,0x57b97d,Math.cos(j*1.25)*.45,1.5,Math.sin(j*1.25)*.45,.7,.14,.25);leaf.rotation.y=-j*1.25;leaf.rotation.z=.18}ball(tree,0x80cd82,0,1.63,0,.25,.2,.25)}}
island(-8.5);island(8.5);
for(let i=0;i<7;i++){let x=(i-3)*5.8;ball(scene,0xa7d6b5,x,-.25,-24-Math.abs(x)*.30,4.2,.9,2.7);ball(scene,0x72bfa4,x,-.1,-25-Math.abs(x)*.30,2.6,1.6,2.0)}
for(let i=0;i<4;i++){let x=(i-1.5)*8.2,z=-24-i*2;for(let j=0;j<3;j++)ball(scene,0xf4fbff,x+j*1.3,8+(i%2)*1.6,z,1.4,.45,.6)}
const deck=group(scene,0,1.5,0),planks=[],supports=[],ropes=[],len=12.8;
// Sunny destination: one visual landmark, not a wall of background geometry.
const dock=group(scene,0,.55,-8.3);cube(dock,0xf5d3a1,0,.18,0,3.9,.35,2.4);for(let side of [-1,1]){column(dock,0xb17b4d,side*1.65,1.45,-.4,.12,2.6,.12);ball(dock,0xf7cc73,side*1.65,2.77,-.4,.20)}cube(dock,0xffc66e,0,2.75,-.4,3.5,.26,.35);for(let j=0;j<7;j++){const pennant=cube(dock,[0xf49d73,0xffdf79,0x7cc6bf][j%3],-1.5+j*.5,2.47,-.38,.32,.29,.055);pennant.rotation.z=Math.sin(j*2)*.12}
for(let i=0;i<25;i++){let p=group(deck,0,0,-6.15+i*.51);cube(p,i%2?0xe5ae6d:0xe9bb7e,0,0,0,3.08,.22,.455);for(let x of [-1.27,1.27]){ball(p,0xb88050,x,.13,0,.055,.027,.055);}planks.push(p);}
for(let side of [-1,1]){
 for(let j=0;j<7;j++){let z=-6+j*2,p=group(deck,0,0,z);column(p,0xba8650,side*1.52,.27,0,.09,.7,.09);ball(p,0xffdf92,side*1.52,.66,0,.13,.1,.13);supports.push(p)}
 for(let j=0;j<24;j++){const z=-5.75+j*.5;let rope=cube(deck,0xf9dfac,side*1.52,.53,z,.055,.058,.53);ropes.push({rope,side,z});}
}
function localTwist(z){return Math.sin((z+6.4)/12.8*Math.PI)*angle*.20;}
function localHeight(z){return -(1-Math.abs(z)/6.5)*Math.abs(angle)*.25;}
function deformBridge(){for(let p of [...planks,...supports]){p.position.y=localHeight(p.position.z);p.rotation.z=localTwist(p.position.z)}for(let r of ropes){const f=localTwist(r.z),h=localHeight(r.z);r.rope.position.x=r.side*1.52*Math.cos(f)-.53*Math.sin(f);r.rope.position.y=h+r.side*1.52*Math.sin(f)+.53*Math.cos(f);r.rope.rotation.x=(localHeight(r.z+.25)-localHeight(r.z-.25))*2;}}
for(let z of [-6.5,6.5]){let gate=group(scene,0,1,z);for(let x of [-1.65,1.65]){column(gate,0xe3a76a,x,.25,0,.17,1.15,.17);ball(gate,0xfece81,x,.87,0,.22,.17,.22)}}
const shadowMat=new T.MeshBasicMaterial({color:0x825a42,transparent:true,opacity:.17,depthWrite:false});const people=[];const clothes=[0xe67668,0x67a4e0,0xe7b852,0x829ddc,0x70bf91,0xd598c6];
function person(i,player=false){const root=group(deck),hip=group(root,0,.55,0),torso=group(hip,0,.05,0),head=group(torso,0,.78,0),hands=[],legs=[];const skin=[0xffc69b,0xd99b72,0xf3b580,0xdb9b75][i%4],color=player?0xffd65e:clothes[i%6];let size=player?.96:(i===1?1.13:i===4?.86:1);
 ball(torso,color,0,.35,0,.27,.37,.21);ball(head,skin,0,0,0,.34,.36,.32);ball(head,i%2?0x66493e:0x453b3e,0,.17,-.035,.35,.22,.34);if(i%3===0)ball(head,0x463d43,-.08,.32,-.02,.15,.14,.15);
 let eyes=[],brows=[];for(let s of [-1,1]){let eye=ball(head,0xfffaf0,s*.115,.035,.278,.082,.099,.034);let pup=ball(head,0x263943,s*.115,.034,.307,.037,.053,.02);eyes.push({eye,pup});brows.push(cube(head,0x523e3b,s*.115,.163,.278,.105,.028,.022));ball(head,0xf39a8d,s*.2,-.09,.267,.045,.023,.02)}
 let mouth=ball(head,0x78423f,0,-.14,.304,.065,.024,.014);
 for(let s of [-1,1]){let shoulder=group(torso,s*.265,.53,0);let arm=group(shoulder,0,-.07,0);ball(arm,color,0,-.10,0,.085,.16,.085);let elbow=group(arm,0,-.22,0);ball(elbow,skin,0,-.105,0,.073,.13,.073);ball(elbow,skin,0,-.225,0,.092,.083,.08);hands.push({s,shoulder,arm,elbow});let thigh=group(hip,s*.13,-.02,0);ball(thigh,0x445c70,0,-.11,0,.11,.17,.10);let knee=group(thigh,0,-.23,0);ball(knee,0x445c70,0,-.1,0,.092,.13,.09);ball(knee,0x365064,0,-.21,.06,.115,.075,.17);legs.push({s,thigh,knee});}
 if(player){let hat=group(head,0,.32,0);column(hat,0xffdf68,0,.015,0,.34,.05,.34);ball(hat,0xf0b748,0,.095,0,.25,.16,.25);ball(hat,0xfff0a7,0,.13,.09,.088,.045,.04)}
 if(!player){
 if(i===4){ball(torso,0x7f5c48,0,.32,-.24,.22,.25,.12);cube(torso,0xefc38b,0,.33,-.365,.12,.12,.025)}
 if(i===2){let b=group(head,0,.27,0);column(b,0xffd857,0,.025,0,.36,.035,.36);ball(b,0xefac38,0,.10,0,.27,.13,.27);cube(b,0xe78c3c,0,.06,0,.47,.065,.44)}
 if(i===1){cube(torso,0xf1e6cb,0,.45,-.206,.25,.04,.025);cube(torso,0xf1e6cb,0,.26,-.195,.25,.04,.025)}
 if(i===3){ball(head,0xc99656,-.24,.19,-.07,.14,.16,.15);ball(head,0xc99656,.24,.19,-.07,.14,.16,.15)}
 if(i===5){ball(head,0x724b4e,0,.19,-.15,.30,.15,.24);ball(head,0xf2b1c0,.22,.33,0,.12,.07,.06)}
 }
 root.scale.setScalar(size);let sh=new T.Mesh(new T.CircleGeometry(.34,16),shadowMat);sh.rotation.x=-Math.PI/2;sh.position.set(0,.13,0);deck.add(sh);
 return {root,hip,torso,head,hands,legs,eyes,brows,mouth,shadow:sh,i,player,x:0,z:0,stress:0,phase:i*1.5,status:'walk',watch:0,vx:0,fall:0,fallDir:1,grabs:0,world:new T.Vector3(),scale:size}}
const hero=person(7,true);hero.root.visible=false;hero.shadow.visible=false;for(let i=0;i<6;i++)people.push(person(i));
scene.add(cam);const povHands=[];for(let side of [-1,1]){let h=group(cam,side*.34,-.48,-.83);let sleeve=ball(h,0xf6b943,0,-.12,.05,.115,.20,.11);let hand=ball(h,0xffcb9d,0,.06,-.03,.105,.12,.09);ball(h,0xf2ad82,-side*.068,.082,-.012,.043,.066,.05);h.rotation.z=-side*.27;povHands.push(h)}
let sparks=[],rings=[];for(let i=0;i<50;i++){let m=ball(scene,0xf3fffc,0,-4,0,.08);m.visible=false;sparks.push({m,t:0})}
for(let i=0;i<9;i++){let m=new T.Mesh(new T.RingGeometry(.88,1,36),new T.MeshBasicMaterial({color:0xe9fff5,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);rings.push({m,t:0})}
let finishQueued=false,runId=0;let input=0,angle=0,velocity=0,active=false,life=100,score=0,suspicion=0,remaining=40,mode='title',timer=0,toastT=0,lastSplash=-10,combo=0,watchIndex=-1,watchTime=0,nextWatch=4.8,seed=1;let audio,noiseBuffer;let first=true,stage=1,cleared=0,muted=false,chainBest=0,lastInputDir=0,lastPulse=-10,goodPulse=0,hasInput=false,roll=0,initialNudge=false,lookDir=0,best=0;try{best=Number(localStorage.getItem('wobble.best')||0)||0}catch{}
function sound(kind){if(muted)return;try{
 audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{});
 const now=audio.currentTime, master=audio.createGain();master.gain.value=.46;master.connect(audio.destination);
 function tone(a,b,d,v,type='triangle',t=0){const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(a,now+t);o.frequency.exponentialRampToValueAtTime(b,now+t+d);g.gain.setValueAtTime(v,now+t);g.gain.exponentialRampToValueAtTime(.001,now+t+d);o.connect(g).connect(master);o.start(now+t);o.stop(now+t+d+.01)}
 function noise(d,v,low,high){if(!noiseBuffer){noiseBuffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*.65),audio.sampleRate);let a=noiseBuffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}
 const n=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();n.buffer=noiseBuffer;f.type='bandpass';f.frequency.setValueAtTime(high,now);f.frequency.exponentialRampToValueAtTime(low,now+d);f.Q.value=.6;g.gain.setValueAtTime(v,now);g.gain.exponentialRampToValueAtTime(.001,now+d);n.connect(f).connect(g).connect(master);n.start(now);n.stop(now+d+.01)}
 if(kind==='splash'){noise(.42,.26,350,3700);tone(145,41,.22,.23);tone(420,220,.19,.09,'sine',.06)}
 else if(kind==='warn'){tone(330,220,.13,.11);tone(270,420,.18,.10,'triangle',.11)}
 else if(kind==='pulse'){noise(.11,.075,210,1200);tone(130,70,.11,.10)}
 else if(kind==='grab'){noise(.16,.10,350,1500);tone(220,100,.18,.08)}
 else if(kind==='win'){for(let j=0;j<4;j++)tone([392,494,587,784][j],[392,494,587,784][j]*.998,.21,.12,'triangle',j*.09)}
 else tone(360,570,.18,.06,'sine');
 setTimeout(()=>master.disconnect(),850)
 }catch{}}
function announce(s,t=1.25){$('toast').textContent=s;toastT=t}
function reset(){mode='play';finishQueued=false;runId++;pointer=null;timer=0;remaining=40;score=0;life=100;suspicion=0;angle=0;velocity=0;input=0;active=false;watchIndex=-1;watchTime=0;nextWatch=stage===1?5.5:Math.max(3.0,5.2-stage*.35);combo=0;chainBest=0;lastSplash=-10;lastPulse=-10;lastInputDir=0;goodPulse=0;hasInput=false;initialNudge=false;roll=0;$('start').classList.add('hidden');$('end').classList.add('hidden');document.body.classList.add('playing');for(const a of [hero,...people]){deck.add(a.root);a.status='walk';a.stress=a.player?0:(a.i===0&&stage===1?32:8);a.x=a.player?0:[.73,-.71,.48,-.48,.58,-.57][a.i];a.z=a.player?5.8:[2.8,1.45,-.05,-1.45,-3.05,-4.5][a.i];a.root.userData.floating=false;a.root.scale.setScalar(a.scale);a.root.position.set(a.x,.14,a.z);a.root.rotation.set(0,a.player?0:Math.PI,0);a.shadow.visible=!a.player;a.root.visible=!a.player;a.fall=0;a.watch=0;a.grabs=0;a.vx=0;}for(let q of [...sparks,...rings]){q.m.visible=false;q.t=0}announce('左右拖动，让桥摆起来！',3);hud();sound('start')}
function finish(reason){if(mode!=='play')return;mode='end';active=false;input=0;document.body.classList.remove('playing');$('end').classList.remove('hidden');$('endTitle').textContent=reason==='win'?'一桥清场！':reason==='caught'?'被发现啦！':reason==='fall'?'自己也落水了！':'时间到！';$('finalScore').textContent=score+' / 6';if(score>best){best=score;try{localStorage.setItem('wobble.best',String(best))}catch{}}$('endText').textContent=reason==='win'?'连环落水 '+chainBest+' 人 · 全员掉进安全水池！':reason==='caught'?'他们回头时，记得松手装无辜。':reason==='fall'?'桥晃得太厉害时，松手恢复平衡。':'顺着桥的摆动节奏，尝试连环落水。';$('record').textContent='最佳 '+best+'/6 · 本局连击 '+chainBest;$('retry').textContent=reason==='win'?'再来一局':'再试一次';if(reason==='win'){cleared=Math.max(cleared,stage);sound('win');$('retry').textContent='下一座桥 · 第'+(stage+1)+'关'}else $('retry').textContent='再试一次';$('record').textContent='最佳 '+best+'/6 · 连击 '+chainBest+' · 已过 '+cleared+'关';}
function splash(a){let p=a.root.position;const r=rings.find(q=>q.t<=0);if(r){r.m.position.set(p.x,.014,p.z);r.m.scale.setScalar(.25);r.m.visible=true;r.t=.95}for(let i=0;i<9;i++){let q=sparks.find(q=>q.t<=0);if(!q)break;const d=Math.random()*6.28;q.m.position.set(p.x,.04,p.z);q.m.visible=true;q.t=.65+Math.random()*.25;q.vx=Math.cos(d)*(1+Math.random()*2);q.vz=Math.sin(d)*(1+Math.random()*2);q.vy=1.5+Math.random()*2.2;q.m.scale.setScalar(.055+Math.random()*.052)}sound('splash')}
function landed(a){if(a.player)return;score++;combo=timer-lastSplash<2.0?combo+1:1;lastSplash=timer;chainBest=Math.max(chainBest,combo);announce(combo>1?'连环落水 ×'+combo+'！':'扑通！ '+score+'/6');}
function fall(a){if(!a.player){lookDir=Math.sign(a.x||-angle||1)*.95;}a.status='fall';a.fall=0;a.fallDir=Math.sign(a.x||-angle||1);deck.updateMatrixWorld(true);a.root.getWorldPosition(a.world);scene.attach(a.root);a.root.position.copy(a.world);a.shadow.visible=false;if(a.player){announce('糟糕！',1);}}
function pose(a,t,dt){let q=a.status==='fall'||a.status==='float',walking=a.status==='walk',w=a.stress;let s=Math.sin(t*6+a.phase),s2=Math.cos(t*6+a.phase);let pan=clamp(w/80,0,1);if(a.player)pan=active?.48:0;if(a.status==='grab')pan=.9;
 a.hip.position.y=.54+(q?0:Math.abs(s)*.032);a.torso.rotation.z=lerp(a.torso.rotation.z,q?0:clamp(-a.vx*.22+Math.sin(t*10+a.phase)*pan*.35,-.67,.67),.2);a.torso.rotation.y=lerp(a.torso.rotation.y,a.watch>0?-.08:0,.16);a.head.rotation.y=lerp(a.head.rotation.y,a.watch>0?0:Math.sin(t*1.7+a.phase)*.10,.16);a.head.rotation.z=Math.sin(t*4+a.phase)*pan*.17;
 a.mouth.scale.set(pan>.45?.078:.067,pan>.45?.085:.024,.018);a.mouth.position.y=-.14;for(let j=0;j<2;j++){const b=a.brows[j];b.rotation.z=(j?1:-1)*(a.watch>0?.3:pan*.28);a.eyes[j].eye.scale.y=pan>.4?.125:.098;a.eyes[j].pup.scale.y=pan>.4?.067:.053;}
 a.hands.forEach(({s,shoulder,arm,elbow})=>{let target=s*(q?1.9: a.status==='grab'?1.3: .15+pan*1.5+(a.player&&active?.25:0));shoulder.rotation.z=lerp(shoulder.rotation.z,target,.2);shoulder.rotation.x=(q?-.6:.34*(walking?s2*s:0));elbow.rotation.x=q?-.5:-.25-pan*.25;arm.rotation.z=Math.sin(t*9+s)*pan*.12;});
 a.legs.forEach(({s:side,thigh,knee})=>{thigh.rotation.x=walking?side*s*(.38+pan*.18):q? .4+side* Math.sin(t*9)*.6:.09;thigh.rotation.z=side*(.10+pan*.25);knee.rotation.x=walking?Math.max(0,-side*s)*.5:q?.5:pan*.10;});}
function update(dt){
 timer+=dt;remaining=Math.max(0,40-timer);
 const push=-input; // Camera looks along -Z: negative Z-axis roll lowers the right edge.
 const direction=Math.abs(push)>.22?Math.sign(push):0;
 if(active&&direction&&direction!==lastInputDir){const aligned=!lastInputDir||direction*velocity>=-.25;const elapsed=timer-lastPulse;if(aligned&&elapsed>.19){velocity+=direction*(initialNudge?.36:.89);goodPulse=Math.min(3,goodPulse+1);if(initialNudge&&goodPulse>=2&&score<6)announce('好节奏！',.65);sound('pulse')}else if(elapsed>.15){velocity+=direction*.20;goodPulse=0}lastPulse=timer;lastInputDir=direction;if(!initialNudge){initialNudge=true;velocity+=direction*(stage===1?.48:.10);if(stage===1)people[0].stress=67;}}
 if(!active)lastInputDir=0;
 velocity+=(-angle*11+(active?push*.95:0))*dt;velocity*=Math.exp(-dt*(active?.75:1.22));angle=clamp(angle+velocity*dt,-.43,.43);if(Math.abs(angle)>=.43)velocity*=.55;deck.rotation.z=angle;
 const motion=clamp(Math.abs(angle)*3.2+Math.abs(velocity)*.47,0,1.45);
 if(timer>nextWatch&&watchTime<=0){const list=people.filter(a=>a.status==='walk'&&a.z> -3.5);if(list.length){const a=list.sort((a,b)=>b.z-a.z)[0];a.watch=2.1;watchTime=2.1;watchIndex=a.i;announce('他回头了！松手',1.6);sound('warn');}nextWatch=timer+Math.max(2.8,4.8-stage*.25)+Math.random()*1.4}
 if(watchTime>0){watchTime-=dt;suspicion=clamp(suspicion+(active&&Math.abs(input)>.15?51:-34)*dt,0,100);}else{suspicion=Math.max(0,suspicion-dt*14)}
 life=clamp(life+(active?-Math.max(0,motion-.83)*43:25)*dt,0,100);
 for(let a of [hero,...people]){if(a.watch>0)a.watch-=dt;if(a.status==='walk'||a.status==='grab'){if(a.player){a.x=lerp(a.x,-angle*.46,dt*3);a.z=5.8;}else{let toughness=[.70,1.06,.88,1.0,1.13,.94][a.i]*(1+Math.min(.65,(stage-1)*.095));a.z-=dt*(a.status==='grab'?.016:.053);a.z=Math.max(-5.7,a.z);const neighbour=people.some(b=>b!==a&&b.status==='fall'&&Math.abs(b.root.position.z-a.z)<1.45);a.stress=clamp(a.stress+(motion*36/toughness-(active?7:19)+(neighbour?13:0))*dt,0,110);a.vx=lerp(a.vx,-angle*3.2*(.32+a.stress/65),dt*5);a.x=clamp(a.x+a.vx*dt,-1.51,1.51);if(!active)a.x=lerp(a.x,a.i%2?-.57:.57,dt*.34);if(a.stress>57&&a.grabs===0&&a.i%3===1){a.status='grab';a.grabs=1;announce('差点抓住了！',.9);sound('grab')}if(a.status==='grab'&&a.stress<30)a.status='walk';if(a.stress>=100 || (Math.abs(a.x)>1.35&&a.stress>50)){fall(a);continue}}
 a.root.position.set(a.x,.15,a.z);a.root.rotation.y=lerp(a.root.rotation.y,a.player?0:a.watch>0?0:Math.PI+(a.i%2?.15:-.15),dt*7);a.root.position.y=.15+localHeight(a.z)+a.x*Math.sin(localTwist(a.z));a.root.rotation.z=localTwist(a.z); a.shadow.position.set(a.x,a.root.position.y-.01,a.z);
 }else if(a.status==='fall'){a.fall+=dt;a.root.position.x+=a.fallDir*dt*3.0;a.root.position.y-=dt*(.45+a.fall*5);a.root.rotation.z+=a.fallDir*dt*3.5;a.root.rotation.x+=dt*1.3;a.root.rotation.y=lerp(a.root.rotation.y,0,dt*5);if(a.root.position.y<-.03){a.root.position.y=-.65;a.root.rotation.set(0,0,0);a.status='float';a.root.userData.floating=true;splash(a);landed(a);if(a.player){const rid=runId;setTimeout(()=>{if(rid===runId)finish('fall')},450);}}}else{a.root.position.y=-.65+Math.sin(timer*3+a.i)*.06;a.root.rotation.y=Math.sin(timer*1.6+a.i)*.25;}pose(a,timer,dt);}
 if(life<=0&&hero.status==='walk')fall(hero);if(suspicion>=100)finish('caught');if(score===6&&hero.status!=='fall'&&hero.status!=='float'&&!finishQueued){finishQueued=true;const rid=runId;setTimeout(()=>{if(rid===runId)finish('win')},1000);}if(remaining<=0)finish('time');if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').textContent=''}hud()
}
function hud(){$('score').textContent=score+'/6';$('stage').textContent='第 '+stage+' 关';$('seconds').textContent=Math.ceil(remaining);$('watchLabel').textContent=watchTime>0?'别动！':suspicion>52?'快被发现了':'';$('watchLabel').className=watchTime>0?'danger':'';document.body.classList.toggle('watched',watchTime>0);document.body.classList.toggle('unstable',life<40);$('helper').textContent=!initialNudge?'左右拖动摇桥':watchTime>0?'松手，装无辜':Math.abs(angle)>.10?'顺势再推，摆得更高':'左右交替拖动 · 松手装无辜';$('knob').style.transform='translateX('+((-angle/.43)*41)+'px)';}
let pointer=null,origin=0;const el=$('game');function change(x){input=clamp((x-origin)/(Math.min(innerWidth,700)*.18),-1,1)}el.addEventListener('pointerdown',e=>{if(mode!=='play'||pointer!==null)return;pointer=e.pointerId;origin=e.clientX;active=true;input=0;el.setPointerCapture(pointer)});el.addEventListener('pointermove',e=>{if(pointer===e.pointerId)change(e.clientX)});function endPointer(e){if(e.pointerId===pointer){active=false;input=0;pointer=null}}el.addEventListener('pointerup',endPointer);el.addEventListener('pointercancel',endPointer);window.addEventListener('blur',()=>{active=false;input=0;pointer=null});window.addEventListener('keydown',e=>{if(mode!=='play')return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){active=true;input=e.key==='ArrowLeft'?-1:1}});window.addEventListener('keyup',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){input=0;active=false}});$('play').onclick=reset;$('retry').onclick=()=>{if($('endTitle').textContent==='一桥清场！')stage++;reset()};$('mute').onclick=()=>{muted=!muted;$('mute').textContent=muted?'♪ ×':'♪';$('mute').setAttribute('aria-label',muted?'打开声音':'关闭声音')};document.addEventListener('visibilitychange',()=>{if(document.hidden){active=false;input=0;pointer=null;if(audio?.state==='running')audio.suspend().catch(()=>{})}});
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=w/h<.85?80:57;cam.updateProjectionMatrix()}window.addEventListener('resize',resize);resize();
for(const a of [hero,...people]){a.x=a.player?0:[.73,-.71,.48,-.48,.58,-.57][a.i];a.z=a.player?5.8:[2.8,1.45,-.05,-1.45,-3.05,-4.5][a.i];a.root.position.set(a.x,.15,a.z);a.root.rotation.y=a.player?0:Math.PI;a.shadow.position.set(a.x,.14,a.z)}
let last=performance.now(),ambient=0;function frame(now){let dt=Math.min(.10,Math.max(0,(now-last)/1000));last=now;if(document.hidden){requestAnimationFrame(frame);return}ambient+=dt;if(mode==='play'){let rem=dt;while(rem>0&&mode==='play'){const step=Math.min(rem,1/60);update(step);rem-=step;}}else if(mode==='title'){deck.rotation.z=.04*Math.sin(ambient*1.4);for(let a of [hero,...people])pose(a,ambient,dt);}
 for(let w of waves){w.m.position.x=w.x+Math.sin(ambient*.8+w.p)*.25;w.m.position.z=w.z+Math.cos(ambient*.5+w.p)*.1;w.m.scale.x=.8+.25*Math.sin(ambient+w.p)}
 for(let q of sparks){if(q.t<=0)continue;q.t-=dt;q.m.position.x+=q.vx*dt;q.m.position.z+=q.vz*dt;q.m.position.y+=q.vy*dt;q.vy-=dt*7;if(q.t<=0)q.m.visible=false;}
 for(let q of rings){if(q.t<=0)continue;q.t-=dt;q.m.scale.setScalar(.25+(1-q.t)*2.1);q.m.material.opacity=Math.max(0,q.t)*.7;if(q.t<=0)q.m.visible=false}
 const tilt=mode==='play'?angle:0;roll=lerp(roll,tilt*.30,Math.min(1,dt*4));lookDir=lerp(lookDir,0,dt*.9);cam.position.set(hero.x*.14,3.43+Math.sin(ambient*2)*.017,6.25);cam.lookAt(-tilt*.60+lookDir,1.95,-1.5);cam.rotateZ(roll);for(let i=0;i<2;i++){let h=povHands[i],side=i===0?-1:1;h.position.x=side*.35+roll*.22;h.position.y=lerp(h.position.y,active?-.33:-.45,dt*5);h.rotation.z=-side*.40+input*.22;}deformBridge();renderer.render(scene,cam);requestAnimationFrame(frame)}requestAnimationFrame(frame);
