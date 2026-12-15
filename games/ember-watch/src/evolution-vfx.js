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
  parent.add(root);
  return {
    update(age,left){
      const fade=Math.min(1,Math.max(0,left/.45));
      skin.uniforms.age.value=age;
      skin.uniforms.fade.value=fade;
      embers.material.uniforms.age.value=age;
      embers.material.uniforms.fade.value=fade;
    },
    dispose(){
      parent.remove(root);
      field.geometry.dispose();skin.dispose();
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
    update(active,t){
      group.visible=active;
      if(active){shade.opacity=.43+.18*Math.sin(t*6);crust.material.opacity=.35+.11*Math.sin(t*5);}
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
  root.add(core,ring,echo,tail.points);
  return {
    update(active,t){
      root.visible=active;
      if(!active) return;
      const pulse=.5+.5*Math.sin(t*5.2);
      core.scale.setScalar(.86+pulse*.53);core.rotation.z=t*1.6;
      ring.rotation.set(.31,-.22,t*1.6);
      echo.rotation.set(-.25,.34,-t*1.5);
      ring.scale.setScalar(.9+pulse*.46);
      ring.material.opacity=.5+pulse*.24;
      tail.material.uniforms.age.value=t;
    },
  };
}
