import * as THREE from '../node_modules/three/build/three.module.min.js';

// All scenery batches use world coordinates. Shade the land itself so cliffs,
// trees and the river stay in their own region when the camera moves.
export function addTerritoryLight(material, positions, challengePositions) {
  const route=positions.map(p=>new THREE.Vector2(p.x,p.z));
  const progress=new THREE.Vector3(), branchProgress=new THREE.Vector3();
  const branch=challengePositions.map(([x,z])=>new THREE.Vector2(x,z));
  const last=route.length-1;
  material.onBeforeCompile=shader=>{
    shader.uniforms.route={value:route};
    shader.uniforms.progress={value:progress};
    shader.uniforms.trail={value:branch};shader.uniforms.branchProgress={value:branchProgress};
    shader.vertexShader='varying vec2 land;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nland = position.xz;');
    shader.fragmentShader=`
      varying vec2 land;
      uniform vec2 route[${route.length}];
      // Last cleared index, radius of the spreading light, next beacon intensity.
      uniform vec3 progress;
      uniform vec2 trail[3]; uniform vec3 branchProgress;
      float ridge(float x) {
        return abs(fract(x)*2.0-1.0);
      }
      // Overlapping, tapered cells leave a continuous trail behind the frontier.
      float cell(vec2 delta) {
        vec2 d = abs(delta) / vec2(6.2,3.82);
        return max(max(d.x,d.y),0.62*d.x+0.73*d.y);
      }
      vec3 illuminate(vec3 day) {
        float bend = ridge(land.x*.19 + land.y*.08) - .5;
        float ripple = ridge(land.x*.43 - land.y*.34) - .5;
        vec2 point = land + vec2(.78*ridge(land.y*.27)-.39, .86*bend+.36*ripple);
        int nearest = int(clamp(floor(-point.y / ${Math.abs(positions[1].z)} + .5),0.,${last}.));
        float lit = 0., dim = 0., crest = 0.;
        for (int offset=-1;offset<=1;offset++) {
          int i = clamp(nearest+offset,0,${last});
          vec2 delta = point-route[i];
          float dist = cell(delta);
          float band = float(i)-progress.x;
          float light = 1.-smoothstep(.81,1.18,dist);
          if (band < 0.) {
            lit = max(lit,light);
          } else if (band == 0.) {
            float reach = progress.y*1.54;
            lit = max(lit,light*smoothstep(dist,dist+.28,reach));
            crest = light*(1.-smoothstep(.0,.17,abs(dist-reach+.1)));
            dim = max(dim,1.-smoothstep(.44,1.06,dist));
          } else if (band == 1.) {
            dim = max(dim,progress.z*(1.-smoothstep(.44,1.06,dist)));
          }
        }
        vec3 dark = vec3(.02,.036,.071)+vec3(.014,.023,.035)*(.65+bend+.32*ripple);
        vec3 moon = day*vec3(.37,.48,.66)+vec3(.018,.033,.062);
        vec3 color = mix(mix(dark,moon,dim),day,lit);
        float nightTrail=0.;
        for(int j=0;j<3;j++){
          vec2 d=(point-trail[j])/vec2(2.9,2.96);
          float amount=float(j)<branchProgress.x ? .9 : float(j)==branchProgress.x ? .58*branchProgress.y : 0.;
          nightTrail=max(nightTrail,amount*(1.-smoothstep(.57,1.13,length(d))));
        }
        vec3 cold=day*vec3(.62,.71,.94)+vec3(.018,.024,.077);
        return mix(color,cold,nightTrail*branchProgress.z) + vec3(.62,.32,.08)*crest;

      }
    `+shader.fragmentShader.replace('#include <fog_fragment>',
      '#include <fog_fragment>\ngl_FragColor.rgb = illuminate(gl_FragColor.rgb);');
  };
  const set=(cleared,spread=1,next=1)=>progress.set(cleared-1,spread,next);
  set.setChallenge=(n,v,open)=>branchProgress.set(n,v,Number(open));
  return set;
}
