// 竖屏回放专用。指骨关节串联截面，沿各骨段构造皮肤网格，深度缓冲处理手指遮挡。
const ReplayHand = (() => {
  let pass;
  function setup() {
    const tile=document.createElement('canvas');
    tile.width=540;tile.height=960;
    const gl=tile.getContext('webgl2',{alpha:true,antialias:true});
    if(!gl) return null;
    const program=gl.createProgram();
    function shader(type,src) {
      const sh=gl.createShader(type);
      gl.shaderSource(sh,'#version 300 es\n'+src);
      gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    shader(gl.VERTEX_SHADER,[
      'layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in float nail;',
      'out vec3 normal; out float gloss;',
      'void main(){normal=n; gloss=nail; gl_Position=vec4(p.xy,p.z,1.);}'
    ].join('\n'));
    shader(gl.FRAGMENT_SHADER,[
      'precision highp float; in vec3 normal; in float gloss; out vec4 color;',
      'void main(){ vec3 n=normalize(normal);',
      'float light=clamp(.47+.57*dot(n,normalize(vec3(-.6,-.65,.8))),0.,1.);',
      'vec3 base=mix(vec3(.65,.305,.204),vec3(1.,.84,.73),light);',
      'base=mix(base,mix(vec3(.8,.42,.39),vec3(1.,.91,.87),light),gloss);',
      'float spec=pow(max(dot(n,normalize(vec3(-.36,-.28,1.))),0.),22.);',
      'color=vec4(base+spec*(.065+gloss*.45),1.);}'
    ].join('\n'));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    for(let j=0;j<3;j++){
      gl.enableVertexAttribArray(j);
      gl.vertexAttribPointer(j,j===2?1:3,gl.FLOAT,false,28,j*12);
    }
    const vertices=new Float32Array(120000);
    return (ctx,size,x,y,f,other)=>{
      const width=ctx.canvas.width,height=ctx.canvas.height;
      const dx=other?(other.x-x)/size:-.17;
      const dy=other?(other.y-y)/size:.44;
      let cursor=0;
      // 各关节按指尖到掌根顺序排列，单位为果身宽度。
      function sweep(points,depth=1,nail=0) {
        const sides=14;
        function vertex(i,j){
          const [u,v,z,r]=points[i];
          const a=points[Math.max(i-1,0)],b=points[Math.min(i+1,points.length-1)];
          const angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
          const t=j*2*Math.PI/sides,h=Math.cos(t),s=Math.sin(t);
          const nx=h*Math.cos(angle),ny=-h*Math.sin(angle);
          const slope=(a[3]-b[3])/Math.max(.001,Math.hypot(b[1]-a[1],b[0]-a[0]));
          vertices[cursor++]=2*(x+(u+r*nx)*size)/width-1;
          vertices[cursor++]=1-2*(y+(v+r*ny)*size)/height;
          vertices[cursor++]=-(z+r*s*depth);
          vertices[cursor++]=nx+slope*Math.sin(angle);
          vertices[cursor++]=ny+slope*Math.cos(angle);
          vertices[cursor++]=s/depth;
          vertices[cursor++]=nail;
        }
        for(let i=1;i<points.length;i++)for(let j=0;j<sides;j++){
          vertex(i-1,j);vertex(i,j);vertex(i,j+1);
          vertex(i-1,j);vertex(i,j+1);vertex(i-1,j+1);
        }
      }
      const flex=.045*f,mid=dx*.33+.13;
      sweep([[mid,.34,0,.02],[mid,.452,0,.20],[mid,.58,0,.257],[mid,.76,0,.246],
        [mid+.04,.9,0,.176],[mid+.09,1.06,0,.158],[mid+.22,2.4,0,.225]],.56);
      // 中指、无名指、小指随按压屈曲。
      for(let j=0;j<3;j++){
        const u=mid+.028+.087*j,v=.23+j*.052+flex;
        sweep([[u+.076,v+.16,-.15,0],[u+.077,v+.087,-.1,.046],[u+.071,v+.026,-.057,.055],
          [u+.053,v+.011,.005,.058],[u+.047,v+.045,.065,.058],[u+.014,.49+j*.025,.06,.064],[u,.61,0,.066]]);
      }
      function digit(u,v,bx,by,tx,ty,r,z){
        const lean=(bx-u)*.34;
        sweep([[u,v-.037,z,0],[u,v-.021,z,r*.73],[u,v+.022,z,r*(1+f*.09)],
          [u+lean,v+.101,z+.014,r*.97],[bx,by,z+.058,r*1.04],
          [(bx+tx)/2,(by+ty)/2,.09,r],[tx,ty,.03,r*1.48],[mid,.65,0,.08]]);
        sweep([[u,v-.012,z+r*.86,0],[u,v,z+r*.93,r*.58],
          [u+lean*.58,v+.063,z+r+.009,r*.63],[u+lean*.74,v+.08,z+r+.008,0]],.22,1);
      }
      digit(0,0,.021+flex,.184,mid-.063,.487,.057,.068);
      digit(dx,dy,dx+.066,dy+.17,mid-.138,.535,.074,.034);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER,vertices.subarray(0,cursor),gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES,0,cursor/7);
      ctx.drawImage(tile,0,0,width,height);
    };
  }
  return (ctx,size,tip,thumb,alpha)=>{
    if(alpha<.01)return;
    if(pass===undefined)pass=setup();
    if(!pass)return;
    ctx.save();ctx.globalAlpha=alpha;
    for(const p of [tip,thumb]) if(p){
      const r=size*.095;
      const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
      g.addColorStop(0,'rgba(74,25,8,'+(.19+.29*p.press)+')');g.addColorStop(1,'transparent');
      ctx.fillStyle=g;ctx.fillRect(p.x-r,p.y-r,2*r,2*r);
    }
    ctx.translate(0,(1-alpha)**2*size*.65);
    pass(ctx,size,tip.x,tip.y,tip.press,thumb);
    ctx.restore();
  };
})();
