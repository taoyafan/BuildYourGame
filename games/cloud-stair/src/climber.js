import * as T from 'three';
import { clamp, mix } from './course.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const up=V(0,1,0), direction=V(0,0,0);
const sphere=new T.SphereGeometry(1,21,14);
const limbGeo=new T.CylinderGeometry(.83,1,1,12);
const mat=(color,roughness=.85,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const place=(g,geo,m,x,y,z,sx,sy=sx,sz=sx)=>{
  const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);g.add(o);return o;
};
function poseBone(o,a,b,w,d=w){
  direction.subVectors(a,b);
  o.position.copy(a).add(b).multiplyScalar(.5);
  o.scale.set(w,Math.max(.002,direction.length()),d);
  o.quaternion.setFromUnitVectors(up,direction.normalize());
}
function ovalLoft(profile,phase,steps=28){
  const p=[],uv=[],ix=[];
  for(let j=0;j<profile.length;j++){
    const [y,w,d,folds,sh=0]=profile[j];
    for(let i=0;i<=steps;i++){
      const u=i/steps,rad=u*2*Math.PI;
      const crease=1+folds*(Math.sin(rad*5+j*.48+phase)*.52+Math.sin(rad*11+j*.79)*.35+Math.sin(rad*3-j*.83)*.13);
      p.push(Math.sin(rad)*w*crease,y,Math.cos(rad)*d*crease+sh);
      uv.push(u,j/(profile.length-1));
      if(j&&i){const a=j*(steps+1)+i;ix.push(a,a-1,a-steps-2,a,a-steps-2,a-steps-1);}
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(ix);geo.computeVertexNormals();
  return geo;
}
function weave(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const x=c.getContext('2d'),data=x.createImageData(96,96);
  for(let j=0;j<96;j++)for(let i=0;i<96;i++){
    const k=(j*96+i)*4;
    const twill=Math.sin(i*Math.PI*.5+j*.35)*2.3+Math.sin(j*Math.PI*.5-i*.31)*2.9;
    const fiber=Math.sin(i*19.661+j*15.55)*1.4;
    const grain=Math.sin(i*.41+j*.39)*2.2+Math.sin(j*.2-i*.29)*1.78;
    data.data[k]=data.data[k+1]=data.data[k+2]=Math.round(247+twill+fiber+grain);
    data.data[k+3]=255;
  }
  x.putImageData(data,0,0);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(3.9,4.8);
  return tex;
}
function clothPanel(parent,color,width,length,z,twist){
  const slices=11;
  const positions=new Float32Array((slices+1)*3*3),uv=[],idx=[];
  for(let row=0;row<=slices;row++)for(let i=0;i<3;i++){
    const k=row*3+i;
    uv.push(i/2,row/slices);
    if(row&&i)idx.push(k,k-1,k-4,k,k-4,k-3);
  }
  const g=new T.BufferGeometry(), attr=new T.BufferAttribute(positions,3);
  g.setAttribute('position',attr);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const mesh=place(parent,g,color,0,0,0,1);
  mesh.frustumCulled=false;mesh.castShadow=false;
  return (time,lift,baseX,baseY,phase)=>{
    for(let r=0;r<=slices;r++){
      const t=r/slices;
      const wave=Math.sin(time*3.9+t*5.3+phase)*t*t*.061;
      const wind=t*t*(lift*.26-.035)+wave;
      for(let j=0;j<3;j++){
        const u=j/2*2-1;
        attr.setXYZ(r*3+j,baseX+t*t*twist+u*width*(1-.27*t),
          baseY-length*t+u*.016*t+.035*Math.sin(t*4.2)*lift,z-wind-.015*u*u-.025*t);
      }
    }
    attr.needsUpdate=true;g.computeVertexNormals();
  };
}
const rivet=new T.SphereGeometry(1,10,8);
function cord(g,m,points,r=.011){
  const curve=new T.CatmullRomCurve3(points.map((p)=>V(...p)));
  return place(g,new T.TubeGeometry(curve,12,r,6,false),m,0,0,0,1);
}
export function makeClimber(scene){
  const root=new T.Group(), torso=new T.Group(), head=new T.Group();scene.add(root);root.add(torso);torso.add(head);
  const cloth=mat(0xc1c7ac,.82), darkCloth=mat(0x525c57,.91), lining=mat(0x525a49,.84);
  cloth.map=weave();
  darkCloth.map=cloth.map;
  const skin=mat(0xd5aa84,.70), hair=mat(0x242628,.54);
  const edge=mat(0x998161,.71), sash=mat(0x752c24,.79), ribbon=mat(0xa74432,.61);
  const shoe=mat(0x242c30,.74), sole=mat(0x3d3830,.68), metal=mat(0x9b7850,.39,.38);
  const silkTrim=mat(0x969870,.9);
  ribbon.side=T.DoubleSide;lining.side=T.DoubleSide;sash.side=T.DoubleSide;
  const tunic=ovalLoft([
    [-.14,.168,.130,.19,-.006],[-.115,.162,.129,.18,0],[-.058,.145,.115,.14,0],
    [.017,.135,.112,.14,0],[.087,.151,.123,.13,0],[.16,.171,.127,.13,-.003],
    [.22,.194,.131,.10,-.011],[.27,.198,.126,.12,-.010],[.303,.164,.118,.084,-.006],
    [.339,.096,.084,.083,.010],[.38,.081,.071,.065,.018],
  ],.3);
  place(torso,tunic,cloth,0,0,0,1);
  place(torso,ovalLoft([[.006,.141,.116,.07],[.022,.142,.117,.08],[.052,.139,.115,.067]],2.2),lining,0,0,0,1);
  place(torso,ovalLoft([[.022,.143,.117,.07],[.030,.146,.118,.09],[.039,.144,.119,.07]],-1.4),sash,0,0,0,1);
  place(torso,ovalLoft([[.340,.096,.085,.13,.018],[.362,.098,.088,.12,.016],[.39,.084,.076,.10,.018]],-1),ribbon,0,0,0,1);
  cord(torso,silkTrim,[[-.142,-.12,-.065],[-.158,-.096,-.095],[-.117,-.078,-.107],[-.022,-.069,-.12],[.11,-.105,-.101],[.142,-.127,-.078]],.008);
  cord(torso,lining,[[-.10,.31,.122],[-.056,.25,.142],[.020,.175,.13],[.082,.105,.126],[.124,.046,.119]],.008);
  cord(torso,edge,[[-.18,.253,-.059],[-.125,.222,-.117],[-.037,.195,-.134],[.062,.221,-.127],[.142,.255,-.083]],.009);
  place(torso,rivet,metal,-.014,.031,-.126,.046,.029,.015);
  place(torso,rivet,skin,0,.392,.018,.071,.078,.067);
  head.position.set(0,.470,.035);
  place(head,sphere,skin,0,.054,0,.132,.163,.129);
  place(head,sphere,skin,0,.044,.115,.026,.040,.028);
  place(head,sphere,skin,0,-.013,.052,.093,.074,.083);
  const cap=new T.SphereGeometry(1,26,17,0,2*Math.PI,0,Math.PI*.64);
  place(head,cap,hair,0,.087,-.019,.138,.146,.133);
  place(head,sphere,hair,0,.212,-.066,.070,.078,.069);
  place(head,sphere,sash,0,.180,-.075,.072,.019,.065);
  for(const s of [-1,1]){
    place(head,sphere,skin,s*.126,.035,-.006,.026,.040,.031);
    place(head,sphere,hair,s*.108,.063,-.037,.032,.097,.061);
    place(head,rivet,shoe,s*.049,.069,.115,.017,.012,.008);
    cord(head,hair,[[s*.108,.146,-.04],[s*.129,.078,-.071],[s*.089,.030,-.101]],.019);
  }
  const tails=[
    clothPanel(torso,ribbon,.046,.359,-.109,-.042),
    clothPanel(torso,sash,.038,.267,-.123,.063),
  ];
  const skirt=[
    clothPanel(torso,lining,.066,.231,.001,-.044),
    clothPanel(torso,lining,.063,.210,-.031,.037),
  ];
  function leg(){
    return {
      thigh:place(root,limbGeo,darkCloth,0,0,0,1), shin:place(root,limbGeo,lining,0,0,0,1),
      cuff:place(root,sphere,darkCloth,0,0,0,.061,.074,.067),
      foot:place(root,sphere,shoe,0,0,0,.069,.058,.137),
      sole:place(root,sphere,sole,0,0,0,.073,.027,.145),
      hip:V(0,0,0),knee:V(0,0,0),ankle:V(0,0,0),
    };
  }
  function arm(){
    return {
      upper:place(root,limbGeo,cloth,0,0,0,1),lower:place(root,limbGeo,cloth,0,0,0,1),
      cuff:place(root,sphere,lining,0,0,0,.049,.047,.049),
      hand:place(root,sphere,skin,0,0,0,.042,.065,.045),
      a:V(0,0,0),b:V(0,0,0),c:V(0,0,0),
    };
  }
  const legs=[leg(),leg()],arms=[arm(),arm()];
  return {
    root,
    pose({time,charge=0,phase=0,moving=false,forward=1,tumble=0,overshoot=false,idle=true}){
      const p=clamp(phase,0,1),fall=Math.min(1,tumble);
      const step=moving?Math.sin(Math.PI*p*.87)*.62:charge*.49;
      const hip=.711-(moving?0:charge*.095)+(idle?Math.sin(time*2.5)*.007:0)-(overshoot?fall*.17:0);
      torso.position.set(0,hip,-charge*.039);
      torso.rotation.x=moving?mix(-.13,.29,p)+fall*(overshoot?-.63:.91):charge*.18;
      torso.rotation.z=fall*(overshoot?-.89:.38)+step*.069*forward;
      head.rotation.x=.052+charge*.105-(moving?Math.sin(p*Math.PI)*.14:0);
      head.rotation.z=-torso.rotation.z*.26;
      tails[0](time,step+fall,-.067,.347,.4);
      tails[1](time,step+fall,-.034,.354,.63);
      skirt[0](time,step,-.121,-.112,.38);
      skirt[1](time,step,.123,-.111,.77);
      for(let i=0;i<2;i++){
        const side=i?1:-1,ahead=side===forward;
        const L=legs[i],A=arms[i];
        const z=ahead?.063+step+(overshoot?fall*.44:0):-.073-step*.58-(overshoot?fall*.54:0);
        const lift=moving?(ahead?Math.sin(p*Math.PI)*.255:Math.sin(p*Math.PI)*.101):charge*(ahead?.113:.03);
        L.hip.set(side*.100,hip-.036,0);
        L.ankle.set(side*(.108+fall*.069),.070+lift+fall*.041,z);
        L.knee.copy(L.hip).lerp(L.ankle,.51);
        L.knee.z+=.039+(ahead?.096:.021)*Math.sin(p*Math.PI)+charge*.038;
        poseBone(L.thigh,L.hip,L.knee,.075,.071);
        poseBone(L.shin,L.knee,L.ankle,.055,.047);
        L.cuff.position.copy(L.knee);
        L.foot.position.copy(L.ankle);L.foot.position.z+=.056;
        L.foot.rotation.x=(ahead?-.28:.23)*Math.sin(p*Math.PI)+fall*(ahead?-.28:.47);
        L.sole.position.copy(L.foot.position);L.sole.position.y-=.037;
        L.sole.rotation.copy(L.foot.rotation);
        const swing=(ahead?-1:1)*step;
        A.a.set(side*.184,hip+.243,-.003);
        A.b.set(side*(.231+fall*.17),hip+.049+fall*.058,swing*.47+charge*.083);
        A.c.set(side*(.227+fall*.33),hip-.107+fall*.25,swing*.78+.059+charge*.127);
        poseBone(A.upper,A.a,A.b,.079,.069);
        poseBone(A.lower,A.b,A.c,.060,.051);
        A.hand.position.copy(A.c);
        A.cuff.position.copy(A.c).lerp(A.b,.151);
      }
    },
  };
}
