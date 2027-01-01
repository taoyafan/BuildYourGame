// 软糯款：准静态 XPBD。每个节点有三维位置，盘底固定。以强阻尼代替自由振动，
// 每个接触步后更新塑性自然长度。高度纹理只用于把外表面的位移传给 WebGL。
var Clay = (function(){
  const N=23, plane=N*N, layers=5, top=plane*(layers-1), count=plane*layers;
  const spacing=.1, dt=1/60;
  const limit=(x,a,b)=>Math.min(b,Math.max(a,x));
  const weight=i=>i<plane?0:1;
  const sq=x=>x*x;
  const {GRID,SPAN}=DurianBody;

  function Clay(){
    const x=this.x=new Float32Array(count),y=this.y=new Float32Array(count),z=this.z=new Float32Array(count);
    const active=new Uint8Array(count);
    const edges=[],rest=[],soft=[],cells=[];
    for(let k=0;k<layers;k++)for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const a=k*plane+j*N+i;
      x[a]=(i-11)*spacing; y[a]=(j-11)*spacing;
      const r2=sq(x[a])+sq(y[a]);
      z[a]=Math.sqrt(Math.max(.12,1-r2))*(.45*k-.8);
      active[a]=+(r2<1.17);
    }
    for(let a=0;a<count;a++)if(active[a]){
      for(const off of [1,N,N-1,N+1,plane,plane-1,plane+1,plane-N,plane+N]){
        const b=a+off;
        if(!active[b]||b<plane||Math.abs(x[a]-x[b])>.11||Math.abs(y[a]-y[b])>.11)continue;
        edges.push(a,b);
        rest.push(Math.hypot(x[b]-x[a],y[b]-y[a],z[b]-z[a]));
        soft.push((off===1||off===N||off===plane ? .002 : .006)/(dt*dt));
      }
      // 相邻体元两角的有向四面体。受压时保留下限，防止上下层翻转。
      if(active[a+1]&&active[a+N]&&active[a+plane]&&active[a+plane+N+1]){
        const b=a+plane+N+1;
        if(active[b-1]&&active[b-N]&&active[b-plane]){
          cells.push(a,a+1,a+N,a+plane,b,b-N,b-1,b-plane);
        }
      }
    }
    this.edges=new Uint16Array(edges);
    this.cells=new Uint16Array(cells);
    this.rest=new Float32Array(rest);
    this.initial=this.rest.slice();
    this.alpha=new Float32Array(soft);
    this.lambda=new Float32Array(rest.length);
    this.x0=x.slice();this.y0=y.slice();this.z0=z.slice();
    this.work=0;
    this.lastSound=-1;
  }

  Clay.prototype.solve=function(){
    const {x,y,z,edges,rest,initial,lambda,alpha,cells}=this;
    lambda.fill(0);
    for(let pass=0;pass<3;pass++){
      for(let n=0;n<rest.length;n++){
        const a=edges[n*2],b=edges[n*2+1],w=weight(a);
        const dx=x[b]-x[a],dy=y[b]-y[a],dz=z[b]-z[a];
        const len=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-8;
        const dl=(rest[n]-len-alpha[n]*lambda[n])/(1+w+alpha[n]);
        lambda[n]+=dl;
        const f=dl/len;
        x[a]-=dx*f*w; y[a]-=dy*f*w; z[a]-=dz*f*w;
        x[b]+=dx*f; y[b]+=dy*f; z[b]+=dz*f;
        if(pass===2)rest[n]=limit(rest[n]+.82*(len-rest[n]),initial[n]*.39,initial[n]*3.7);
      }
      for(let n=0;n<cells.length;n+=4){
        const a=cells[n],b=cells[n+1],c=cells[n+2],d=cells[n+3];
        const ux=x[b]-x[a],uy=y[b]-y[a],uz=z[b]-z[a];
        const vx=x[c]-x[a],vy=y[c]-y[a],vz=z[c]-z[a];
        const wx=x[d]-x[a],wy=y[d]-y[a],wz=z[d]-z[a];
        const dx=uy*vz-uz*vy,dy=uz*vx-ux*vz,dz=ux*vy-uy*vx;
        const missing=.22*spacing*spacing*Math.abs(this.z0[d]-this.z0[a])-(dx*wx+dy*wy+dz*wz);
        if(missing<=0)continue;
        const bx=vy*wz-vz*wy,by=vz*wx-vx*wz,bz=vx*wy-vy*wx;
        const cx=wy*uz-wz*uy,cy=wz*ux-wx*uz,cz=wx*uy-wy*ux;
        const ax=-bx-cx-dx,ay=-by-cy-dy,az=-bz-cz-dz;
        const wa=weight(a),wd=weight(d);
        const f=missing/(1e-7+wa*(sq(ax)+sq(ay)+sq(az)+sq(bx)+sq(by)+sq(bz)+sq(cx)+sq(cy)+sq(cz))+wd*(sq(dx)+sq(dy)+sq(dz)));
        x[a]+=ax*f*wa;y[a]+=ay*f*wa;z[a]+=az*f*wa;
        x[b]+=bx*f*wa;y[b]+=by*f*wa;z[b]+=bz*f*wa;
        x[c]+=cx*f*wa;y[c]+=cy*f*wa;z[c]+=cz*f*wa;
        x[d]+=dx*f*wd;y[d]+=dy*f*wd;z[d]+=dz*f*wd;
      }
    }
    for(let i=plane;i<count;i++){
      const t=Math.floor(i/plane)/4;
      x[i]=limit(x[i],this.x0[i]-.24*t,this.x0[i]+.24*t);
      y[i]=limit(y[i],this.y0[i]-.24*t,this.y0[i]+.24*t);
      // 限制拖动造成的表皮交叉，局部仍能横向挤紧成褶。
      for(let offset=1;offset<=N;offset+=N-1){
        if(offset===1 ? i%N===0 : i%plane<N)continue;
        const j=i-offset,axis=offset===1?x:y;
        const gap=axis[i]-axis[j];
        if(gap<.024){
          const correct=(.024-gap)*.5;
          axis[i]+=correct;
          axis[j]-=correct;
        }
      }
      z[i]=limit(z[i],z[i-plane]+.36*(this.z0[i]-this.z0[i-plane]),this.z0[i]+.33*t);
    }
  };

  Clay.prototype.step=function(sim){
    const {x,y,z,z0}=this;
    let moving=false;
    for(const c of sim.contacts.values()){
      if(!c.sunk||c.released)continue;
      moving=true;
      const [px,py]=c.p;
      const mx=px-(c.px??px),my=py-(c.py??py),travel=Math.hypot(mx,my);
      c.px=px;c.py=py;
      // 压力取决于当前位置的停留。拖动只传递摩擦与前方堆料，不复制旧坑深度。
      const hold=1/(1+sq(travel/.015));
      const push=Math.min(1,.055/(travel+1e-6));
      const radius=.225+.02*hold;
      let work=0;
      for(let i=top;i<count;i++){
        const u=x[i]-px,v=y[i]-py,r2=u*u+v*v;
        if(r2>.205)continue;
        const r=Math.sqrt(r2),h=z0[i];
        const depth=(h-z[i])/h;
        const pad=limit((radius-r)/.084,0,1);
        const speed=.9+2.8*Math.max(0,1-6*Math.max(0,depth));
        const sink=Math.min(Math.max(0,z[i]-.045*h),dt*speed*(.16+.84*hold)*pad*(1-.73*limit(depth,0,1)));
        const rim=Math.max(0,1-Math.abs(r-radius-.043)/.102);
        const ahead=Math.max(0,(u*mx+v*my)/.29)*push;
        const lift=rim*(.21*ahead+.0019*hold*(1-limit(c.f,0,1)));
        const grip=(pad*.46+rim*.15)*push;
        work+=sink+lift;
        for(let k=4;k>0;k--){
          const j=i-(4-k)*plane,t=k*.25;
          x[j]+=t*grip*mx;
          y[j]+=t*grip*my;
          z[j]+=t*(lift-sink);
        }
      }
      this.work+=work;
    }
    if(!moving)return;
    // 夹挤时把来自两边的推力传入中间各层，只有两指靠拢时才堆起芯料。
    const pair=sim.pair;
    if(pair && pair.a.sunk && pair.b.sunk){
      const {a,b}=pair,dx=b.p[0]-a.p[0],dy=b.p[1]-a.p[1],d=Math.hypot(dx,dy);
      const pinch=limit((pair.lastGap??pair.start)-d,0,.08);
      pair.lastGap=d;
      if(pinch>0 && d>.04){
        const nx=dx/d,ny=dy/d;
        for(let i=plane;i<count;i++){
          const u=x[i]-(a.p[0]+b.p[0])*.5,v=y[i]-(a.p[1]+b.p[1])*.5;
          const along=u*nx+v*ny,across=v*nx-u*ny;
          const t=Math.floor(i/plane)*.25;
          const w=pinch*t*Math.max(0,1-2*across*across);
          const ridge=w*Math.max(0,1-Math.abs(along)/Math.max(.18,.45*d));
          x[i]-=ny*across*ridge*.35;
          y[i]+=nx*across*ridge*.35;
          z[i]+=ridge*.25;
        }
      }
    }
    this.solve();
    if(this.work>.35&&sim.time-this.lastSound>.092){
      if(sim.time-sim.heardAt>.062)sim.onCrack(0,limit(.28+this.work*.23,.3,1));
      this.lastSound=sim.time;this.work=0;
    }
  };

  // 在材料原始坐标中插值同一片表皮，裂纹、蜡片和软芯共用位移。
  Clay.prototype.surface=function(sim){
    const {x,y,z,x0,y0,z0}=this;
    for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){
      const u=((i+.5)/GRID*2-1)*SPAN/spacing+11,v=((j+.5)/GRID*2-1)*SPAN/spacing+11;
      if(u<0||v<0||u>=N-1||v>=N-1)continue;
      const a=top+Math.floor(v)*N+Math.floor(u),fx=u%1,fy=v%1;
      let dx=0,dy=0,dz=0;
      for(let k=0;k<4;k++){
        const b=a+(k&1)+(k>>1)*N,w=(k&1?fx:1-fx)*(k>1?fy:1-fy);
        dx+=w*(x[b]-x0[b]);dy+=w*(y[b]-y0[b]);dz+=w*(z0[b]-z[b]);
      }
      const p=j*GRID+i;
      sim.net[p]=sim.field[4*p]=dz;
      sim.field[4*p+2]=dx;sim.field[4*p+3]=dy;
    }
  };
  return Clay;
})();
