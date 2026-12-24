import * as THREE from '../node_modules/three/build/three.module.min.js';
import { batch } from './facets.js';
import { TAU, along, halo, keep, sculpt, smooth } from './soft-mesh.js';

// Shared rig and lighting. A look can supply its own costume, hood and casting pose.
const snow=0xeef5ff, voidFace=0x08070d;

// Lambert cloth lit by the weapon it carries: wrap light near the glow, blue in the shade.
// Broad mottling in object space keeps the smooth surfaces from looking like plastic.
function clothMaterial(uniforms) {
  const material=new THREE.MeshLambertMaterial({vertexColors:true,toneMapped:false});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='attribute float sway;\nuniform float clothTime,castWind;\nvarying vec3 clothAt;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      clothAt=position;
      transformed.x+=sway*.075*sin(clothTime*2.3+position.y*5.);
      transformed.z+=sway*.06*(1.+sin(clothTime*1.7+position.y*4.));
      transformed.yz+=castWind*sway*vec2(.52,.35);`);
    shader.fragmentShader=`uniform vec4 weaponLight;
      uniform vec3 weaponHue;
      uniform vec3 shadeHue;
      varying vec3 clothAt;
      float grain(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*4375.85);}
      float mottle(vec3 p){
        vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(grain(i),grain(i+vec3(1,0,0)),f.x),mix(grain(i+vec3(0,1,0)),grain(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(grain(i+vec3(0,0,1)),grain(i+vec3(1,0,1)),f.x),mix(grain(i+vec3(0,1,1)),grain(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 toGlow=(viewMatrix*vec4(weaponLight.xyz,1.)).xyz+vViewPosition;
      float gap=length(toGlow);
      float lit=weaponLight.w*clamp((dot(normal,toGlow/gap)+.4)/1.4,0.,1.)/(1.+gap*gap*1.5);
      float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight=outgoingLight*.88+diffuseColor.rgb*(weaponHue*lit+shadeHue);
      outgoingLight+=vec3(.05,.1,.22)*min(vec3(1.),diffuseColor.rgb*3.)*edge*edge*edge*(1.-min(1.,lit));
      outgoingLight*=.87+.26*mottle(clothAt*9.);
      #include <opaque_fragment>`);
  };
  return material;
}

// Angle runs around the body; the face looks toward -Z.
const front=a=>Math.max(0,-Math.sin(a)), back=a=>Math.max(0,Math.sin(a));
const lumps=(a,b,seed)=>1+.06*Math.sin(a*9+seed)+.045*Math.sin(a*14+b*2+seed*2);

// The cape is a wide bell, so the bundled figure reads as a triangle under a big head.
const capeAt=(a,v,grow=0)=>{
  const hem=.4-.05*back(a)+.02*Math.cos(3*a+1), gather=Math.cos(7*a+.4)+.5*Math.cos(11*a+1.7);
  const r=along([[0,.545],[.3,.5],[.62,.39],[1,.25]],v)*(1+.05*(1-v)*gather)+grow;
  return [r*Math.cos(a),hem+(1.02-hem)*v,r*.9*Math.sin(a)];
};
const EYE_Y=.33;
const onFace=(x,y)=>-.1-.235*Math.sqrt(Math.max(0,1-(x/.35)**2-((y-.29)/.29)**2));

// Upright eyes sit close together in the gap between brim and scarf, wrapped around the face for the profile.
function buildEyes({sheet}) {
  const dot=(x0,y0,rx,ry,lift,paint)=>sheet(16,3,(u,v)=>{
    const x=x0+v*rx*Math.cos(u*TAU), y=y0+v*ry*Math.sin(u*TAU);
    return [x,y-EYE_Y,onFace(x,y)-lift];
  },paint);
  for(const s of [-1,1]) {
    dot(s*.108,EYE_Y,.052,.08,.006,(u,v)=>[v<.9?0xffe04f:0xffc02e,1]);
    dot(s*.108+.013,EYE_Y+.032,.018,.024,.012,()=>[0xfffbe0,1]);
  }
}

// Everything cut from cloth, in the colors of one look.
// `wrap` is the main color of the scarf, `tail` the cut of the hood and `snow` a drift on its crown.
function tailor({coat,under,trim,scarf,wrap=trim,stitch,lining,glove,tail='long',snow:drift=true},gear) {
  // Fleece roll around a closed loop. `at(a)` gives the centre and the outward direction; `across` is the other axis.
  function fleece(sheet,at,across,wide,deep,seed=0,U=32) {
    sheet(U,6,(u,v)=>{
      const a=u*TAU, b=v*TAU, [c,o]=at(a), k=lumps(a,b,seed);
      return [0,1,2].map(q=>c[q]+o[q]*wide*k*Math.cos(b)+across[q]*deep*k*Math.sin(b));
    },(u,v)=>[trim,.94+.09*Math.sin(u*TAU*9+seed)]);
  }

  function buildBody(clay) {
    const {sheet,blob,limb}=clay;
    for(const s of [-1,1]) blob([s*.17,.1,-.09],[.135,.115,.2],glove,10,6);
    sheet(26,5,(u,v)=>{
      const a=u*TAU, r=along([[0,.32],[.2,.42],[.4,.44],[1,.38]],v)*(1+.05*(1-v)*Math.cos(8*a));
      return [r*Math.cos(a),along([[0,.27],[.2,.17],[.4,.22],[1,.56]],v),r*.9*Math.sin(a)];
    },(u,v)=>[under,(v<.3?.5:1.05-.5*v)*(1+.16*Math.cos(8*u*TAU))]);
    sheet(34,7,(u,v)=>{
      const a=u*TAU;
      if(v>0) return capeAt(a,(v-1/7)*7/6);
      const [x,y,z]=capeAt(a,0);return [x*.86,y+.05,z*.86];
    },(u,v)=>v===0?[lining,1]:[v<.2?stitch:coat,(1.04-.1*v)*(1+.16*(1-v)*Math.cos(7*u*TAU+.4))*(1-.5*smooth(.74,1,v))]);
    // A fleece placket closes the cape a little off centre.
    const seam=-Math.PI/2-.2;
    limb([.0,.3,.6,.86].map(v=>[...capeAt(seam,v,.012),.062,.032]),9,7,(u,v)=>[trim,.97-.35*smooth(.7,1,v)],{across:[1,0,0]});
    // The free arm peeks out from under the cape.
    limb([[-.33,.72,-.12,.1],[-.42,.56,-.24,.125],[-.4,.5,-.33,.12]],10,4,()=>[coat,.85]);
    limb([[-.415,.535,-.27,.1],[-.41,.515,-.31,.15],[-.395,.49,-.36,.15],[-.385,.475,-.39,.09]],10,5,u=>[trim,.95+.08*Math.sin(u*TAU*4)]);
    blob([-.37,.45,-.44],[.1,.105,.115],glove,10,6);
    blob([-.285,.475,-.46],[.04,.055,.045],glove,8,5);
    gear(clay);
    limb([[-.42,.66,.2,.03,.045],[-.1,.63,.5,.03,.045],[.28,.61,.54,.03,.045],[.5,.62,.2,.03,.045]],6,8,()=>[0x5a3322,1],{across:[0,0,1]});
  }

  function buildScarf({sheet,limb}) {
    // One broad cloth wound twice and pushed up to the eyes. The section is a flattened band, cut by slanting
    // creases; a round section reads as lips. A colored panel runs through both turns at the front.
    const seam=[4.02,5.62], groove=(x,w)=>Math.exp(-x*x/w);
    for(const [y,R,thick,tall,phase] of [[.925,.36,.085,.13,0],[1.085,.392,.095,.135,2.2]]) {
      const at=(a,v)=>{
        const b=(v-.5)*TAU, c=Math.cos(b), n=Math.sin(b), f=front(a);
        const crease=.3*groove(b-.45-.7*Math.sin(a+phase),.05)+.26*groove(b+.55-.6*Math.sin(a*2+1+phase),.045);
        const r=R+thick*(Math.sign(c)*Math.abs(c)**.6*(1-(c>0?crease:0))+.12*Math.sin(a*5+phase))+.03*f*f;
        return [[r*Math.cos(a),y+.02*Math.sin(a*2+phase)-.015*f*f+tall*n,-.045+r*Math.sin(a)],1-.75*crease];
      };
      for(const [from,to,U,tone] of [[seam[0],seam[1],14,scarf],[seam[1],seam[0]+TAU,24,wrap]])
        sheet(U,12,(u,v)=>at(from+(to-from)*u,v)[0],(u,v)=>[tone,at(from+(to-from)*u,v)[1]*(.88+.12*Math.sin((v-.5)*TAU))],{closed:false});
    }
    limb([[-.16,1.04,.3,.075,.055],[-.29,.98,.46,.1,.048],[-.38,.8,.58,.115,.034],[-.44,.6,.65,.12,.03],[-.52,.42,.73,.13,.028],[-.53,.4,.735,.1,.01]],8,12,
      (u,v)=>[v>.55&&v<.7||v>.8&&v<.93?scarf:wrap,.9+.14*Math.sin(u*TAU)],{wind:(u,v)=>v*v,across:[1,.1,-.25]});
  }

  function buildHood({sheet}) {
    // A slouchy hood pulled low: the brim presses on the brow, the crown is broad, the tail slumps behind.
    const rows=[ // z, y, rx, ry, tilt, x
      [-.02,.29,.004,.004,0,0],[-.05,.29,.35,.28,0,0],[-.29,.23,.345,.27,0,0],[-.29,.25,.375,.34,0,0],[-.17,.31,.415,.39,0,0],
      [0,.35,.425,.385,.05,0],[.15,.365,.385,.355,.2,.005],[.27,.375,.29,.275,.4,.02],[.37,.36,.195,.185,.8,.05],[.44,.29,.125,.115,1.2,.085],
      [.475,.19,.083,.078,1.45,.115],[.48,.09,.055,.053,1.6,.135],[.475,.03,.03,.03,1.65,.14],
    ];
    // The short cut closes into a blunt point at the back of the head.
    if(tail==='short') rows.splice(6,7,[.15,.365,.395,.37,.08,0],[.27,.355,.33,.315,.14,0],[.37,.33,.235,.235,.22,0],
      [.44,.295,.145,.15,.35,0],[.49,.255,.075,.08,.5,0],[.52,.22,.035,.037,.6,0],[.53,.205,.012,.012,.6,0]);
    const ease=(a,rim)=>rim*(.17*Math.cos(a)**2+.17*Math.max(0,-Math.sin(a)));
    sheet(26,rows.length-1,(u,v)=>{
      const j=Math.round(v*(rows.length-1)), [z,y,rx,ry,tilt,x]=rows[j], a=u*TAU+Math.PI/2;
      const rim=j<2?0:j<4?1:j===4?.5:0, slack=smooth(5,9,j);
      const w=1+.055*slack*Math.cos(5*a+.8)+.016*Math.cos(4*a+j);
      const h=ry*w*Math.sin(a);
      return [x+rx*w*Math.cos(a),y+h*Math.cos(tilt),z+h*Math.sin(tilt)+ease(a,rim)];
    },(u,v)=>{
      const j=Math.round(v*(rows.length-1)), a=u*TAU+Math.PI/2;
      if(j<3) return [lining,j===2?.7:.3];
      return [coat,(.9+.16*Math.sin(a))*(1+.14*smooth(5,9,j)*Math.cos(5*a+.8))];
    });
    fleece(sheet,a=>[[.345*Math.cos(a),.25+.318*Math.sin(a),-.3+ease(a,1)],[Math.cos(a),Math.sin(a),.3]],[0,0,1],.066,.085,1,34);
    // Snow settles on the crown in one soft, uneven drift.
    if(drift) sheet(20,4,(u,v)=>{
      const a=u*TAU, t=(1-v)*(.72+.12*Math.sin(3*a+.6)+.09*Math.sin(5*a+2)), lift=1+.085*smooth(0,.5,v)-.03;
      return [.425*lift*Math.sin(t)*Math.cos(a),.35+.39*lift*Math.cos(t),.03+.33*lift*Math.sin(t)*Math.sin(a)];
    },(u,v)=>[snow,.86+.14*v]);
  }
  function buildSleeve({limb,blob}) {
    limb([[-.04,-.06,.04,.1],[.09,.02,-.07,.135],[.17,.15,-.17,.14],[.185,.2,-.2,.12]],11,6,(u,v)=>[coat,.8+.25*v]);
    limb([[.175,.165,-.18,.11],[.185,.205,-.2,.165],[.195,.25,-.225,.165],[.2,.275,-.235,.09]],12,6,u=>[trim,.95+.08*Math.sin(u*TAU*4)]);
    blob([.215,.345,-.265],[.105,.115,.105],glove,10,6);
    blob([.135,.36,-.31],[.042,.062,.047],glove,8,5);
  }
  return {buildBody,buildScarf,buildHood,buildSleeve};
}

function buildFace({sheet}) {
  sheet(14,4,(u,v)=>{
    const r=v*.97, x=.35*r*Math.cos(u*TAU), y=.29+.29*r*Math.sin(u*TAU);
    return [x,y,onFace(x,y)];
  },()=>[voidFace,1]);
}

const HEAD=1.17;
// Sculpting takes several milliseconds, so each look is shaped once and shared by all its figures.
function shapesOf(look) {
  if(look.shapes) return look.shapes;
  const bench=new THREE.Group(), {buildBody,buildScarf,buildHood,buildSleeve}=tailor(look.cloth,look.gear);
  const shape=(...builders)=>{
    const clay=sculpt(bench);
    for(const build of builders) build(clay);
    return keep(clay.finish().geometry);
  };
  const charm=batch(bench);
  look.charm(charm.face);
  return look.shapes={
    body:look.costume?shape(look.costume):shape(look.coat??buildBody,buildScarf),
    head:shape(look.hood??buildHood,buildFace,look.hat??(()=>{})), eyes:shape(buildEyes), sleeve:shape(look.sleeve??buildSleeve),
    charm:keep(charm.finish().geometry),
  };
}

// Cloth carries its own wind and weapon light, so two figures on screen cannot share it.
// Scene cleanup disposes it; that returns it here with its shader still compiled.
const spareCloth=[];
function takeCloth() {
  const spare=spareCloth.pop();
  if(spare) {spare.spare=false;return spare;}
  const uniforms={clothTime:{value:0},castWind:{value:0},weaponLight:{value:new THREE.Vector4()},weaponHue:{value:new THREE.Vector3()},shadeHue:{value:new THREE.Vector3()}};
  const cloth={uniforms,material:clothMaterial(uniforms),spare:false};
  cloth.material.dispose=()=>{if(!cloth.spare){cloth.spare=true;spareCloth.push(cloth);}};
  return cloth;
}
const MOODS={cheer:1.5,startle:2.4};
const glowMat=keep(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}));

/*
 * look.light tints the cloth near the weapon and look.shade fills its dark side. look.hold describes the weapon: `at`/`lean`/`reach` place its +Z axis in the hand, `glow` names the part that
 * lights the cloth, `light` is the lamp position inside it, `loose` names the part that leaves on a throw
 * (the whole weapon when absent, nothing when `fixed`), `worn` straps it to the body instead of the hand, and `stir(part,t)` animates the glow and returns its brightness.
 * look.hat adds to the hood, look.sleeve replaces the raised arm, and look.twin gives the other hand the same sleeve and weapon.
 */
export function createNightWatch(look,weapon) {
  const {hold,phase=0}=look, shapes=shapesOf(look), {uniforms,material}=takeCloth();
  uniforms.weaponHue.value.fromArray(look.light);
  uniforms.shadeHue.value.fromArray(look.shade);
  uniforms.weaponLight.value.w=0;
  uniforms.castWind.value=0;
  const root=new THREE.Group(), torso=new THREE.Group(), head=new THREE.Group(), arm=new THREE.Group();
  const eyes=new THREE.Group(), charm=new THREE.Group();
  root.add(torso);torso.add(head,arm);head.add(eyes,charm);
  const wear=(parent,shape,paint=material)=>{
    const mesh=new THREE.Mesh(shape,paint);
    mesh.castShadow=mesh.receiveShadow=paint===material;
    parent.add(mesh);
  };
  wear(torso,shapes.body);wear(head,shapes.head);wear(arm,shapes.sleeve);
  wear(eyes,shapes.eyes,glowMat);wear(charm,shapes.charm,glowMat);
  head.position.set(0,look.headHeight??.92,-.03);
  head.scale.setScalar(look.headScale??HEAD);
  eyes.position.y=EYE_Y;
  // A small light of the companion's own element hangs from the tip of the hood.
  if(look.charmAt) charm.position.fromArray(look.charmAt);
  else charm.position.set(.142,.03,.475);
  const spark=halo(look.haloColor);
  spark.position.y=-.1;spark.scale.setScalar(.42);
  charm.add(spark);
  arm.position.set(.31,.82,-.1);
  if(weapon) {
    weapon.position.fromArray(hold.at);
    weapon.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(...hold.lean).normalize());
    weapon.scale.setScalar(hold.reach);
    (hold.worn?torso:arm).add(weapon);
  }
  let other=null;
  if(look.twin) {
    other=arm.clone();
    other.position.x*=-1;other.scale.x=-1;
    torso.add(other);
  }
  const glow=weapon?.getObjectByName(hold.glow), at=new THREE.Vector3();
  const loose=hold.fixed?null:hold.loose?weapon?.getObjectByName(hold.loose):weapon, size=loose?.scale.x;
  const headAt=head.position.y;
  let swing=0, mood=null, age=0;
  const feel=name=>()=>{mood=name;age=0;torso.position.set(0,0,0);head.position.y=headAt;eyes.scale.x=1;};
  // Cheer: two hops with the weapon waved overhead. Startle: a jolt, then frozen and staring up.
  function act(dt) {
    age+=dt;
    if(age>=MOODS[mood]) {mood=null;torso.position.set(0,0,0);head.position.y=headAt;eyes.scale.x=1;return;}
    if(mood==='cheer') {
      const beat=age/.46, k=beat%1, up=beat<3?Math.sin(k*Math.PI):0, land=beat<3?Math.max(0,1-k*6)+Math.max(0,k*6-5):0;
      torso.position.y=.27*up;
      torso.scale.y*=1+.1*up-.13*land;
      torso.rotation.z+=.11*Math.sin(beat*Math.PI);
      head.rotation.x-=.16*up;head.rotation.z+=.16*Math.sin(beat*Math.PI);
      arm.rotation.x+=.14*up;arm.rotation.z=.34*Math.sin(age*15)*smooth(0,.15,age)*(1-smooth(1.2,MOODS.cheer,age));
      return;
    }
    const jolt=Math.sin(Math.min(1,age/.24)*Math.PI), stare=smooth(.12,.4,age)*(1-smooth(MOODS.startle-.35,MOODS.startle,age));
    torso.position.y=.15*jolt;
    torso.scale.y*=1+.09*jolt-.05*stare;
    torso.position.x=.007*stare*Math.sin(age*58);
    torso.rotation.set(.13*stare,0,0);
    head.position.y=headAt+.085*stare;
    head.rotation.set(-.4*stare-.1*jolt,0,.012*stare*Math.sin(age*47));
    arm.rotation.x=.24*stare;
    eyes.scale.set(1+.16*stare,1+.2*stare,1);
  }
  return {root,triggerThrow(){swing=1;},cheer:feel('cheer'),startle:feel('startle'),useLeftHand(){torso.scale.x*=-1;},update(dt,now){
    const t=now+phase;
    uniforms.clothTime.value=t;
    swing=Math.max(0,swing-dt*3.2);
    const follow=Math.sin(swing*Math.PI), late=Math.sin(Math.min(1,swing*1.35)*Math.PI);
    uniforms.castWind.value=(look.castWind??0)*late;
    const breath=Math.sin(t*2.2);
    torso.scale.y=Math.abs(torso.scale.x)*(1+.012*breath);
    torso.rotation.set(-.16*follow,-.16*follow,.012*Math.sin(t*1.1));
    head.rotation.set(.02*breath+.12*late,.09*Math.sin(t*.7),.03*Math.sin(t*1.1+.5));
    charm.rotation.set(.5*late+.1*Math.sin(t*2.9),0,.16*Math.sin(t*2.3));
    const blink=t%3.9;
    eyes.scale.y=blink<.14?Math.max(.08,Math.abs(blink-.07)/.07):1;
    arm.rotation.x=.03*Math.sin(t*2.3)-1.15*follow;
    arm.rotation.z=0;
    look.pose?.(torso,head,arm,follow,late,other,t);
    if(mood) act(dt);
    const held=Math.max(0,1-swing/.35);
    if(loose) {
      loose.visible=swing<.35;
      loose.scale.setScalar(size*(.3+.7*held));
    }
    if(glow) {
      const bright=hold.stir(glow,t);
      glow.updateWorldMatrix(true,false);
      glow.localToWorld(at.fromArray(hold.light));
      uniforms.weaponLight.value.set(at.x,at.y,at.z,(loose?held:1)*bright);
    }
  }};
}
