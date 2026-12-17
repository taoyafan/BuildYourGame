import * as T from 'three';
import { clamp, ease } from './course.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const Q=()=>new T.Quaternion();
const X=V(1,0,0), Y=V(0,1,0), Z=V(0,0,1), FRONT=V(0,0,1);
const fade=(lo,hi,v)=>ease(clamp((v-lo)/(hi-lo),0,1));

function linen() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(96,96);
  for(let j=0;j<96;j++)for(let i=0;i<96;i++){
    const k=(j*96+i)*4;
    const cord=Math.sin(i*Math.PI*.5+j*.3)*3.8+Math.sin(j*Math.PI*.5-i*.31)*4.7;
    const fibre=Math.sin(i*19.66+j*15.55)*2 + Math.sin(i*.31+j*.41)*3.5;
    pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=Math.round(241+cord+fibre);
    pixels.data[k+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(4.4,4.9);return t;
}

function makeTail(parent, material, length, side, width) {
  const rows=15, xyz=new Float32Array((rows+1)*3*3),uv=[],ix=[];
  for(let j=0;j<=rows;j++)for(let k=0;k<3;k++){
    const i=j*3+k;uv.push(k*.5,j/rows);
    if(j&&k)ix.push(i,i-1,i-4,i,i-4,i-3);
  }
  const geo=new T.BufferGeometry(),p=new T.BufferAttribute(xyz,3);
  geo.setAttribute('position',p);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(ix);
  const mesh=new T.Mesh(geo,material);mesh.name='ExteriorSilk'+side;mesh.frustumCulled=false;mesh.castShadow=false;parent.add(mesh);
  return (time,lift,bank)=>{
    for(let j=0;j<=rows;j++){
      const t=j/rows,wind=t*t*(.10+.38*lift),wave=Math.sin(time*4.9+t*7.6+side)*(.017+.030*lift)*t;
      const x=side*(.041+t*.062+t*t*.070)+Math.sin(time*3.6+t*5.4+side*.32)*t*(.051+lift*.074)+bank*t*t*.065;
      // The attachment is already outside the back. Every ribbon vertex travels backwards from it.
      const z=-.012-.104*t-.086*t*t-wind+wave;
      const y=-length*t+t*t*lift*.29+Math.sin(time*3.1+t*3.7)*.020*t;
      for(let k=0;k<3;k++){
        const u=k-1,thin=width*(1-.48*t);
        p.setXYZ(j*3+k,x+u*thin,y+u*Math.sin(t*6+time*3.2)*thin*.42,z-.01*u*u-.011*Math.abs(u)*t+.006*u*Math.sin(t*7));
      }
    }
    p.needsUpdate=true;mesh.geometry.computeVertexNormals();
  };
}

export function makeClimber(scene, kit) {
  const root=new T.Group(),art=kit.avatar;root.add(art);scene.add(root);
  const fabric=linen();
  const textile=new Set(['Hemp','InkLinen','BlueLining','CharcoalLinen','WineSilk']);
  const recolor={InkLinen:0x314551,BlueLining:0x526870,Hemp:0xafa899,CharcoalLinen:0x485453,WineSilk:0x873530};
  const materialSeen=new Set();
  art.traverse((obj)=>{
    if(!obj.isMesh)return;
    obj.castShadow=true;obj.receiveShadow=false;
    if(obj.isSkinnedMesh)obj.frustumCulled=false;
    const material=obj.material;
    if(materialSeen.has(material))return;
    materialSeen.add(material);
    if(textile.has(material.name)){material.map=fabric;material.needsUpdate=true;}
    if(recolor[material.name])material.color.set(recolor[material.name]);
    material.envMapIntensity=.50;
    // An open coat shows its inner cloth at the lower flaps.
    if(material.name==='InkLinen')material.side=T.DoubleSide;
  });
  const bones=new Map();
  const rest=new Map();
  root.updateMatrixWorld(true);
  art.traverse((o)=>{
    if(!o.isBone)return;
    bones.set(o.name,o);
    rest.set(o.name,{world:o.getWorldQuaternion(Q()),pos:o.getWorldPosition(V()),local:o.quaternion.clone()});
  });
  const get=(name)=>{
    const o=bones.get(name);if(!o)throw Error('Missing wanderer bone '+name);return o;
  };
  const rigRot=Q(),parentRot=Q(),swing=Q(),world=Q(),spineTilt=Q(),spineLean=Q(),sway=Q();
  const dir=V(),base=V(),knee=V(),pole=V(),target=V(),axis=V(),part=V(),origin=V(),originParent=V();
  const temporary=V(),capePos=V(),capeRef=V(0,1.287,-.237).sub(rest.get('Chest').pos);
  const cape=new T.Group();cape.name='BackSilkAnchor';root.add(cape);
  const silkA=new T.MeshStandardMaterial({color:0x9d3834,roughness:.75,side:T.DoubleSide,map:fabric});
  const silkB=new T.MeshStandardMaterial({color:0x602935,roughness:.78,side:T.DoubleSide,map:fabric});
  const red=makeTail(cape,silkA,.57,-1,.033), wine=makeTail(cape,silkB,.47,1,.028);
  const pelvis=get('Pelvis'),chest=get('Chest'),head=get('Head'),spine=get('Spine');
  const pelvisLocal=pelvis.position.clone();
  const descriptions=[];
  for(const [side,s] of [['L',1],['R',-1]])for(const foot of [true,false]){
    const names=foot?['Thigh','Shin','Foot']:['Arm','Forearm','Hand'];
    const [a,b,c]=names.map((n)=>n+side);
    const aDir=rest.get(b).pos.clone().sub(rest.get(a).pos),bDir=rest.get(c).pos.clone().sub(rest.get(b).pos);
    const la=aDir.length(),lb=bDir.length();
    descriptions.push({s,a,b,c,first:get(a),second:get(b),last:get(c),aDir:aDir.normalize(),bDir:bDir.normalize(),la,lb,foot});
  }
  function placeRotation(bone,absolute) {
    bone.parent.getWorldQuaternion(parentRot);
    world.copy(rigRot).multiply(absolute);
    bone.quaternion.copy(parentRot.invert().multiply(world));
    bone.updateMatrix();
    bone.updateWorldMatrix(false,true);
  }
  function aimBone(bone,key,ref,where,from){
    dir.copy(where).sub(from).normalize();
    swing.setFromUnitVectors(ref,dir).multiply(rest.get(key).world);
    placeRotation(bone,swing);
  }
  function solve(desc,destination,hint){
    desc.first.getWorldPosition(origin);
    root.worldToLocal(origin);
    axis.copy(destination).sub(origin);
    const max=desc.la+desc.lb-.004;
    const d=clamp(axis.length(),.15,max);
    axis.normalize();
    const x=(desc.la*desc.la-desc.lb*desc.lb+d*d)/(2*d);
    const y=Math.sqrt(Math.max(0,desc.la*desc.la-x*x));
    pole.copy(hint).addScaledVector(axis,-hint.dot(axis)).normalize();
    knee.copy(origin).addScaledVector(axis,x).addScaledVector(pole,y);
    target.copy(origin).addScaledVector(axis,d);
    aimBone(desc.first,desc.a,desc.aDir,knee,origin);
    aimBone(desc.second,desc.b,desc.bDir,target,knee);
  }
  return {
    root,
    pose({time,charge=0,launchCharge=0,phase=0,moving=false,forward=1,tumble=0,overshoot=false,idle=true}) {
      const p=clamp(phase,0,1),fall=ease(clamp(tumble,0,1));
      const load=moving?launchCharge*(1-fade(0,.24,p)):charge;
      const sail=moving?Math.sin(Math.PI*p):0;
      const extend=sail*(.38+.26*launchCharge);
      const settle=(idle&&!moving)?Math.sin(time*2.1)*.006:0;
      const spread=fall*(overshoot?.54:.13);
      // Release at p=0 inherits exactly the crouch, limbs, torso and ribbon lift of this charge.
      pelvis.position.copy(pelvisLocal).add(temporary.set(0,-.107*load-.016*sail+(overshoot?-.07:-.10)*fall+settle,-.043*load));
      spine.quaternion.copy(rest.get('Spine').local).multiply(spineTilt.setFromAxisAngle(X,.21*load+.23*sail+(overshoot?-.59:.60)*fall));
      chest.quaternion.copy(rest.get('Chest').local).multiply(spineLean.setFromAxisAngle(Z,forward*(.03*load+.09*sail)+(overshoot?.36:-.16)*fall));
      head.quaternion.copy(rest.get('Head').local).multiply(spineTilt.setFromAxisAngle(X,-.09*load-.05*sail+(overshoot?.08:-.16)*fall));
      root.updateMatrixWorld(true);root.getWorldQuaternion(rigRot);
      for(const desc of descriptions){
        const ahead=desc.s===forward;
        if(desc.foot){
          const fx=desc.s*(.112+.023*sail+fall*(overshoot?.091:.053));
          const lift=.107+(ahead?.093*load:.007*load)+sail*(ahead?.282:.139)+fall*(overshoot?.035:.274);
          const z=(ahead?.083:-.067)+(ahead?.162*load:-.039*load)+(ahead?extend:-.73*extend)+(ahead?spread:-spread);
          base.set(fx,lift,z);
          solve(desc,base,FRONT);
          sway.setFromAxisAngle(X,(ahead?-.23:.25)*sail + fall*(ahead?-.35:.38))
            .multiply(rest.get(desc.c).world);
        }else{
          const handZ=.006+(ahead?-.095:.119)*load+(ahead?-.42:.42)*extend+(ahead?-fall*.21:fall*.27);
          const handX=desc.s*(.292+.075*load+.14*sail+fall*(overshoot?.28:.19));
          base.set(handX,.868+.06*load+.21*sail+.30*fall,handZ);
          part.set(desc.s*.16,0,.98).normalize();
          solve(desc,base,part);
          sway.setFromAxisAngle(Y,desc.s*(-.13*load-.40*sail)-fall*.43*desc.s)
            .multiply(rest.get(desc.c).world);
        }
        placeRotation(desc.last,sway);
      }
      chest.getWorldPosition(originParent);
      root.worldToLocal(originParent);
      chest.getWorldQuaternion(parentRot);swing.copy(rigRot).invert().multiply(parentRot).multiply(world.copy(rest.get('Chest').world).invert());
      cape.quaternion.copy(swing);
      capePos.copy(capeRef).applyQuaternion(swing).add(originParent);
      cape.position.copy(capePos);
      const streaming=clamp(.26*load+.84*sail+.90*fall,0,1);
      red(time,streaming,forward*sail+fall);
      wine(time,.85*streaming,forward*sail+fall);
    },
  };
}
