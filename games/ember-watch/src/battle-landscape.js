import * as THREE from '../node_modules/three/build/three.module.min.js';
import { textureCanvas } from './viewport.js';
import { batch } from './facets.js';

function randomStream(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// A single sky texture behind the 3D ridgelines, shared by all ten posts.
export function addNightSky(scene) {
  const canvas=textureCanvas(), w=canvas.width=1536, h=canvas.height=896;
  const g=canvas.getContext('2d'), random=randomStream(122);
  const sky=g.createLinearGradient(0,0,0,h);
  for (const [at,color] of [[0,'#080f26'],[.3,'#0c1a37'],[.55,'#163756'],[.78,'#4286a1'],[1,'#ffbd98']]) sky.addColorStop(at,color);
  g.fillStyle=sky; g.fillRect(0,0,w,h);
  for(let i=0;i<1300;i++) {
    const x=random()*w,y=random()*h,r=.26+random()**4*1.6;
    g.fillStyle='rgba(221,250,255,'+(.18+random()*.74)+')';
    g.beginPath(); g.arc(x,y,r,0,2*Math.PI); g.fill();
    if(i%46===0) {g.fillRect(x-.6,y-5,1.2,10); g.fillRect(x-4,y-.6,8,1.2);}
  }
  for(let band=0;band<2;band++) {
    const curtain=g.createLinearGradient(0,-240,0,28);
    const rgb=band?'94,246,210':'122,162,248';
    for(const [at,a] of [[0,0],[.56,.13],[.86,.5],[.91,.66],[1,0]]) curtain.addColorStop(at,'rgba('+rgb+','+a+')');
    g.fillStyle=curtain;
    for(let x=0;x<w;x+=2) {
      const v=(x-w/2)/120;
      const y=444-76*band+Math.sin(v+band*.38)*86+Math.cos(v*1.7)*32+Math.sin(v*4)*8;
      g.save(); g.translate(x,y); g.transform(1,0,.15,1,0,0);
      g.globalAlpha=(.48+.25*Math.sin(v*3.8)+.19*random())*(band?1:.62);
      g.fillRect(0,-240,2.1,268); g.restore();
    }
  }
  g.globalAlpha=1;
  const x=665,y=533,r=47;
  const halo=g.createRadialGradient(x,y,0,x,y,216);
  for (const [at,c] of [[0,'#fffbd9'],[.22,'#fffad998'],[.34,'#fff3cc48'],[1,'#d3faff00']]) halo.addColorStop(at,c);
  g.fillStyle=halo; g.fillRect(x-216,y-216,432,432);
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle='#fff8d9';g.fill();
  g.fillStyle='#eddabb66';
  for(let i=0;i<12;i++){
    const a=random()*6.28,d=random()*34;
    g.beginPath();g.arc(x+Math.sin(a)*d,y+Math.cos(a)*d,random()*7,0,2*Math.PI);g.fill();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(168,98),new THREE.MeshBasicMaterial({map,fog:false,toneMapped:false}));
  backdrop.position.set(0,45,-85);
  backdrop.name='night-sky';
  scene.add(backdrop);

  const ridges=batch(scene,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false,toneMapped:false}));
  for(let layer=0;layer<3;layer++) {
    const z=-74+layer*11;
    const base=[0x426b8e,0x2c517a,0x1a375c][layer];
    const light=[0x89b3cc,0x5e90b2,0x355a83][layer];
    for(let i=-5;i<=5;i++) {
      const x=i*12+random()*8-4;
      const y=8+Math.min(12,Math.abs(x)*.56)+random()*5-layer*3.3;
      const peak=[x,y,z], mid=[x+random()*9-5,-1,z+5];
      const left=[x-15,-1,z-2], right=[x+16,-1,z-2];
      const slope=(to,f)=>peak.map((a,j)=>a+(to[j]-a)*f);
      const a=slope(left,.26), b=slope(mid,.49), c=slope(right,.22);
      ridges.face(layer===0?0xb2d0dc:light,peak,b,c);
      ridges.face(layer===0?0xe2edf4:layer===1?0x83abce:0x4d7897,a,peak,b);
      ridges.face(layer===0?0x688caf:layer===1?0x41648b:0x2a4b72,left,a,b,mid);
      ridges.face(base,mid,b,c,right);
    }
  }
  ridges.finish().castShadow=false;
}

const snow=0xcce7ff, stone=0x5f7798, slate=0x354663, bark=0x482b31, beam=0x9e5634;
const gold=0xffad35, fire=0xff8222, banner=0xb03535;
const pinewood=0x7a4032, oak=0xb8622f, plank=0x6b3630, roof=0x3650c8, needle=0x1d5560, shadeNeedle=0x153f4c, drift=0xe6f1ff, driftEdge=0xa9c4ea, rock=0x8e98bb, rockDark=0x5d6790, ice=0x7fdcff;
const glow=new Map([[ice,1.7],[oak,1.2],[gold,13],[fire,4],[0x93e7ff,1.55],[0xca70ff,1.42]]);
export function buildBattleRoute(scene) {
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  material.shadowSide=THREE.BackSide;
  const sky=scene.getObjectByName('night-sky');
  const lampCanvas=textureCanvas();
  lampCanvas.width=lampCanvas.height=64;
  const ctx=lampCanvas.getContext('2d');
  const light=ctx.createRadialGradient(32,32,0,32,32,32);
  light.addColorStop(0,'#fff7bf'); light.addColorStop(.21,'#ff9e4080'); light.addColorStop(1,'#ff761000');
  ctx.fillStyle=light; ctx.fillRect(0,0,64,64);
  const halos=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({
    map:new THREE.CanvasTexture(lampCanvas),size:3.3,transparent:true,depthWrite:false,
    fog:false,blending:THREE.AdditiveBlending,toneMapped:false,
  }));
  scene.add(halos);
  // The haze is behind the spawn line. Keep moving targets and drops crisp.
  const mist=new THREE.Mesh(new THREE.PlaneGeometry(74,15),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{tint:{value:new THREE.Color()}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform vec3 tint;
      void main(){
        float crest=.38+.045*sin(v.x*33.)+.029*sin(v.x*63.);
        float a=(1.-smoothstep(.06,crest+.22,v.y))*.49;
        gl_FragColor=vec4(tint,a);
        #include <colorspace_fragment>
      }`
  }));
  mist.position.set(0,6,-37);
  scene.add(mist);
  let previous, terrain;
  return function setPost(id) {
    if(previous===id) return;
    previous=id;
    if(terrain){scene.remove(terrain); terrain.geometry.dispose();}
    const {box,round,face,finish}=batch(scene,material,glow);
    const random=randomStream(148+id), lamps=[];
    const bridge=id>=3 && id<=5, valley=id>=6;
    if(sky) sky.material.color.setHex(id===10 ? 0xff89ae : valley ? 0xddacff : 0xffffff);
    scene.fog.color.setHex(valley?0x34335c:0x234568);
    scene.fog.density=valley ? .019 : .017;
    // Boughs hang in zigzag skirts: dark needles below, a thick notched layer of snow on top.
    function pine(x,z,h) {
      round(pinewood,x,-.75,z,h*.055,h*.34+.75,h*.055,.7,6);
      const turn=random()*6, n=6;
      for(let i=0;i<4;i++){
        const y=h*(.17+i*.19), r=h*(.27-.052*i), top=y+h*(i===3?.27:.3);
        const at=(k,far,low)=>{const a=turn+i*.5+k*Math.PI/n;return [x+far*Math.cos(a),low,z+far*Math.sin(a)];};
        for(let k=0;k<2*n;k++) {
          const tip=k%2===0, a=at(k,tip?r:r*.74,tip?y-h*.035:y+h*.03), b=at(k+1,tip?r*.74:r,tip?y+h*.03:y-h*.035);
          face(k%4<2?needle:shadeNeedle,a,b,[x,top-h*.04,z]);
          const c=at(k,tip?r*.9:r*.66,tip?y+h*.012:y+h*.075), d=at(k+1,tip?r*.66:r*.9,tip?y+h*.075:y+h*.012);
          face(k%3?snow:drift,c,d,[x,top,z]);
        }
      }
    }
    // A cracked boulder under a rounded cap of snow; the cap follows the lean of the rock.
    function cliff(x,z,h,r) {
      const lean=(random()-.5)*r*.65, n=7, turn=random()*6, tall=h+1;
      const ring=(k,y,sag=0)=>Array.from({length:n},(_,i)=>{
        const a=turn+i*2*Math.PI/n, bump=k*(1+.14*Math.sin(i*2.4+turn));
        return [x+lean*(y+1)/tall+r*bump*Math.cos(a),y+sag*Math.sin(i*2.1+turn),z+r*.96*bump*Math.sin(a)];
      });
      const layers=[ring(1.04,-1),ring(1,h*.45),ring(.8,h-.06*r,.09*r),ring(.86,h+.05*r,.09*r),ring(.72,h+.22*r),ring(.36,h+.32*r)];
      for(let j=1;j<layers.length;j++) for(let i=0;i<n;i++) {
        const k=(i+1)%n, a=layers[j-1], b=layers[j];
        face(j<3?[rock,rockDark,stone][(i+j)%3]:j===3?driftEdge:j===4?snow:drift,a[i],a[k],b[k],b[i]);
      }
      const crown=layers.at(-1);
      for(let i=2;i<n;i++) face(drift,crown[0],crown[i-1],crown[i]);
    }
    function cap(x,y,z,w,d,t=.16) {
      box(driftEdge,x,y-.03,z,w*1.02,t*.5,d*1.02,0,1.06);
      box(drift,x,y+t*.47-.03,z,w*1.07,t*.62,d*1.07,0,.62);
    }
    function lantern(x,y,z) {
      lamps.push(x,y+1.95,z+.31);
      box(rock,x,y-.05,z,.56,.33,.56,0,.8);
      cap(x,y+.28,z,.44,.44,.1);
      box(oak,x,y+.25,z,.25,1.26,.25);
      box(oak,x,y+1.48,z,.6,.15,.6);
      box(gold,x,y+1.63,z,.38,.56,.38,0,1.14);
      for(const s of [-1,1]) for(const k of [-1,1]) box(pinewood,x+s*.225,y+1.61,z+k*.225,.075,.6,.075);
      box(oak,x,y+2.18,z,.68,.13,.68);
      cap(x,y+2.31,z,.6,.6,.26);
    }
    // Two rails between capped posts, running along the edge of the approach.
    function fence(x,z,length) {
      for(const end of [-1,1]) {
        const at=z+end*length/2;
        box(rock,x,-.05,at,.44,.26,.44,0,.82);
        box(oak,x,.2,at,.24,.68,.24);
        cap(x,.88,at,.27,.27,.17);
      }
      for(const y of [.34,.64]) {
        box(oak,x,y,z,.1,.14,length);
        cap(x,y+.14,z,.13,length*.9,.08);
      }
    }
    // Weathered stone voussoirs over a clear opening, lit from within the side piers.
    function arch(x,z,span,rise) {
      const depth=1.7, r=span/2, spring=rise-r;
      for(const s of [-1,1]) {
        const px=x+s*(r+.55);
        box(rock,px,-.3,z,1.5,.9,depth+.35,0,.92);
        box(0x7f8ab0,px,.6,z,1.15,spring-.6,depth);
        box(rock,px,spring-.18,z,1.4,.42,depth+.2);
        const side=x+s*(r+1.75);
        box(rock,side,-.3,z+.1,1.6,1,depth+.45,0,.9);
        cap(side,.7,z+.1,1.3,depth+.1,.2);
        box(0x7f8ab0,side,.7,z,1.15,1.75,depth-.1);
        box(oak,side,1,z+depth/2-.03,.82,1.02,.1);
        box(gold,side,1.12,z+depth/2+.02,.56,.78,.1);
        box(oak,side,1.12,z+depth/2+.06,.07,.78,.07);box(oak,side,1.47,z+depth/2+.06,.56,.07,.07);
        lamps.push(side,1.5,z+depth/2+.4);
        box(rock,side,2.4,z,1.45,.38,depth+.1);
        cap(side,2.78,z,1.4,depth+.05,.34);
      }
      const blocks=9, wide=.95;
      for(let i=0;i<blocks;i++) {
        const a=Math.PI*(i+.03)/blocks, b=Math.PI*(i+.97)/blocks, key=i===4;
        const p=(q,k,front)=>[x+Math.cos(q)*k,spring+Math.sin(q)*k,z+front*depth/2*(key?1.12:1)];
        const inner=r, outer=r+wide*(key?1.22:1), tone=[rock,0x7f8ab0,0x9ca6c8][i%3];
        for(const f of [-1,1]) face(tone,p(a,inner,f),p(b,inner,f),p(b,outer,f),p(a,outer,f));
        face(rockDark,p(a,inner,-1),p(a,inner,1),p(b,inner,1),p(b,inner,-1));
        const high=Math.sin((a+b)/2);
        if(high>.45) {
          const q=(t,k,f)=>[x+Math.cos(t)*k,spring+Math.sin(t)*k,z+f*(depth/2+.1)];
          for(const f of [-1,1]) face(driftEdge,q(a-.03,outer-.1,f),q(b+.03,outer-.1,f),q(b+.03,outer+.14,f),q(a-.03,outer+.14,f));
          const ridge=t=>[x+Math.cos(t)*(outer+.36),spring+Math.sin(t)*(outer+.36),z];
          for(const f of [-1,1]) face(f>0?drift:snow,q(a-.03,outer+.14,f),q(b+.03,outer+.14,f),ridge(b+.03),ridge(a-.03));
        } else face(rockDark,p(a,outer,-1),p(b,outer,-1),p(b,outer,1),p(a,outer,1));
      }
      box(pinewood,x,rise-.62,z,.1,.6,.1);
      box(oak,x,rise-.72,z,.62,.14,.62);
      box(gold,x,rise-1.3,z,.42,.58,.42,0,1.15);
      box(oak,x,rise-1.4,z,.5,.12,.5);
      lamps.push(x,rise-1,z+.5);
    }
    // A timber cottage half buried in snow; the gable faces the outpost.
    function cottage(x,z,k) {
      const w=2.1*k, d=1.7*k, wall=1.7*k, peak=3.5*k, eave=2.65*k;
      for(const s of [-1,1]) for(const e of [-1,1]) {
        box(rock,x+s*w,-.2,z+e*d,.75*k,.75*k,.75*k,0,.85);
        box(oak,x+s*w*.96,.4*k,z+e*d*.96,.36*k,wall,.36*k);
        cap(x+s*w,.55*k,z+e*d,.6*k,.6*k,.14*k);
      }
      box(plank,x,0,z,2*w-.2,wall+.35*k,2*d-.2);
      face(plank,[x-w,wall,z+d-.08],[x+w,wall,z+d-.08],[x,peak-.15*k,z+d-.08]);
      box(oak,x,wall+.05*k,z+d,2*w,.24*k,.2*k);
      box(gold,x-.95*k,.75*k,z+d-.03,.72*k,.72*k,.12);box(gold,x+.95*k,.75*k,z+d-.03,.72*k,.72*k,.12);
      box(gold,x,wall+.55*k,z+d-.03,.6*k,.6*k,.12);
      for(const c of [-.95,.95]) {box(oak,x+c*k,.75*k,z+d+.05,.07*k,.72*k,.05);box(oak,x+c*k,1.08*k,z+d+.05,.72*k,.07*k,.05);}
      lamps.push(x-.95*k,1.1*k,z+d+.4,x+.95*k,1.1*k,z+d+.4);
      box(oak,x,0,z+d,.7*k,1.35*k,.16);box(pinewood,x,.02,z+d+.06,.5*k,1.2*k,.1);
      for(const s of [-1,1]) {
        const slope=(u,y0,front)=>[x+s*eave*u,peak+(wall-.25*k-peak)*u+y0,z+front*(d+.45*k)];
        face(roof,slope(0,0,1),slope(1,0,1),slope(1,0,-1),slope(0,0,-1));
        face(oak,slope(0,0,1),slope(1,0,1),slope(1,-.26*k,1),slope(0,-.28*k,1));
        // Snow stops short of the eave in an uneven edge.
        const lip=[.86,.7,.9,.74,.84];
        for(let i=0;i<4;i++) {
          const f=q=>1.04-q*2.08/4;
          const a=slope(0,.42*k,f(i)),b=slope(0,.42*k,f(i+1)),c=slope(lip[i],.3*k,f(i)),e=slope(lip[i+1],.3*k,f(i+1));
          face(i%2?snow:drift,a,c,e,b);
          face(driftEdge,c,e,slope(lip[i+1]+.02,.02,f(i+1)),slope(lip[i]+.02,.02,f(i)));
          if(i===0) face(drift,a,c,slope(lip[0],.0,1.04),slope(0,.0,1.04));
        }
      }
      box(stone,x+.95*k,peak-.9*k,z-.4*k,.8*k,1.7*k,.8*k);
      box(rock,x+.95*k,peak+.7*k,z-.4*k,.98*k,.2*k,.98*k);
      cap(x+.95*k,peak+.9*k,z-.4*k,.9*k,.9*k,.3*k);
    }
    // Low snowed-over rocks with frost grass and a sliver of ice.
    function outcrop(x,z,k) {
      cliff(x,z,.5*k,.8*k);cliff(x+.85*k,z+.35*k,.22*k,.55*k);cliff(x-.75*k,z+.4*k,.16*k,.5*k);
      round(ice,x+.42*k,-.05,z+.62*k,.24*k,.62*k,.2*k,.3,5,.1*k);
      for(let i=0;i<5;i++) {
        const a=i*1.25, lean=.28*k;
        face(i%2?0x8fd0dc:0x5fa3b8,[x-.55*k,.18*k,z+.75*k],[x-.5*k+.1*k*Math.cos(a+1.4),.42*k,z+.75*k+.1*k*Math.sin(a+1.4)],[x-.55*k+lean*Math.cos(a),.68*k,z+.75*k+lean*Math.sin(a)]);
      }
    }
    function tower(x,z,h) {
      lamps.push(x,h+1.61,z+1.82);
      box(slate,x,-1,z,3.8,h+1,3.8,0,.8);
      box(stone,x,h,z,3.85,.5,3.85);
      box(beam,x,h+.5,z,3.32,2.28,3.32);
      for(const s of [-1,1]){
        box(bark,x+s*1.46,h+.5,z+1.6,.29,2.4,.29);
        box(gold,x+s*.39,h+1.12,z+1.68,.63,.99,.09);
        box(fire,x-Math.sign(x)*1.68,h+1.12,z+s*.39,.08,.99,.63);
      }
      box(bark,x,h+2.78,z,4.65,.36,4.65);
      box(slate,x,h+3.14,z,4.9,2.7,4.9,0,.05);
      box(snow,x,h+3.65,z,4.2,2.32,4.2,0,.035);
      box(bark,x,h+5.8,z,.12,2.47,.12);
      face(banner,[x,h+8.2,z],[x-2.95,h+7.6,z-.38],[x,h+7,z]);
    }

    // Keep the center lane flat and leave the approach unobstructed.
    for(const s of [-1,1]) {
      for(let i=0;i<25;i++) {
        const z=-3-i*2.27+random(), x=s*(8.6+random()*3.5);
        if(valley) cliff(x,z,4+random()*7,2+random()*2.1);
        else if(id===1 && z<-33) continue;
        else if(!bridge || z<-34) pine(x,z,5+random()*6);
        if(i%3===0) pine(s*(13+random()*4),z,8+random()*9);
      }
      for(let i=0;i<26;i++){
        const z=-5-random()*45;
        if(!bridge || z<-35) cliff(s*(6.45+random()*2.55),z,.09+random()*.67,.53+random()*1.25);
      }
      for(let i=0;i<40;i++){
        const z=-random()*40;
        const x=s*(3.15+random()*2.24);
        round(i%3?0x96b8db:0xe2f2ff,x,-.02,z,.08+random()*.24,.032,.15+random()*.55,1,5);
      }
      if(!bridge) {
        for(const z of [-13,-24,-36]) {
          const x=s*(5.35-z*.02);
          box(stone,x,0,z,1.28,.57,1.2,0,.75);
          lantern(x,.57,z);
        }
        for(const z of [-9.4,-18.2]) fence(s*(5.5-z*.02),z,3.3);
        for(const z of [-6,-21.4,-28.5]) outcrop(s*(5.9-z*.03),z,.8+random()*.35);
      }
    }
    if(id===2) {
      tower(-7.8,-31,3.2);
      tower(8.1,-25,2);
    }
    if(bridge) {
      const start=id===3?-23:id===4?3:9;
      const end=id===5?-15:start-32;
      for(let z=start;z>end;z-=2){
        for(let j=0;j<4;j++) box([0x8796b3,0x869fbb,0x8595ab][Math.floor(random()*3)],(j-1.5)*2.7,.001,z-1,2.682,.032,1.97);
      }
      for(const s of [-1,1]) {
        const x=s*5.49;
        box(0x225676,s*15,0,(start+end)/2,19,.022,start-end);
        box(slate,x,0,(start+end)/2,.5,.71,start-end);
        for(let z=start;z>=end;z-=6) {
          box(stone,x,0,z,.96,1.14,.96,0,.85);
          box(snow,x,1.14,z,1,.13,1);
          lantern(x,1.27,z);
        }
        tower(s*6.9,end-2.3,4.5);
      }
    }
    if(id===7 || id===8) {
      for(const z of id===7?[-24,-31,-38]:[-32]){
        for(const s of [-1,1]) {
          box(beam,s*5.25,0,z,.77,6.6,.86);
          box(bark,s*5.25,5.4,z,.98,.54,1);
          lantern(s*4.82,1,z+.65);
        }
        box(bark,0,6.5,z,12,.82,1.12);
        box(snow,0,7.32,z,12,.25,1.17);
      }
    }
    if(id===8 || id===9) {
      tower(-6.9,-23,5); tower(6.9,-23,5);
    }
    if(id===6 || id===10) for(const s of [-1,1]){
      for(let i=0;i<18;i++){
        const z=-16-random()*28;
        round(id===10?0xca70ff:0x93e7ff,s*(5.65+random()*2),0,z,.34,1+random()*4,.54,.01,5,s*.72);
      }
    }
    for(let i=0;i<29;i++){
      const x=-28+i*1.94;
      pine(x,-50-random()*6,2.4+random()*5);
    }
    mist.material.uniforms.tint.value.setHex(valley?0x8b75ae:0x87b4d2);
    // A different silhouette at each vanishing point.
    const far=-45;
    if(id===1) {
      arch(0,far+3,6.4,7.6);
      cottage(-9.6,far+4,1.4);cottage(9.7,far+3,1.35);
      for(const s of [-1,1]) lantern(s*4.4,.1,far+8);
    } else if(id===2) {
      box(stone,0,.05,far,10,.53,10);
      for(const s of [-1,1]) for(let j=0;j<3;j++) lantern(s*4,.46,far+j*3);
    } else if(id===5 || id>=9){
      for(const s of [-1,1]){
        cliff(s*6,far,10,4.7);
        for(let j=0;j<4;j++) round(id===5?0x93e7ff:0xca70ff,s*(2+j*.97),0,far+3,.6,2+j*1.63,.6,.015,5,-s);
      }
      if(id>=9){
        box(0x11132b,0,0,far,7,5,1);
        for(const s of [-1,1]) face(0xd792ff,[s*.72,2,far+1],[s*2,2.75,far+1],[s*1.7,2,far+1]);
      }
    } else if(id===6){
      for(const s of [-1,1]){ box(bark,s*3.6,0,far,.86,6,1); lantern(s*2.9,0,far+1); }
      box(beam,0,5.8,far,9.2,1,1); box(snow,0,6.8,far,9.4,.3,1.2);
    } else {
      const h=id===8?7:id===4?5:3;
      for(const s of [-1,1]) tower(s*4.3,far,h);
      if(id!==8) arch(0,far+.6,4.4,h+2.4);
    }
    halos.geometry.dispose();
    halos.geometry=new THREE.BufferGeometry();
    halos.geometry.setAttribute('position',new THREE.Float32BufferAttribute(lamps,3));
    terrain=finish();
  };
}
