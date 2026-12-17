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
      '#include <begin_vertex>', '#include <begin_vertex>\nland = (modelMatrix * vec4(position,1.)).xz;');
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
      // Both routes use the same dark, approaching, spreading and cleared states.
      vec3 frontierCell(vec2 delta,float band,float spread,float next) {
        float dist=cell(delta);
        float light=1.-smoothstep(.81,1.18,dist);
        if(band<0.) return vec3(light,0.,0.);
        if(band==0.){
          float reach=spread*1.54;
          return vec3(light*smoothstep(dist,dist+.28,reach),1.-smoothstep(.44,1.06,dist),
            light*(1.-smoothstep(.0,.17,abs(dist-reach+.1))));
        }
        if(band==1.) return vec3(0.,next*(1.-smoothstep(.44,1.06,dist)),0.);
        return vec3(0.);
      }
      vec3 illuminate(vec3 day) {
        float bend = ridge(land.x*.19 + land.y*.08) - .5;
        float ripple = ridge(land.x*.43 - land.y*.34) - .5;
        vec2 point = land + vec2(.78*ridge(land.y*.27)-.39, .86*bend+.36*ripple);
        int nearest = int(clamp(floor(-point.y / ${Math.abs(positions[1].z)} + .5),0.,${last}.));
        vec3 main=vec3(0.), side=vec3(0.);
        for (int offset=-1;offset<=1;offset++) {
          int i=clamp(nearest+offset,0,${last});
          main=max(main,frontierCell(point-route[i],float(i)-progress.x,progress.y,progress.z));
        }
        for(int j=0;j<3;j++){
          // The branch is narrower than the highway, but not a separate fog surface.
          vec2 delta=(point-trail[j])*vec2(1.55,1.0);
          side=max(side,frontierCell(delta,float(j)-branchProgress.x,branchProgress.y,branchProgress.z));
        }
        vec3 dark=vec3(.02,.036,.071)+vec3(.014,.023,.035)*(.65+bend+.32*ripple);
        vec3 moon=day*vec3(.37,.48,.66)+vec3(.018,.033,.062);
        vec3 color=mix(mix(dark,moon,max(main.y,side.y)),day,max(main.x,side.x));
        return color+vec3(.62,.32,.08)*main.z+vec3(.25,.28,.54)*side.z;

      }
    `+shader.fragmentShader.replace('#include <fog_fragment>',
      '#include <fog_fragment>\ngl_FragColor.rgb = illuminate(gl_FragColor.rgb);');
  };
  const set=(cleared,spread=1,next=1)=>progress.set(cleared-1,spread,next);
  set.setChallenge=(cleared,spread,next,open)=>branchProgress.set(open?cleared-1:-2,spread,next);
  set.setChallenge(0,0,0,false);
  return set;
}
