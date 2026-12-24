// Predict the upcoming flight time, not the wolf's old position. No correction after launch.
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export const POUNCE_HIT_Z=4.2;
export const pounceRate=progress=>progress<.28?.92:1.48;
// The wolf keeps running through the first stretch, gathers for a tenth of a second and springs.
// Returns null while it should still run. From .52 on the pose matches the flight one to one.
export const pouncePose=progress=>progress<.26?null:progress<.38?(progress-.26)/.12*.3:progress<.52?.3+(progress-.38)/.14*.22:progress;
// Leg cadence follows ground speed, so a slowed wolf also steps slower.
export const gaitSpeed=speed=>4+speed*1.15;
export const isFastWolf=wolf=>wolf.type==='strafe'||(wolf.type==='straight'&&wolf.speed>=8.3);

export function wolfLaneX(w,z,at,bypassing=false){
  if(bypassing) return w.baseX<0?-2.8:2.8;
  if(!w.strafeAmp) return w.baseX;
  const taper=clamp((-z-2)/26,.35,1);
  const raw=w.baseX+Math.sin(at*2.5+w.strafePhase)*w.strafeAmp*taper;
  // 外侧快狼（|baseX| >= 2.8）保持在拒马（±1.95）外侧绕行，绝不贴边蹭或撞进拒马
  if (w.baseX <= -2.8) return clamp(raw, -3.7, -2.35);
  if (w.baseX >= 2.8) return clamp(raw, 2.35, 3.7);
  return clamp(raw, -3.7, 3.7);
}

function future(w,duration,at,iceSlow,insideIce){
  let x=w.x,z=w.z,y=0, state=w.state, progress=w.pounceProgress||0;
  let pounceX=w.pounceStartX??x,pounceTo=w.pounceTargetX||0;
  let frozen=w.frozen||0, block=w.blockTimer||0, slow=w.slowTimer||0, bypass=w.bypass||0;
  let cross=w.crossProgress||0,t=0, steps=Math.max(1,Math.ceil(duration*40)), dt=duration/steps;
  for(let k=0;k<steps;k++){
    t+=dt;
    if(frozen>0){frozen-=dt;continue;}
    const speedMul=insideIce(x,z)?iceSlow:slow>0?.48:1;
    slow-=dt;bypass-=dt;
    if(state==='blocked'){
      block-=dt;
      if(block<=0 && w.type!=='breaker') state='run';
      continue;
    }
    if(state==='exposed'){
      cross=clamp(cross+dt*speedMul/w.crossDuration,0,1);
      x=w.crossStartX+(w.crossTargetX-w.crossStartX)*cross;
      z+=dt*w.speed*.24*speedMul;
      if(cross>=1) state='run';
      continue;
    }
    if(state==='run'){
      z+=dt*w.speed*speedMul;
      x+=(wolfLaneX(w,z,at+t,bypass>0)-x)*Math.min(1,dt*4.2);
      if(w.speed>0 && z>=w.pounceZ){state='pounce';progress=0;pounceX=x;pounceTo=0;}
      continue;
    }
    if(state==='pounce'){
      progress=clamp(progress+dt*pounceRate(progress)*speedMul,0,1);
      x=pounceX+(pounceTo-pounceX)*progress;
      z=w.pounceZ+(POUNCE_HIT_Z-w.pounceZ)*progress;
      const lift=clamp((progress-.52)/.48,0,1);
      y=lift*lift*(3-2*lift)*1.4;
      continue;
    }
    if(state==='recover'){
      const back=clamp((3-w.actionTime+t)/1.15,0,1);
      z=POUNCE_HIT_Z+(w.pounceZ-POUNCE_HIT_Z)*back;
      y=Math.sin(back*Math.PI)*.6;
    }
  }
  return {x,y,z};
}

export function interceptAllyShot(w,origin,clock,speed,iceSlow,insideIce,lob=false){
  const min=lob?.29:.22,max=lob?1.14:1.03;
  let duration=clamp(Math.hypot(w.x-origin.x,w.z-origin.z)/speed,min,max);
  // Solve both axes against the same lateral turn and recent slow state used in combat.
  for(let i=0;i<4;i++){
    const p=future(w,duration,clock,iceSlow,insideIce);
    const time=clamp(Math.hypot(p.x-origin.x,p.z-origin.z)/speed,min,max);
    duration+=(time-duration)*.64;
  }
  const p=future(w,duration,clock,iceSlow,insideIce);
  return {duration,x:p.x,y:p.y+(lob?.37:.95),z:p.z};
}
