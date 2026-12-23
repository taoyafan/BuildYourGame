import * as THREE from '../node_modules/three/build/three.module.min.js';
import { keep, sculpt, tube } from './soft-mesh.js';

// The player's right hand. It lives in spear space: +Z runs to the tip, and because the held spear is
// turned to face away from the camera, -X is the right of the screen.
const leather=0xa85c44, crease=0x7a3d2e, cream=0xffeccc, brass=0xffa030, cloth=0x3f5cf0, dusk=0x2c43bd;
const HOLD=.19;
const paint=keep(new THREE.MeshLambertMaterial({vertexColors:true,toneMapped:false}));

// The forearm leaves the wrist towards the lower right corner and the camera.
const wrist=new THREE.Vector3(-.105,-.05,-.075), reach=new THREE.Vector3(-.34,-.72,-.5).normalize();
const onArm=(t,...r)=>[...wrist.clone().addScaledVector(reach,t).toArray(),...r];

function buildGrip() {
  const clay=sculpt(new THREE.Group()), {blob,limb,hard}=clay;
  // Four fingers wrap under the shaft and close over its left side.
  for(let i=0;i<4;i++) {
    const z=.103-i*.062, k=[.94,1,.98,.86][i];
    limb([[-.085,-.045,z-.01,.034*k],[-.03,-.09*k,z,.039*k],[.05,-.074*k,z+.004,.041*k],[.083,-.008,z+.004,.04*k],[.052,.045,z,.035*k],[.03,.052,z,.012]],
      8,9,(u,v)=>[leather,(v>.93?.72:1.02)-.2*Math.exp(-(((v-.52)/.06)**2))]);
  }
  blob([-.082,-.012,.004],[.07,.092,.135],leather,12,8);
  // The thumb lies across the top, pointing up the shaft.
  limb([[-.1,.03,-.075,.045],[-.075,.075,-.01,.051],[-.022,.088,.06,.043],[.012,.079,.103,.035],[.021,.072,.12,.01]],9,9,
    (u,v)=>[leather,1.08-.16*Math.exp(-(((v-.55)/.05)**2))]);
  limb([onArm(-.05,.07),onArm(.04,.077),onArm(.1,.09),onArm(.13,.094)],11,5,()=>[crease,1]);
  // Rolled cream cuff, brass band, then the wide blue sleeve.
  limb([onArm(.1,.05),onArm(.105,.118),onArm(.135,.137),onArm(.172,.135),onArm(.195,.11)],16,8,u=>[cream,.93+.07*Math.sin(u*Math.PI*8)]);
  limb([onArm(.18,.09),onArm(.182,.141),onArm(.2,.147),onArm(.218,.143),onArm(.22,.1)],16,6,()=>[brass,1.25]);
  limb([onArm(.21,.12),onArm(.25,.138),onArm(.42,.158),onArm(.7,.185),onArm(1.1,.21)],16,8,
    (u,v)=>[v<.6?cloth:dusk,.95+.1*Math.cos(u*Math.PI*6+.6)]);
  // The badge sits on the side of the sleeve that faces the player.
  const side=new THREE.Vector3(.35,.3,-.9); side.addScaledVector(reach,-side.dot(reach)).normalize();
  const across=reach.clone().cross(side), centre=wrist.clone().addScaledVector(reach,.335);
  const at=(a,r,lift)=>centre.clone().addScaledVector(side,.148+lift-r*r*2.4).addScaledVector(reach,r*Math.cos(a)).addScaledVector(across,r*Math.sin(a)).toArray();
  const rim=Array.from({length:8},(_,i)=>at(i*Math.PI/4,i%2?.027:.082,.012));
  hard([rim,rim.map(()=>at(0,0,.04))],(_,j)=>j%2?0xffd25c:0xfff0ae);
  hard(tube([onArm(1.08,.2),onArm(1.1,.01)],8),()=>dusk);
  return keep(clay.finish().geometry);
}

let shape;
export function createSpearGrip() {
  const hand=new THREE.Mesh(shape??=buildGrip(),paint);
  hand.name='grip';
  hand.position.z=HOLD;hand.scale.setScalar(.88);
  hand.receiveShadow=true;
  return hand;
}
