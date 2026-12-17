import * as T from 'three';
import { CLOUD_GATE, GUIDE_STEPS, clamp, ease, mix } from './course.js';
import { makeClimber } from './climber.js';
import { makeScenery, stairMeshes } from './scenery.js';

function ring(radius, width, color, opacity) {
  const obj=new T.Mesh(new T.RingGeometry(radius-width,radius,48),
    new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,side:T.DoubleSide}));
  obj.rotation.x=-Math.PI/2;
  return obj;
}
function disc(radius, opacity) {
  const obj=new T.Mesh(new T.CircleGeometry(radius,32),
    new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{ opacity:{value:opacity} },
      vertexShader:'varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:'varying vec2 p; uniform float opacity; void main(){float d=length(p-.5)*2.0;gl_FragColor=vec4(.10,.15,.13,(1.0-smoothstep(.15,1.0,d))*opacity);}',
    }));
  obj.rotation.x=-Math.PI/2;
  return obj;
}

export function createStage(mount, steps, kit) {
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(42,1,.075,330);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Anti-aliasing at a capped resolution; the cloud's finest octave can fall away first.
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.06;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  mount.append(renderer.domElement);
  const landscape=makeScenery(scene,steps,kit);
  const stairs=stairMeshes(scene,steps,kit),stones=stairs.marks;
  const climber=makeClimber(scene,kit);
  climber.root.rotation.y=Math.PI;
  climber.root.traverse((o)=>{if(o.isMesh)o.castShadow=true;});
  const shadow=disc(.41,.43);
  scene.add(shadow);
  const aim=ring(.17,.026,0xffedb4,.81);
  const aimBorder=ring(.198,.033,0x30534a,.81);
  aimBorder.rotation.set(0,0,0);
  aimBorder.position.z=.002;
  aim.add(aimBorder);
  const aimDot=new T.Mesh(new T.CircleGeometry(.033,12),new T.MeshBasicMaterial({color:0xfff7dd,transparent:true,opacity:.98,depthWrite:false,side:T.DoubleSide}));
  aimDot.position.z=.004;aim.add(aimDot);scene.add(aim);
  const focus=ring(.37,.028,0xf5c07d,.72);scene.add(focus);
  const ripple=ring(.54,.07,0xffcc7d,1);scene.add(ripple);
  const ripple2=ring(.37,.018,0xfff2c9,1);scene.add(ripple2);
  const dustGeo=new T.BufferGeometry();
  const dustP=new Float32Array(32*3);
  const dustV=new Float32Array(32*3);
  const dustA=new T.Float32BufferAttribute(dustP,3);
  dustGeo.setAttribute('position',dustA);
  const dust=new T.Points(dustGeo,new T.PointsMaterial({color:0xffcd83,size:.079,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
  dust.frustumCulled=false;scene.add(dust);
  const desired=new T.Vector3(),viewpoint=new T.Vector3(),nextView=new T.Vector3();
  let low=false,poor=0,w=0,h=0,camS=0,camY=0;
  const veil=document.getElementById('veil');
  let lastLand=null,lastMark=-1,startCam=true,pausedGPU=false,lastShadow=-10;
  const ratio=()=>low?Math.min(.93,(window.devicePixelRatio||1)*.76):Math.min(window.devicePixelRatio||1,1.32);
  const resize=()=>{
    w=mount.clientWidth; h=mount.clientHeight;
    renderer.setPixelRatio(ratio());
    renderer.shadowMap.needsUpdate=true;
    renderer.setSize(w,h,false);
    camera.aspect=w/Math.max(1,h);
    camera.fov=camera.aspect<.8?54:42;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize',resize,{passive:true});
  renderer.domElement.addEventListener('webglcontextlost',(event)=>{
    event.preventDefault();
    pausedGPU=true;
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    pausedGPU=false;
    startCam=true;
  });
  resize();
  const api={
    reset() { camS=0;camY=0;lastLand=null;startCam=true; },
    land(now, step, x, s, perfect) {
      lastLand={now, s, x, step, perfect};
      for(let i=0;i<dustP.length;i+=3){
        const n=i/3,theta=n*2.39996;
        const strength=.52+((n*23)%13)*.078;
        dustV[i]=Math.cos(theta)*strength;
        dustV[i+1]=.23+((n*7)%11)*.088;
        dustV[i+2]=Math.sin(theta)*strength;
      }
    },
    draw({time, dt, point, tile, next, probable, charge, launchCharge, moving, phase, forward, tumble, miss, intro, end}) {
      if(pausedGPU)return;
      const cameraDamp=1-Math.exp(-dt*(startCam?10000:6));
      const verticalDamp=1-Math.exp(-dt*(startCam?10000:4.8));
      camS=mix(camS,point.s,cameraDamp);
      camY=mix(camY,Math.max(point.y,tile.y-(reduced?0:.8)),verticalDamp);

      climber.root.position.set(point.x,point.y,-point.s);
      const heading=next ? (next.x-point.x)/Math.max(1.4,next.s-point.s) : 0;
      climber.root.rotation.y=Math.PI-clamp(heading,-.55,.55)*.56;
      climber.root.rotation.z=tumble*(miss==='long' ? -1.17 : .25);
      climber.root.rotation.x=tumble*(miss==='long' ? -.45 : 1.03);
      climber.pose({time,charge,launchCharge,phase,moving,forward,tumble,overshoot:miss==='long',idle:!moving&&charge<.01});

      const on = next && Math.abs(point.s-next.s)<next.depth*.5 ? next : tile;
      shadow.position.set(point.x,on.y+.008,-point.s);
      shadow.visible=Math.abs(on.s-point.s)<on.depth*.48 && point.y>=on.y-.022 && !tumble;
      shadow.scale.setScalar(1-clamp((point.y-on.y)*.45,0,.42));
      const showGuide = !!probable && !intro && !end && tile.i < GUIDE_STEPS;
      aim.visible = showGuide;
      if(showGuide){
        const guideFade = tile.i === GUIDE_STEPS - 1 ? 0.55 : 1;
        aim.position.set(probable.x, probable.y + .022, -probable.s);
        aim.scale.setScalar(.77 + charge*.4);
        const onStone=probable.kind==='land'||probable.kind==='perfect'||probable.kind==='stay';
        aim.material.opacity=(onStone?.95:.58)*guideFade;
        aimBorder.material.opacity=(onStone?.85:.44)*guideFade;
      }
      focus.visible=!!next&&!intro&&!end&&!tumble;
      if(next){
        if(lastMark!==next.i){
          if(lastMark>=0)stones[lastMark].material.color.set(steps[lastMark].gate?0xc28245:0x889b88);
          stones[next.i].material.color.set(0xddac66);
          lastMark=next.i;
        }
        focus.position.set(next.x,next.y+.009,-next.s);
        focus.material.opacity=.66 + .12*Math.sin(time*3.7);
        focus.scale.setScalar(.94 + .06*Math.sin(time*3.7));
      }

      const since=lastLand ? time-lastLand.now : 4;
      const burst=!!lastLand && since<.72;
      ripple.visible=burst;
      ripple2.visible=burst&&lastLand.perfect;
      dust.visible=burst&&lastLand.perfect;
      if(burst){
        const { step, x, s, perfect }=lastLand;
        ripple.position.set(x,step.y+.012,-s);
        ripple.scale.setScalar(.25+since*(perfect?1.84:1.05));
        ripple.material.opacity=(1-since/.72)*(perfect?.94:.41);
        ripple2.position.copy(ripple.position).y+=.003;
        ripple2.scale.setScalar(.4+since*1.12);
        ripple2.material.opacity=ripple.material.opacity*.75;
        if(perfect){
          for(let a=0;a<dustP.length;a+=3){
            dustP[a]=x+dustV[a]*since;
            dustP[a+1]=step.y+.06+dustV[a+1]*since-since*since*.43;
            dustP[a+2]=-s+dustV[a+2]*since;
          }
          dustA.needsUpdate=true;
          dust.material.opacity=(1-since/.72)*.91;
        }
      }
      const drop = reduced ? 0 : tumble;
      const portrait=camera.aspect<.85;
      const onEarth=tile.i<CLOUD_GATE;
      const side=intro ? 2.02 : onEarth ? 1.57 : 1.85;
      const dolly=intro ? 6.43 : onEarth ? 6.01 : 6.25;
      desired.set(point.x*.58+side+(portrait?.05:.38),camY+(intro?2.86:onEarth?3.11:3.21)-drop*.52,-camS+dolly+drop*.34);
      nextView.set(point.x*.66-.32,camY+(intro?1.83:onEarth?1.73:1.58)-drop*.91,-camS-(intro?5.5:3.46));
      if(startCam){camera.position.copy(desired);viewpoint.copy(nextView);startCam=false;}
      else{camera.position.lerp(desired,cameraDamp);viewpoint.lerp(nextView,cameraDamp);}
      camera.lookAt(viewpoint);
      stairs.update(point.s,low);
      const fogVeil=landscape.update(time,camera,low,point);
      if(veil)veil.style.opacity=fogVeil.toFixed(3);
      if(!low&&time-lastShadow>(moving?.105:.36)){
        renderer.shadowMap.needsUpdate=true;
        lastShadow=time;
      }
      renderer.render(scene,camera);
      if(!low&&time>2&&dt>.037&&dt<.17)poor+=Math.min(.1,dt);else poor=Math.max(0,poor-dt*.5);
      if(!low&&poor>1.05){low=true;renderer.shadowMap.enabled=false;scene.environment=null;resize();}
    },
    captureScenic() {
      if (pausedGPU) return '';
      const prevAim = aim.visible;
      const prevFocus = focus.visible;
      const prevPos = camera.position.clone();
      const prevFov = camera.fov;
      try {
        aim.visible = false;
        focus.visible = false;
        camera.fov = Math.min(62, prevFov + 8);
        camera.position.y -= 0.35;
        camera.position.z += 0.9;
        camera.lookAt(viewpoint.x, viewpoint.y + 0.65, viewpoint.z - 2.2);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/jpeg', 0.86);
      } catch {
        return '';
      } finally {
        aim.visible = prevAim;
        focus.visible = prevFocus;
        camera.position.copy(prevPos);
        camera.fov = prevFov;
        camera.updateProjectionMatrix();
        camera.lookAt(viewpoint);
      }
    },
  };
  return api;
}
