import * as T from 'three';
import { clamp, mix } from './course.js';

const v = (x, y, z) => new T.Vector3(x,y,z);
const up = v(0,1,0);
const dir = v(0,0,0);
const partColor = (color, roughness=.85) => new T.MeshStandardMaterial({color,roughness});
const ellipsoid = new T.SphereGeometry(1,12,8);
const tube = new T.CylinderGeometry(1,1,1,9);
const robeGeo = new T.CylinderGeometry(.8,1.08,1,10);
const hairGeo = new T.SphereGeometry(1,13,9,0,Math.PI*2,0,Math.PI*.61);
const meshPart = (parent,shape,m,x,y,z,sx,sy=sx,sz=sx) => {
  const mesh=new T.Mesh(shape,m);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;
};
const bone = (mesh,a,b,r,taper=r) => {
  dir.subVectors(b,a);
  mesh.position.copy(a).addScaledVector(dir,.5);
  mesh.scale.set(r,Math.max(.001,dir.length()),taper);
  mesh.quaternion.setFromUnitVectors(up,dir.normalize());
};

export function makeClimber(scene) {
  const root = new T.Group();scene.add(root);
  const body = new T.Group();root.add(body);
  const cloth=partColor(0xdbe6cc);
  const shade=partColor(0x3a5549);
  const shoemat=partColor(0x222f35);
  const socks=partColor(0xacbaa9);
  const skin=partColor(0xe4af83);
  const hair=partColor(0x292e34);
  const scarf=partColor(0xb54434);
  const lining=partColor(0xa25f48);
  const belt=partColor(0x537972);
  const gold=partColor(0xd8af67,.57);

  meshPart(body,robeGeo,cloth,0,.10,0,.25,.42,.17);
  meshPart(body,ellipsoid,cloth,0,.23,0,.25,.139,.17);
  meshPart(body,tube,belt,0,.052,0,.232,.07,.163);
  meshPart(body,ellipsoid,gold,.033,.052,-.158,.065,.035,.015);
  meshPart(body,tube,scarf,0,.302,.009,.137,.073,.128);
  // A red neck wrap and tails remain visible from the chase camera.
  const tail1=meshPart(body,robeGeo,scarf,-.08,.219,-.166,.040,.25,.028);
  const tail2=meshPart(body,robeGeo,lining,-.113,.248,-.195,.030,.14,.02);
  meshPart(body,ellipsoid,skin,0,.481,.018,.195,.205,.168);
  meshPart(body,hairGeo,hair,0,.522,-.009,.205,.182,.183);
  meshPart(body,ellipsoid,hair,0,.69,-.088,.095,.093,.076);
  meshPart(body,tube,gold,0,.645,-.092,.08,.022,.061);
  for(const s of [-1,1]){
    meshPart(body,ellipsoid,skin,s*.181,.465,.015,.036,.050,.036);
    meshPart(body,ellipsoid,hair,s*.177,.498,-.073,.029,.088,.063);
    meshPart(body,ellipsoid,shoemat,s*.062,.48,.171,.014,.013,.009);
  }
  const leg=()=>{
    const upper=meshPart(root,tube,shade,0,0,0,1);
    const shin=meshPart(root,tube,socks,0,0,0,1);
    const cuff=meshPart(root,ellipsoid,shade,0,0,0,.071,.065,.068);
    const foot=meshPart(root,ellipsoid,shoemat,0,0,0,.087,.06,.155);
    return { upper,shin,cuff,foot, hip:v(0,0,0),knee:v(0,0,0),ankle:v(0,0,0) };
  };
  const arm=()=>{
    return {
      upper:meshPart(root,tube,cloth,0,0,0,1),
      lower:meshPart(root,tube,cloth,0,0,0,1),
      hand:meshPart(root,ellipsoid,skin,0,0,0,.061,.067,.060),
      shoulder:v(0,0,0), elbow:v(0,0,0), wrist:v(0,0,0),
    };
  };
  const legs=[leg(),leg()],arms=[arm(),arm()];

  return {
    root,
    pose({time, charge=0, phase=0, moving=false, forward=1, tumble=0, overshoot=false, idle=true}) {
      const p=clamp(phase,0,1);
      const stretch=moving ? Math.sin(Math.PI*p*.85)*.52 : charge*.53;
      const fall=Math.min(1,tumble);
      const breath=idle ? Math.sin(time*2.8)*.009 : .0;
      const hipY=.631 - (moving ? 0 : charge*.097) + breath + (overshoot ? -fall*.2 : 0);
      body.position.set(0,hipY,-charge*.063);
      body.rotation.x=moving ? mix(-.20,.32,p) + fall*(overshoot?-.65:1.0) : charge*.22;
      body.rotation.z=fall*(overshoot ? -1.0 : .33);
      tail1.rotation.x=.27 + Math.sin(time*6.1)*.13 + stretch*.9;
      tail1.rotation.z=-.25 + Math.sin(time*2.8)*.12;
      tail2.rotation.x=.52 + Math.sin(time*6.1+.5)*.18 + stretch*.9;
      tail2.rotation.z=-.42;
      for(let i=0;i<2;i++){
        const s=i ? 1 : -1;
        const ahead=s===forward;
        const L=legs[i];
        const z=ahead ? .086 + stretch+ (overshoot ? fall*.48 : 0) : -.075 - stretch*.56 - (overshoot ? fall*.63 : 0);
        const footY=moving ? (ahead ? Math.sin(p*Math.PI)*.28 : Math.sin(p*Math.PI)*.107) : charge*(ahead?.13:.04);
        L.hip.set(s*.103,hipY-.016,0);
        L.ankle.set(s*(.112+fall*.08),.072 + footY + fall*.051,z);
        L.knee.copy(L.hip).lerp(L.ankle,.53);
        L.knee.z+=.054 + (ahead ? .072 : .019)*Math.sin(p*Math.PI) + .05*charge;
        bone(L.upper,L.hip,L.knee,.082);
        bone(L.shin,L.knee,L.ankle,.061);
        L.foot.position.copy(L.ankle);
        L.foot.position.z+=.052;
        L.foot.rotation.x=(ahead ? -.28 : .29)*Math.sin(p*Math.PI) + fall*(ahead ? -.29 : .43);
        L.cuff.position.copy(L.knee);

        const A=arms[i];
        const swing=(ahead ? -1 : 1)*stretch;
        A.shoulder.set(s*.213,hipY+.218,0);
        A.elbow.set(s*(.255+fall*.19),hipY+.005+fall*.07,swing*.56+charge*.12);
        A.wrist.set(s*(.247+fall*.34),hipY-.138+fall*.28,swing*.88+.066+charge*.16);
        bone(A.upper,A.shoulder,A.elbow,.094);
        bone(A.lower,A.elbow,A.wrist,.077);
        A.hand.position.copy(A.wrist);
      }
    },
  };
}
