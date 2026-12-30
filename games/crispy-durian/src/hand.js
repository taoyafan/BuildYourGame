// 指腹的贴合点由回放轨迹给出。双指夹压分配给画面两侧的手，给裂口留出空间。
function ReplayHand(ctx,size,tip,second,alpha) {
  const texture=DurianEngine.art.press;
  function draw(p,side) {
    const force=Math.min(1,p.press);
    const angle=(second ? .70 : .54)-force*.08;
    const w=size*(1.11-.025*force);
    const h=w*texture.naturalHeight/texture.naturalWidth;
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.scale(side,1);
    ctx.rotate(-angle);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,size*.125);
    shadow.addColorStop(0,'rgba(62,24,7,'+(.26+force*.22)+')');
    shadow.addColorStop(1,'rgba(62,24,7,0)');
    ctx.fillStyle=shadow;
    ctx.fillRect(-size*.125,-size*.125,size*.25,size*.25);
    ctx.translate(0,(1-alpha)**2*size*.68);
    ctx.drawImage(texture,-w*.414,-h*.035,w,h);
    ctx.restore();
  }
  if(alpha<=0)return;
  ctx.save();
  ctx.globalAlpha=Math.min(1,alpha*2);
  if(second)draw(second,-1);
  draw(tip,1);
  ctx.restore();
}
