import * as THREE from '../node_modules/three/build/three.module.min.js';

const tau=Math.PI*2;
function luminous(color,opacity=.6) {
  return new THREE.MeshBasicMaterial({color,opacity,transparent:true,toneMapped:false,depthWrite:false,
    side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
}
// No textures, dynamic point buffers or per-frame allocations. Positions store a seeded orbit.
function motes(count,radius,color,kind) {
  const geometry=new THREE.BufferGeometry();
  const seeds=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    seeds[i*3]=i*2.399963;
    seeds[i*3+1]=Math.sqrt((i+.5)/count);
    seeds[i*3+2]=i*.618034%1;
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(seeds,3));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending,
    uniforms:{age:{value:0},fade:{value:1},area:{value:radius},tint:{value:new THREE.Color(color)},mist:{value:kind==='mist'?1:0}},
    vertexShader:`
      uniform float age, area, fade, mist;
      varying float heat;
      void main(){
        float seed=position.z;
        float rising=fract(seed+age*mix(.66,.31,mist));
        float theta=position.x+age*.23+rising*.65;
        float distance=area*position.y*(.86+.12*sin(seed*13.0+age*2.6));
        vec3 p=vec3(cos(theta)*distance+rising*.28*mist, .07+rising*mix(1.76,.48,mist),sin(theta)*distance);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(mix(55.,150.,mist)*(.52+.48*seed)*(1.-rising*.27)/max(1.,-mv.z),2.,mix(16.,32.,mist));
        heat=sin(rising*3.14159)*fade*mix(.94,.45,mist);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float mist;
      varying float heat;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float glow=1.-smoothstep(.05,1.,dot(p,p));
        float core=1.-smoothstep(.16,.75,abs(p.x)+abs(p.y));
        vec3 hue=mix(tint,vec3(1.,.84,.58),core*.54*(1.-mist));
        gl_FragColor=vec4(hue,mix(core,glow,mix(.26,1.,mist))*heat);
      }`,
  });
  const points=new THREE.Points(geometry,material);
  points.frustumCulled=false;
  return {points,material};
}

export function createEmberPatch(parent,point,radius) {
  const root=new THREE.Group();
  root.position.set(point.x,.026,point.z);
  const skin=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, blending:THREE.AdditiveBlending,
    uniforms:{age:{value:0},fade:{value:1}},
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform float age,fade;
      varying vec2 coord;
      void main(){
        float r=length(coord),a=atan(coord.y,coord.x);
        float hot=sin(a*10.+r*19.-age*4.)*.5+.5;
        float wave=sin(a*5.-r*26.+age*3.1)*.5+.5;
        float licks=pow(hot,3.)*.63+wave*.37;
        float edge=.92+.035*sin(a*9.+age*2.7);
        float rim=1.-smoothstep(.01,.075,abs(r-edge));
        float band=1.-smoothstep(.014,.034,abs(r-(.69+licks*.075)));
        float fill=(1.-smoothstep(.65,.99,r))*(.15+.24*licks);
        float fadeIn=clamp(age*13.,.16,1.);
        vec3 tint=mix(vec3(1.,.21,.025),vec3(1.,.68,.16),max(rim*.83,licks*.57));
        gl_FragColor=vec4(tint, fade*fadeIn*(fill+rim*(.49+licks*.30)+band*.20));
      }`,
  });
  const field=new THREE.Mesh(new THREE.PlaneGeometry(radius*2.05,radius*2.05),skin);
  field.rotation.x=-Math.PI/2;
  root.add(field);
  const embers=motes(28,radius,0xff6e20,'fire');
  root.add(embers.points);
  const flames=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1), new THREE.ShaderMaterial({
    side:THREE.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending,
    uniforms:{clock:{value:0},fade:{value:1}},
    vertexShader:`
      varying vec2 v; varying float seed;
      void main(){v=uv;seed=instanceMatrix[3].x*5.8+instanceMatrix[3].z*2.1;
       gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform float clock,fade;
      varying vec2 v; varying float seed;
      void main(){
        float t=clock*9.+seed, height=.69+.19*sin(t)+.08*sin(t*2.3);
        float x=abs(v.x-.5+sin(v.y*8.-t)*.11*v.y);
        float side=1.-smoothstep(.05,.46*(1.-v.y*.87),x);
        float root=smoothstep(.00,.12,v.y), tip=1.-smoothstep(height-.20,height,v.y);
        vec3 col=mix(vec3(1.,.77,.30),vec3(1.,.19,.035),smoothstep(.10,.71,v.y));
        gl_FragColor=vec4(col,side*root*tip*fade*(.58+.20*sin(t*1.4)));
      }`,
  }),40);
  const blade=new THREE.Object3D();
  for(let i=0;i<20;i++){
    const pointRadius=radius*Math.sqrt((i+.5)/20)*.92, a=i*2.399963;
    const h=.75+.41*(1-i/20)+.39*(i*.618%1);
    blade.position.set(Math.cos(a)*pointRadius,h*.48,Math.sin(a)*pointRadius);
    blade.scale.set(radius*(.18+.10*(i%3)),h,1);
    for(let axis=0;axis<2;axis++){
      blade.rotation.y=a+axis*Math.PI/2;blade.updateMatrix();flames.setMatrixAt(i*2+axis,blade.matrix);
    }
  }
  flames.frustumCulled=false;root.add(flames);
  parent.add(root);
  return {
    update(age,left){
      const fade=Math.min(1,Math.max(0,left/.45));
      flames.material.uniforms.clock.value=age;flames.material.uniforms.fade.value=fade;
      skin.uniforms.age.value=age;
      skin.uniforms.fade.value=fade;
      embers.material.uniforms.age.value=age;
      embers.material.uniforms.fade.value=fade;
    },
    dispose(){
      parent.remove(root);
      field.geometry.dispose();skin.dispose();flames.geometry.dispose();flames.material.dispose();
      embers.points.geometry.dispose();embers.material.dispose();
    },
  };
}

export function createFrostMist(parent,position) {
  const fog=motes(26,3.28,0x71daef,'mist');
  fog.points.position.copy(position);
  fog.points.scale.z=.9;
  parent.add(fog.points);
  return {
    update(t){fog.material.uniforms.age.value=t;},
    dispose(){parent.remove(fog.points);fog.points.geometry.dispose();fog.material.dispose();},
  };
}

export function createIceShell(root) {
  const group=new THREE.Group();group.visible=false;root.add(group);
  const geo=new THREE.OctahedronGeometry(.13,0);
  const shade=luminous(0x9cefff,.51);
  const crystals=new THREE.InstancedMesh(geo,shade,8);
  const part=new THREE.Object3D();
  for(let i=0;i<8;i++){
    const a=i*tau/8;
    part.position.set(.62*Math.cos(a),.31+.16*(i%3),.87*Math.sin(a));
    part.rotation.set(.22*Math.sin(a),a,-.37*Math.cos(a));
    part.scale.set(.95+(i%2)*.2,1.8+(i%3)*.73,.9);
    part.updateMatrix();crystals.setMatrixAt(i,part.matrix);
  }
  crystals.frustumCulled=false;group.add(crystals);
  const crust=new THREE.Mesh(new THREE.RingGeometry(.73,.91,10),luminous(0x85dfff,.37));
  crust.position.y=.034;crust.rotation.x=-Math.PI/2;
  crust.scale.y=1.39;group.add(crust);
  return {
    update(active,t,brittle=false){
      group.visible=active||brittle;
      if(!group.visible)return;
      const pulse=.5+.5*Math.sin(t*(active?5:9));
      crystals.scale.setScalar(active?1.19:.89+pulse*.12);
      shade.color.set(active?0xaeeaff:0x7acbff);
      shade.opacity=active?.76:.32+pulse*.25;
      crust.material.opacity=active?.67:.26+pulse*.11;
    },
  };
}

export function createAllyAura(root) {
  const group=new THREE.Group(); group.visible=false; root.add(group);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.46,.49,25),luminous(0xffc363,.33));
  const wave=new THREE.Mesh(new THREE.RingGeometry(.36,.43,23,1,0,Math.PI*1.67),luminous(0xffd17d,.5));
  for(const item of [ring,wave]){item.rotation.x=-Math.PI/2;item.position.y=.076;group.add(item);}
  return {
    update(active,t){
      group.visible=active;
      if(active){
        wave.rotation.z=t*1.75;wave.scale.setScalar(1.15+.27*Math.sin(t*3.4));
        ring.material.opacity=.24+.14*Math.sin(t*5);
        wave.material.opacity=.31+.15*Math.sin(t*3.4);
      }
    },
  };
}

export function createInstantChargeVisual(parent) {
  const root=new THREE.Group();parent.add(root);root.position.z=.84;root.visible=false;
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(.104,0),luminous(0xffeea7,.82));
  const ring=new THREE.Mesh(new THREE.RingGeometry(.225,.248,29,1,0,Math.PI*1.55),luminous(0xffc15b,.63));
  const echo=new THREE.Mesh(new THREE.RingGeometry(.13,.145,21,1,.35,Math.PI*1.4),luminous(0xffe397,.64));
  const tail=motes(11,.25,0xffc45f,'fire');
  tail.points.rotation.x=Math.PI/2;tail.points.scale.set(.75,.28,.75);
  const rays=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.1,0),luminous(0xffd579,.71),4);
  const glyph=new THREE.Object3D();
  for(let i=0;i<4;i++){
    const a=i*tau/4;glyph.position.set(.31*Math.cos(a),.31*Math.sin(a),0);
    glyph.rotation.z=a-Math.PI/2;glyph.scale.set(.45,1.55,.36);
    glyph.updateMatrix();rays.setMatrixAt(i,glyph.matrix);
  }
  root.add(core,ring,echo,tail.points,rays);
  return {
    update(active,t){
      root.visible=active;
      if(!active) return;
      const pulse=.5+.5*Math.sin(t*5.2);
      rays.rotation.z=-t*1.22;rays.scale.setScalar(1.19+pulse*.16);
      core.scale.setScalar(1.16+pulse*.53);core.rotation.z=t*1.6;
      ring.rotation.set(.31,-.22,t*1.6);
      echo.rotation.set(-.25,.34,-t*1.5);
      ring.scale.setScalar(.9+pulse*.46);
      ring.material.opacity=.5+pulse*.24;
      tail.material.uniforms.age.value=t;
    },
  };
}

const signatures={
  tar:[0xff6b25,0xffdfa0,16,.54,1.25,1],
  blast:[0xff592c,0xffe3ae,22,.51,.64,1],
  pierce:[0xf8ae4f,0xffedba,18,.46,.76,1],
  freeze:[0x4ed5ff,0xd8f8ff,17,.62,.61,0],
  brittle:[0x64d9ff,0xe8f7ff,10,.32,.55,0],
  armor:[0xe29052,0xfaf0cb,16,.55,.55,1],
  echo:[0xf97728,0xffe47b,14,.43,.75,1],
  chain:[0xea5923,0xffd078,18,.69,.62,1],
  icefire:[0x6de5ff,0xffa14c,19,.57,.68,1],
  assist:[0xa561ff,0xece7ff,13,.43,.58,0],
  resonance:[0x835eff,0xc4e8ff,9,.45,.55,0],
  wealth:[0xb972ff,0xffcf62,8,.41,.52,1],
};

// Distinct silhouettes: radial waves for force, jagged plates for ice/armor,
// inset chevrons for formations. All debris in one instanced draw per event.
export function createEvolutionImpact(parent,point,kind,radius,stage=0,heading=0) {
  const [color,edge,count0,duration,jump,taper]=signatures[kind];
  const count=count0+(kind==='pierce'?stage*6:0);
  const root=new THREE.Group(), ground=new THREE.Group();
  root.position.copy(point);root.rotation.y=heading;parent.add(root);
  ground.position.y=.059-point.y;root.add(ground);
  const facets=kind==='freeze'||kind==='brittle'?7:kind==='armor'?5:kind==='resonance'?6:kind==='wealth'||kind==='assist'?4:48;
  const rim=new THREE.Mesh(new THREE.RingGeometry(.83,1,facets),luminous(color,.75));
  const rim2=new THREE.Mesh(new THREE.RingGeometry(.83,.92,facets,1,.19,tau*(kind==='echo'?.66:1)),luminous(edge,.52));
  for(const ring of [rim,rim2]){ring.rotation.x=-Math.PI/2; ground.add(ring);}
  rim2.position.y=.045;
  const debris=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),luminous(0xffffff,.92),count);
  const node=new THREE.Object3D();
  const hue=new THREE.Color();debris.frustumCulled=false;
  for(let i=0;i<count;i++) debris.setColorAt(i,hue.set(i%3===0?edge:color));
  root.add(debris);
  let age=0,disposed=false;
  function dispose() {
    if(disposed)return;
    disposed=true;parent.remove(root);
    for(const mesh of [rim,rim2,debris]){mesh.geometry.dispose();mesh.material.dispose();}
  }
  function tick() {
    const p=Math.min(1,age/duration),travel=1-(1-p)**2.3;
    const fade=(1-p)**1.25;
    rim.scale.setScalar(radius*(.14+.90*travel));
    rim2.scale.setScalar(radius*(.11+.77*travel));
    rim.material.opacity=.66*fade;
    rim2.material.opacity=.73*fade;
    debris.material.opacity=fade;
    for(let i=0;i<count;i++){
      const a=i*2.399963, seed=(i*.618034+.29)%1;
      let spread=(.16+.74*travel)*radius*(.46+seed*.46);
      let x=Math.cos(a)*spread,z=Math.sin(a)*spread;
      if(kind==='echo'){x=Math.cos(a)*spread*.62;z=-spread*(.53+seed);}
      if(kind==='pierce'){x*=.67;z-=travel*.45;}
      if(kind==='assist'){x=Math.sign(x||1)*Math.abs(x)*(1.25-travel);z*=.64;}
      const y=.09+Math.sin(Math.PI*p)*jump*(.33+seed*.84)+p*.29;
      const size=(.052+seed*.085)*(1+stage*.23)*(1-p*.68);
      node.position.set(x,y,z);
      node.scale.set(size,size*(kind==='armor'?1.9:taper?2.4:3.35),size*.71);
      node.rotation.set(seed*tau+p*3.3,a,p*4+seed);
      node.updateMatrix();debris.setMatrixAt(i,node.matrix);
    }
    debris.instanceMatrix.needsUpdate=true;
  }
  tick();
  return {update(dt){age+=dt;if(age>=duration){dispose();return false;}tick();return true;},dispose};
}
