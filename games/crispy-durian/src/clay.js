// 软糯款：准静态 XPBD。每个节点有三维位置，底层通过摩擦抵抗侧推。以强阻尼代替自由振动，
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
    this.volumes=new Float32Array(cells.length/4);
    this.travelLimit=.24;
    this.volumeMap=new Float32Array(count*4);
    this.surfaceNodes=[];
    for(let i=0;i<count;i++){
      const r2=sq(x[i])+sq(y[i]);
      if(r2<=1.03&&(i>=top||r2>.78))this.surfaceNodes.push(i);
    }
    this.bins=new Int32Array(32*32*32);
    this.links=new Int32Array(count);
    this.work=0;
    this.lastSound=-1;
  }

  // 记录夹压前每个四面体的有向体积（省略公共因子 1/6）。
  // 约束只抵抗本步的快速塌缩，允许黏土逐步压实，松开后不拉回原形。
  Clay.prototype.captureVolumes=function(){
    const {x,y,z,cells,volumes}=this;
    for(let n=0;n<cells.length;n+=4){
      const a=cells[n],b=cells[n+1],c=cells[n+2],d=cells[n+3];
      const ux=x[b]-x[a],uy=y[b]-y[a],uz=z[b]-z[a];
      const vx=x[c]-x[a],vy=y[c]-y[a],vz=z[c]-z[a];
      volumes[n>>2]=(uy*vz-uz*vy)*(x[d]-x[a])+(uz*vx-ux*vz)*(y[d]-y[a])
        +(ux*vy-uy*vx)*(z[d]-z[a]);
    }
  };

  Clay.prototype.solve=function(gripping){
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
        const base=spacing*spacing*Math.abs(this.z0[d]-this.z0[a]);
        const floor=gripping?limit(this.volumes[n>>2]*.996,.22*base,base):.22*base;
        const missing=floor-(dx*wx+dy*wy+dz*wz);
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
    if(this.shaped)this.separateFolds();
    for(let i=plane;i<count;i++){
      const t=Math.floor(i/plane)/4;
      const span=this.shaped ? .24+.53*t:this.travelLimit*t;
      x[i]=limit(x[i],this.x0[i]-span,this.x0[i]+span);
      y[i]=limit(y[i],this.y0[i]-span,this.y0[i]+span);
      // 限制拖动造成的表皮交叉，局部仍能横向挤紧成褶。
      for(let offset=1;offset<=N;offset+=N-1){
        if(offset===1 ? i%N===0 : i%plane<N)continue;
        const j=i-offset,axis=offset===1?x:y;
        const gap=axis[i]-axis[j];
        // 已翻起、上下分离的两片表皮允许在屏幕上重叠。
        if(this.shaped&&i>=top&&Math.abs(z[i]-z[j])>.065)continue;
        if(gap<.024){
          const correct=(.024-gap)*.5;
          axis[i]+=correct;
          axis[j]-=correct;
        }
      }
      z[i]=limit(z[i],z[i-plane]+.36*(this.z0[i]-this.z0[i-plane]),this.z0[i]+(this.shaped ? .64 : .33)*t);
    }
  };

  // 仅处理表层非邻接质点的自碰撞。空间桶避免整张网格两两比较。
  Clay.prototype.separateFolds=function(){
    const {x,y,z,x0,y0,z0,bins,links}=this;
    bins.fill(-1);
    for(const i of this.surfaceNodes){
      const cell=16+Math.floor(7*x[i])+32*(16+Math.floor(7*y[i]))+1024*(16+Math.floor(7*z[i]));
      for(let dz=-1024;dz<=1024;dz+=1024)for(let dy=-32;dy<=32;dy+=32)for(let dx=-1;dx<=1;dx++){
        for(let j=bins[cell+dz+dy+dx];j>=0;j=links[j]){
          const u=x[i]-x[j],v=y[i]-y[j],w=z[i]-z[j],d=u*u+v*v+w*w;
          if(d>=.009||sq(x0[i]-x0[j])+sq(y0[i]-y0[j])+sq(z0[i]-z0[j])<.05)continue;
          const k=.43*(.095/Math.sqrt(d+1e-8)-1);
          if(i>=plane){x[i]+=k*u;y[i]+=k*v;z[i]+=k*w;}
          if(j>=plane){x[j]-=k*u;y[j]-=k*v;z[j]-=k*w;}
        }
      }
      links[i]=bins[cell];bins[cell]=i;
    }
  };

  // 指腹从轮廓外推进，接触面贯穿厚度。底层滑动受阻，表皮随指腹卷起。
  Clay.prototype.pushSide=function(c,mx,my){
    const [nx,ny]=c.side,[px,py]=c.p;
    const inward=Math.min(.095,-mx*nx-my*ny);
    if(inward<=0)return;
    const tangent=limit(my*nx-mx*ny,-.06,.06);
    const {x,y,z,x0,y0}=this;
    for(let i=0;i<count;i++){
      const u=x[i]-px,v=y[i]-py,along=-(u*nx+v*ny),across=v*nx-u*ny;
      if(along<-.55||along>.95||Math.abs(across)>.84)continue;
      const facing=limit(1-Math.max(0,along)/.95,0,1);
      const contact=facing*sq(1-sq(across/.84));
      const layer=Math.floor(i/plane)*.25;
      const grip=contact*(.32+.68*Math.sqrt(layer));
      const shift=grip*inward,slide=grip*(tangent*.62+across*inward*.63);
      x[i]-=nx*shift+ny*slide;
      y[i]+=nx*slide-ny*shift;
      if(i<plane){
        x[i]=limit(x[i],x0[i]-.23,x0[i]+.23);
        y[i]=limit(y[i],y0[i]-.23,y0[i]+.23);
      }else{
        const lift=limit((x0[i]*nx+y0[i]*ny-.28)*1.8,0,1);
        z[i]+=shift*layer*(.19+.82*lift);
      }
      this.work+=shift*.18;
    }
  };

  // 交叠的两处正面压力向内部扩散，压实的材料向接触边缘让位。
  Clay.prototype.flatten=function(c,hold){
    const {x,y,z,z0}=this;
    for(let i=top;i<count;i++){
      const u=x[i]-c.p[0],v=y[i]-c.p[1],r2=u*u+v*v;
      if(r2>.81)continue;
      const h=z0[i],force=.0048*hold*sq(1-r2/.81)*limit(z[i]/h,0,1);
      for(let j=i;j>=plane;j-=plane){
        const f=force*Math.floor(j/plane)*.25;
        z[j]-=f;
        x[j]+=u*f*1.55;y[j]+=v*f*1.55;
      }
      this.work+=force*.3;
    }
  };

  // 在当前形状上抓取一片表皮。索引和指腹内的局部坐标在整段拖动中保持不变。
  Clay.prototype.attach=function(px,py){
    const patch={px,py,nodes:[]};
    for(let i=top;i<count;i++){
      const u=this.x[i]-px,v=this.y[i]-py;
      const r2=u*u+v*v;
      if(r2>=.31*.31||sq(this.x0[i])+sq(this.y0[i])>1.04)continue;
      const w=limit((.31-Math.sqrt(r2))/.21,0,1);
      patch.nodes.push({i,u,v,w:w*w*(3-2*w)});
    }
    return patch;
  };

  Clay.prototype.dragPatch=function(c,px,py,mx,my){
    const {x,y,z}=this;
    const patch=c.patch||(c.patch=this.attach(px-mx,py-my));
    const dist=Math.hypot(px-patch.px,py-patch.py);
    // 距离过长时逐渐滑脱，再从当前位置抓取，避免把整颗果身拉成细丝。
    const speed=Math.hypot(mx,my);
    const adhesion=limit((.68-dist+speed*.5)/.22,0,1);
    const pull=limit(.024+speed*.93,.024,.12);
    for(const {i,u,v,w} of patch.nodes){
      const dx=px+u-x[i],dy=py+v-y[i];
      const stretch=Math.hypot(dx,dy);
      const f=adhesion*w*Math.min(.68,pull/(stretch+1e-6));
      const ahead=limit((u*mx+v*my)/(.19*speed+1e-6),0,1);
      const lift=f*stretch*(.12+.55*ahead);
      for(let k=4;k>=1;k--){
        const a=i-(4-k)*plane,t=sq(k*.25);
        x[a]+=t*f*dx;
        y[a]+=t*f*dy;
        z[a]+=t*lift;
      }
      this.work+=f*stretch*.45;
    }
    if(dist>.59)c.patch=null;
  };

  Clay.prototype.step=function(sim){
    const {x,y,z,z0}=this;
    let active=0,edges=0,dragging=false;
    for(const c of sim.contacts.values())if((c.sunk||c.moving)&&!c.released){
      active++;
      if(c.moving)dragging=true;
      if(c.side)edges++;
    }
    if(!active)return;
    const gripping=active>1||edges>0||dragging;
    if(gripping)this.shaped=true;
    if(gripping){
      this.travelLimit=.42;
      this.captureVolumes();
    }
    for(const c of sim.contacts.values()){
      if((!c.sunk&&!c.moving)||c.released)continue;

      const [px,py]=c.p;
      const mx=px-(c.px??px),my=py-(c.py??py),travel=Math.hypot(mx,my);
      c.px=px;c.py=py;
      if(c.side){
        this.pushSide(c,mx,my);
        continue;
      }
      // 快划只施加切向牵引；手指停稳后再平滑接入局部压实。
      if(c.moving)this.dragPatch(c,px,py,mx,my);
      const hold=c.sunk ? limit((c.still-.072)/.09,0,1) : 0;
      if(active-edges>1)this.flatten(c,hold);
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
        const sink=Math.min(Math.max(0,z[i]-.045*h),dt*speed*hold*pad*(1-.73*limit(depth,0,1)));
        const rim=Math.max(0,1-Math.abs(r-radius-.043)/.102);
        const ahead=Math.max(0,(u*mx+v*my)/.29)*push;
        const lift=rim*(.21*ahead+.0019*hold*(1-limit(c.f,0,1)));
        const grip=(pad*.08+rim*.18)*push;
        work+=sink+lift;
        for(let k=4;k>0;k--){
          const j=i-(4-k)*plane,t=k*.25;
          x[j]+=t*grip*mx;
          y[j]+=t*grip*my;
          z[j]+=t*(lift-sink);
        }
      }
      // 指腹球沿实际轨迹扫过软芯。接触法线决定推力方向，切向摩擦拖住蜡皮。
      // 两个接触独立计算，静止的手指不主动推料。
      if(active>1 && travel>1e-5){
        const dx=mx*push,dy=my*push;
        const depth=Math.max(.36,c.p[2])*(1-limit(c.f,0,.95));
        const center=depth+.115,rad=.335;
        for(let i=plane;i<count;i++){
          const u=x[i]-px,v=y[i]-py,w=z[i]-center;
          const r2=u*u+v*v+w*w;
          if(r2>=rad*rad)continue;
          const r=Math.sqrt(r2)+1e-6;
          const approach=(u*dx+v*dy)/r;
          if(approach<=0)continue;
          const correction=Math.min(approach,rad-r)/r;
          const friction=.32*(1-r/rad);
          x[i]+=u*correction+dx*friction;
          y[i]+=v*correction+dy*friction;
          z[i]+=w*correction;
          work+=approach*.35;
        }
      }
      this.work+=work;
    }
    this.solve(gripping);
    if(this.work>.49&&sim.time-this.lastSound>.137){
      if(sim.time-sim.heardAt>.062)sim.onCrack(0,limit(.28+this.work*.23,.3,1));
      this.lastSound=sim.time;this.work=0;
    }
  };

  // 在材料原始坐标中插值同一片表皮，裂纹、蜡片和软芯共用位移。
  Clay.prototype.surface=function(sim){
    const {x,y,z,x0,y0,z0}=this;
    // WebGL 按原始空间坐标在五个材料层之间插值，侧壁与背面有独立位移。
    for(let i=0;i<count;i++){
      this.volumeMap[4*i]=x[i]-x0[i];
      this.volumeMap[4*i+1]=y[i]-y0[i];
      this.volumeMap[4*i+2]=z[i]-z0[i];
    }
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
  Clay.prototype.place=function(p){
    const r=Math.hypot(...p)||1;
    const i=limit(Math.round(11+p[0]/r/spacing),0,N-1);
    const j=limit(Math.round(11+p[1]/r/spacing),0,N-1);
    const k=limit(Math.round((p[2]/r/this.z0[top+j*N+i]+.8)/.45),0,4);
    const a=k*plane+j*N+i;
    return [p[0]+this.x[a]-this.x0[a],p[1]+this.y[a]-this.y0[a],p[2]+this.z[a]-this.z0[a]];
  };
  Clay.width=N;
  Clay.height=N*layers;
  return Clay;
})();
