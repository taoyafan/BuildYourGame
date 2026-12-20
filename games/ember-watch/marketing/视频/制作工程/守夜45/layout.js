const ink='#061329',white='#fff7e3',aqua='#86faff',lilac='#dcacff'
let endArt=false
const shadeBox=(col,a)=>{g.save();g.globalAlpha*=cl(a);g.fillStyle=col;g.fillRect(0,0,1920,1080);g.restore()}
function word(x,y,s,sz,c=white,brush=false,gap=2){
 g.save();g.shadowColor='#000715';g.shadowBlur=9*scale;g.shadowOffsetY=4*scale
 type(x,y,s,(brush?'':'bold ')+sz+'px '+(brush?'STXingkai, KaiTi':'Microsoft YaHei'),c,'center',gap)
 g.restore()
}
function brush(x,y,s,sz){
 let grad=g.createLinearGradient(0,y-sz,0,y);grad.addColorStop(0,white);grad.addColorStop(.49,'#ffe6a2');grad.addColorStop(1,'#ffbf67')
 word(x,y,s,sz,grad,true,5)
}
function outline(x,y,w,h,b,color,inside,weight=2){
 g.save();g.translate(x,y);g.beginPath();g.moveTo(-w/2,-h/2+b)
 for(let [a,d] of [[-w/2+b,-h/2],[w/2-b,-h/2],[w/2,-h/2+b],[w/2,h/2-b],[w/2-b,h/2],[-w/2+b,h/2],[-w/2,h/2-b]])g.lineTo(a,d)
 g.closePath()
 if(inside){g.fillStyle=inside;g.fill()}
 if(color){g.strokeStyle=color;g.lineWidth=weight;g.stroke()}g.restore()
}
const dim=(x,y,r=735)=>radial(x,y,r,'1,5,17',1)
function icon(id,x,y,w,a=1){
 g.save();g.globalAlpha*=cl(a);g.shadowColor='#010817';g.shadowBlur=13*scale;g.shadowOffsetY=5*scale
 g.drawImage(icons,id%5*160,Math.floor(id/5)*128,160,128,x-.625*w,y-.5*w,w*1.25,w);g.restore()
}
const fadeIn=(a,b,d=.26)=>dec((t-a)/d)*ease((b-t)/d)
function diamond(x,y,r,c){
 g.save();g.translate(x,y);g.rotate(PI/4);g.fillStyle=c;g.fillRect(-r/2,-r/2,r,r);g.restore()
}
function screenChoice(left,right,a,b,win=1,size=1,xoff=615){
 let f=dec((t-a)/.32),sel=ease((t-b+.73)/.24),gone=ease((t-b+.24)/.24)
 shadeBox('#030b1d',.31*f*(1-gone))
 for(let i of [0,1]){
 let focus=i===win,active=focus?sel:0,sign=i?1:-1
 let x=960+sign*(xoff+526*(1-f))*(1-gone*.62),y=523+9*sin(3*t+i)
 let [id,s,d]=i?right:left
 g.save();g.globalAlpha=f*(focus?1-gone:1-sel*.8-gone*.2)
 g.translate(x,y);let sc=size*(1+.077*active);g.scale(sc,sc)
 let c=active?gold:'#92daf8'
 if(active){radial(0,0,432,'255,165,38',.9*active);g.shadowBlur=32*scale*active;g.shadowColor='#ffba33'}
 let fill=g.createLinearGradient(0,-245,0,256);fill.addColorStop(0,active?'#734016f5':'#133958f5');fill.addColorStop(1,active?'#371b10ee':'#061830ee')
 outline(0,0,500,475,44,c,fill,active?6:3)
 g.shadowBlur=0;outline(0,0,476,451,37,c+'48',null)
 diamond(0,-238,23,c);line(-144,54,144,54,c+'6b',2);diamond(0,54,10,c)
 radial(0,-78,160,active?'255,149,49':'69,165,227',.48)
 if(id===15)for(let k=0;k<2;k++){let v=(t*1.19+k*.5)%1;g.beginPath();g.arc(0,-84,47+v*78,0,TAU);g.strokeStyle='rgba(139,227,255,'+(1-v)*.8+')';g.lineWidth=4;g.stroke()}
 icon(id,0,-91,209+sin(t*6)*6)
 word(0,141,s,77,active?gold:white);word(0,202,d,49,active?white:'#b3def3')
 if(active){let v=cl((t-b+.7)/.46);flare(416*v-208,-226,.86);diamond(0,236,29,gold)}
 g.restore()
 }
}
function edge(text,x,y,a,c=gold){
 g.save();g.globalAlpha=cl(a);dim(x,y,556);word(x,y,text,91,c,true,4);g.restore()
}
function lineup(){
 let alpha=fadeIn(5,8.64,.42)
 g.save();g.globalAlpha=alpha
 for(let sign of [-1,1]){
  let left=sign<0,x=960+sign*(583+430*(1-dec((t-5.07)/.44)))
  g.save();g.translate(x,563)
  outline(0,0,567,694,47,left?'#ffe099':'#a8ecff','#041327de',3)
  outline(0,0,544,672,44,'#f7ebbd46',null)
  word(0,-223,left?'首发':'后援',95,left?gold:aqua,true,8)
  line(-194,-186,194,-186,'#fff3c78c');diamond(0,-186,13,white)
  if(left){
   for(let [j,[i,s]] of [[12,'微光标枪'],[10,'磁吸器'],[0,'火把掷手'],[16,'三连齐射']].entries()){
     let a=dec((t-5.11-j*.11)/.42)
     g.save();g.globalAlpha*=a;g.translate(0,60*(1-a))
     let px=j%2?127:-127,py=-60+226*Math.floor(j/2)
     icon(i,px,py,147);word(px,py+114,s,49);g.restore()
   }
  }else{
   for(let [j,[i,s]] of [[1,'霜晶猎手'],[2,'重弩手'],[3+1,'战鼓手'],[6,'拒马'],[9,'霜池'],[15,'震退']].entries()){
    let px=(j%3-1)*166,py=-56+218*Math.floor(j/3)
    let a=dec((t-5.43-j*.09)/.39)
    g.save();g.globalAlpha*=a;g.translate(0,(1-a)*39);icon(i,px,py,123);word(px,py+103,s,41);g.restore()
   }
  }
  g.restore()
 }
 dim(960,137,452);brush(960,161,'自由配队',122)
 word(960,985,'武器   ·   同伴   ·   蓝图',66,white)
 g.restore()
}
function tag(id,s,side,a,b,c){
 let u=fadeIn(a,b,.23),x=(side===1?1568:352)+side*(1-u)*285
 g.save();g.globalAlpha=u
 outline(x,186,541,167,32,c,'#060f22ed',3)
 icon(id,x-174,186,128);word(x+74,208,s,63,c)
 if(t-a<.55)flare(x-230+460*dec((t-a)/.55),104,1.09,c===aqua)
 g.restore()
}
function overlayGrowth(){
 for(let [i,s,side,a,b,c] of [[19,'疾风连掷',1,13.62,14.98,gold],[17,'极速蓄力',-1,14.18,15.4,gold],[6,'尖刺拒马',1,15.03,16.51,white],[2,'重弩手',-1,15.72,17.07,gold],[9,'霜池',1,16.76,18.04,aqua],[4,'战鼓手',-1,17.95,19.32,lilac],[12,'穿星递增',1,19.12,20.91,gold]]){
  if(t>a&&t<b)tag(i,s,side,a,b,c)
 }
 if(t>=14.02&&t<14.92) {g.save();g.globalAlpha=fadeIn(14.02,14.92,.15);word(960,209,'＋',70,gold);g.restore()}
 if(t>21){
 g.save();g.globalAlpha=fadeIn(21,23,.3)
 dim(960,170,860);brush(960,199,'每一夜，都在变强',119);g.restore()}
}
function link(){
 let u=t-29,A=dec(u*3.4),choice=ease((u-1.07)*3.3),collapse=ease((u-1.85)*1.735),swirl=ease((u-2.08)*1.65),appear=dec((u-2.58)*2.9)
 let exit=ease((u-3.78)*4.55)
 shadeBox('#060b20',.77*A*(1-exit))
 g.save();g.globalAlpha=A*(1-exit)
 if(collapse<1){
 g.save();g.globalAlpha*=1-collapse
 word(960,217,'阵容联动',109,lilac,true,5);g.restore()
 }
 for(let j=0;j<2;j++){
 let x=960+(j?1:-1)*(436+(1-A)*416)*(1-collapse),sel=j&&choice
 let col=sel?'#ffdf90':'#ccacff',a=1-(j?collapse:choice*.71+.29*collapse)
 g.save();g.globalAlpha*=cl(a)
 if(sel){g.shadowColor='#ef9cff';g.shadowBlur=38*scale}
 outline(x,582,771,505,49,col,sel?'#44245aee':'#201a42ee',sel?6:3)
 g.shadowBlur=0
 word(x,491,j?'冰火骤裂':'标枪协击',99,col,true,7)
 line(x-252,543,x+252,543,'#eac4fd83');diamond(x,543,16,col)
 for(let k=0;k<3-j;k++)word(x+(k-(2-j)*.5)*184,702,'+',48,col)
 g.restore()
 if(swirl<1){
 for(let [k,id] of (j?[0,1,9]:[16,15,0,1]).entries()){
   let q=(k-(3-j)*.5),v=2.09*k+swirl*3.8
   let xx=mix(x+q*184,960+cos(v)*315*(1-swirl),swirl),yy=mix(685,456+sin(v)*275*(1-swirl),swirl)
   icon(id,xx,yy,153+75*sin(swirl*PI),j?1-swirl**5:a)
 }
 }
 }
 if(appear){
 g.save();g.translate(960,446);g.scale(appear,appear)
 radial(0,0,465,'166,97,255',.7)
 for(let i=0;i<2;i++){
 g.save();g.rotate(i*PI);let co=i?'#5ce7ff':'#ff9741';g.shadowColor=co;g.shadowBlur=18*scale
 g.beginPath();g.arc(0,0,188,-1.42,1.36);g.strokeStyle=co;g.lineWidth=6;g.stroke()
 g.fillStyle=co;g.beginPath();g.moveTo(0,151);g.bezierCurveTo(169,138,238,4,54,-171);g.bezierCurveTo(108,7,-115,-9,0,151);g.fill()
 g.fillStyle='#fffedf';g.beginPath();g.moveTo(17,112);g.lineTo(46,46);g.lineTo(82,23);g.lineTo(69,84);g.fill()
 for(let j=0;j<8;j++){let v=(j-3.5)*.355;diamond(cos(v)*213,sin(v)*213,j%2?12:7,co)}
 g.restore()
 }
 g.restore();g.save();g.globalAlpha*=appear;brush(960,872,'冰火骤裂',160);g.restore()
 }
 g.restore()
}
function snow(){
 let vg=g.createRadialGradient(960,501,353,960,501,1115);vg.addColorStop(0,'#02071400');vg.addColorStop(1,t>42?'#00071a28':'#02071dc7');g.fillStyle=vg;g.fillRect(0,0,1920,1080)
 g.save();g.globalCompositeOperation='lighter'
 for(let [a,b,d,h] of haze){
 let wind=heat||t>42||t>=29&&t<33,tt=t<.9?t:t<2.7?.9+(t-.9)*.042:t-1.7244
 let x=(a+tt*(55+d*114))%1920,y=(1080*9+b+tt*(wind?-1:1)*(73+h*126))%1080
 g.globalAlpha=.19+d*.52;let s=.54+3*pow(h,6)
 if(trail){let k=.018+.037*d;line(x,y,x+(x-960)*k,y+(y-540)*k,'#b8e5ff88',s*.64)}
 else line(x,y,x+s,y+(wind?-1:1)*s*1.22,wind?'#ff9b39':'#d9f9ff',s)
 }
 g.restore()
 if(scope){
 let [[x,y],power]=[proj(scope[0]),scope[1]];g.save();g.translate(x,y)
 let r=45+49*(1-power);g.shadowBlur=7*scale;g.shadowColor='#392013'
 for(let i=0;i<4;i++){g.rotate(PI/2);line(r-8,0,r+13,0,pale,3);g.beginPath();g.arc(0,0,r,.19,.32+power*1.03);g.strokeStyle=gold;g.lineWidth=3;g.stroke()}
 g.fillStyle='white';g.fillRect(-3,-3,6,6);g.restore()
 }
}
function render3(){
 if(!useOld){
 cam.position.x+=kick*.048*cos(t*103);cam.position.y+=kick*.056*sin(t*122);cam.updateMatrixWorld()
 }
 renderer.render(scene,cam)
 g.drawImage(renderer.domElement,0,0,1920,1080)
 lg.drawImage(renderer.domElement,0,0,384,216)
 g.save();g.globalCompositeOperation='screen';g.filter='blur('+7*scale+'px) contrast(165%) brightness(95%)';g.globalAlpha=.29;g.drawImage(low,0,0,1920,1080);g.restore()
 for(let [p,k,what] of fx){let [x,y]=proj(p);flare(x,y,k,what==='ice')}
}
const layer=cv(W,H),lc=layer.getContext('2d')
function divided(){
 let u=t-23,lock=cl((u-2.31)/1.28),choose=ease((u-3.64)/.7)
 let time=u-1.23*lock,back=1-.92*(u>2.31&&u<3.59?1:0)
 let dt=delta;delta*=back
 if(choose<1){
 crossbow(time);render3();lc.drawImage(out,0,0)
 }
 reset();tar(time);render3();delta=dt
 let x=960*(1-choose)
 let full=dec(u*3)
 g.drawImage(renderer.domElement,0,0,1920,1080)
 g.drawImage(renderer.domElement,x/2,0,1920,1080)
 if(x>0){g.save();g.beginPath();g.rect(0,0,x,1080);g.clip();g.drawImage(layer,x*.5-960,0,1920,1080);g.restore()
 line(x,0,x,1080,gold,5);flare(x,326+130*u,1.22)}
 let a=1-choose
 if(a>0){
 g.save();g.globalAlpha=a*full
 for(let i=0;i<2;i++){
 let cx=480+i*960
 dim(cx,875,695);dim(cx,906,655)
 icon(i?0:2,cx-164,788,125)
 word(cx+53,811,i?'火把掷手':'重弩手',63,white)
 word(cx,947,i?'焦油火海':'穿甲贯箭',104,i?gold:aqua,true)
 }
 g.restore()
 }
 let q=fadeIn(25.24,26.87,.23)
 if(q>0){shadeBox('#010617',q*.57);g.save();g.globalAlpha=q;word(960,566,'你会先强化谁？',118,white);g.restore()}
 if(choose>.98)edge('焦油火海',332,927,fadeIn(27.33,29))
}
function overlays(){
 snow()
 if(t>=.94&&t<2.86)screenChoice([15,'震退','击退狼群'],[16,'三连齐射','一矛化三'],.94,2.86)
 if(t>=2.24&&t<2.92){
  g.save();g.globalCompositeOperation='lighter'
  for(let i=0;i<52;i++){
    let k=cl((t-2.24-i*.004)/.45),q=sin(7*i)
    let x=1518-579*k+46*q,y=510+cos(i*3.4)*149*(1-k)-88*sin(k*PI)
    g.globalAlpha=sin(PI*k)*.9;diamond(x,y,4+7*Math.abs(q),gold)
  }g.restore()
 }
 if(t>=5&&t<8.7)lineup()
 if(t>=11.13&&t<12.47)screenChoice([1,'霜晶猎手','减速'],[2,'重弩手','对付重甲'],11.13,12.47,0,.88,618)
 if(t>=13&&t<23)overlayGrowth()
 if(t>=29&&t<33)link()
 if(t>=38&&t<41.5){
 g.save();g.globalAlpha=fadeIn(38.25,41.39,.33);dim(396,892,836)
 brush(429,861,'星辉岛挑战',119);word(427,964,'三阶终局  ·  狼王狂潮',58);g.restore()
 }
 if(t>=42 && window.externalPromo){
 let grd=g.createLinearGradient(0,504,0,1080)
 grd.addColorStop(0,'#030c1900');grd.addColorStop(.49,'#030e20c9');grd.addColorStop(1,'#020815fa')
 g.fillStyle=grd;g.fillRect(0,504,1920,576)
 word(960,787,'第一人称射击 × 肉鸽构筑',100,white,false,6)
 const enter=dec((t-42.16)/.47)
 g.save();g.translate(960,909+36*(1-enter));g.globalAlpha=enter
 g.beginPath();g.roundRect(-455,-68,910,136,68)
 g.fillStyle='#092438';g.fill()
 g.strokeStyle='#65e6de';g.lineWidth=3;g.stroke()
 g.beginPath();g.arc(-371,-5,21,0,2*Math.PI);g.moveTo(-356,10);g.lineTo(-335,31)
 g.lineCap='round';g.strokeStyle='#76eee8';g.lineWidth=7;g.stroke()
 type(-190,23,'TapTap','bold 72px Arial','#53f5e5','center')
 type(17,23,'搜索','bold 61px Microsoft YaHei',white,'center',3)
 g.fillStyle='#62818a';g.fillRect(105,-31,2,62)
 type(269,25,'微光守望','bold 65px Microsoft YaHei','#ffdb8c','center',4)
 g.restore()
 }else if(t>=42){
 let grd=g.createLinearGradient(0,666,0,1080);grd.addColorStop(0,'#040d1900');grd.addColorStop(.63,'#040c1ee5');grd.addColorStop(1,'#020815fa');g.fillStyle=grd;g.fillRect(0,654,1920,446)
 word(960,944,'第一人称射击 × 肉鸽构筑',104,white,false,6)
 }
 for(let [at,a] of [[.8,.11],[2.74,.28],[5,.7],[10,.22],[12.44,.24],[19.2,.29],[21,.26],[23,.22],[26.84,.38],[29,.09],[31.67,.52],[33,.82],[35,.21],[42,1]])if(t>=at)flash=Math.max(flash,a*exp(-14*(t-at)))
 if(flash>.006)shadeBox('#fff3ce',flash)
}
window.frame=(tt,dt)=>{t=tt;delta=dt;g.setTransform(scale,0,0,scale,0,0);reset()
 setPost(t<19.2?2:t<21?5:t<38?2:10)
 if(t>=42)g.drawImage(art,0,0,1920,1080)
 else if(t>=23&&t<29)divided()
 else{
 if(t<5)first()
 else if(t<8.5)camp()
 else if(t<10)legacy(9+(t-8.5)*.99,.99)
 else if(t<13)rescue()
 else if(t>=19.2&&t<21)pierce()
 else if(t<33)army()
 else if(t<35)army(true)
 else if(t<38)finish()
 else king()
 render3()
 }
 overlays()
 return out.toDataURL('image/jpeg',.965).split(',')[1]}
