/* physics.js — friction, curl, collisions, sweeping; shot simulation and aim planning. */
/* ================= physics ================= */
function stepPhysics(dt){
  const sweepNow=(lastThrower>=0&&humanControls(lastThrower)&&sweeping)||(lastThrower===1&&mode==='ai'&&aiSweeping);
  for(const s of stones){
    if(s.dead) continue;
    const sp=speed(s);
    if(sp<=0.5){ s.vx=s.vy=0; continue; }
    const ux=s.vx/sp, uy=s.vy/sp;
    const sweepingThis=sweepNow&&s.team===lastThrower;
    const fric=sweepingThis?SWEEP_FRICTION:FRICTION;
    const lat=s.spin*CURL_K*clamp(150/Math.max(sp,40),.35,1.6)*(sweepingThis?.45:1);
    s.vx+=(-uy*lat-ux*fric)*dt;
    s.vy+=( ux*lat-uy*fric)*dt;
    if(speed(s)<fric*dt*1.4&&sp<14){ s.vx=s.vy=0; }
    s.x+=s.vx*dt; s.y+=s.vy*dt;
    s.angle+=s.spin*dt*1.6;
    s.spin*=Math.pow(.82,dt);
    if(sp>55&&Math.random()<.75) spawnTrail(s.x,s.y+STONE_R*.8,s.team,sweepingThis);
    if(sweepingThis&&sp>40&&Math.random()<.8) spawnParticles(s.x,s.y+STONE_R,2,2.2,1.1,0xffffff);
    else if(sp>120&&Math.random()<.25) spawnParticles(s.x,s.y+STONE_R*.7,1,1.1,.6,0xdff2ff);
    if(s.x<SHEET.left-STONE_R*.4||s.x>SHEET.right+STONE_R*.4||s.y<BACK_LINE-STONE_R||s.y>SHEET.bottom+30){
      s.dead=true; s.vx=s.vy=0;
    }
  }
  /* collisions, resolved positionally every sub-step: no tunnelling, no overlap */
  for(let i=0;i<stones.length;i++) for(let j=i+1;j<stones.length;j++){
    const a=stones[i], b=stones[j];
    if(a.dead||b.dead) continue;
    let dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy);
    const min=STONE_R*2;
    if(d===0){ dx=Math.random()-.5; dy=Math.random()-.5; d=Math.hypot(dx,dy); }
    if(d<min){
      const nx=dx/d, ny=dy/d, overlap=(min-d)/2;
      a.x-=nx*overlap; a.y-=ny*overlap; b.x+=nx*overlap; b.y+=ny*overlap;
      const rvx=b.vx-a.vx, rvy=b.vy-a.vy, vn=rvx*nx+rvy*ny;
      if(vn<0){
        const imp=-(1+RESTITUTION)/2*vn;
        a.vx-=imp*nx; a.vy-=imp*ny; b.vx+=imp*nx; b.vy+=imp*ny;
        const tx=-ny, ty=nx, vt=rvx*tx+rvy*ty;
        a.spin=clamp(a.spin+vt*.0016,-1.2,1.2);
        b.spin=clamp(b.spin-vt*.0016,-1.2,1.2);
        shotTouched=true; clack(Math.abs(vn));
        spawnParticles((a.x+b.x)/2,(a.y+b.y)/2,clamp(Math.round(Math.abs(vn)/9),3,18),3.2,1.8,0xbfe6ff);
      }
    }
  }
  return stones.some(s=>!s.dead&&speed(s)>0.5);
}
/* integrate a throw without collisions: aim preview + AI planning */
function simulate(x,y,vx,vy,spin){
  const pts=[]; let px=x,py=y,ps=spin; const dt=1/60;
  for(let i=0;i<60*14;i++){
    const sp=Math.hypot(vx,vy); if(sp<=2) break;
    const ux=vx/sp, uy=vy/sp;
    const lat=ps*CURL_K*clamp(150/Math.max(sp,40),.35,1.6);
    vx+=(-uy*lat-ux*FRICTION)*dt; vy+=(ux*lat-uy*FRICTION)*dt;
    if(Math.hypot(vx,vy)<FRICTION*dt*1.4&&sp<14) break;
    px+=vx*dt; py+=vy*dt; ps*=Math.pow(.82,dt);
    if(i%6===0) pts.push({x:px,y:py});
    if(px<SHEET.left||px>SHEET.right||py<BACK_LINE) break;
  }
  return {pts,x:px,y:py};
}
function planShot(tx,ty,spin,residual=0){
  const d=Math.hypot(tx-HACK.x,ty-HACK.y);
  const v0=Math.sqrt(residual*residual+2*FRICTION*d);
  let aimX=tx;
  for(let k=0;k<2;k++){
    const adx=aimX-HACK.x, ady=ty-HACK.y, ad=Math.hypot(adx,ady);
    const sim=simulate(HACK.x,HACK.y,adx/ad*v0,ady/ad*v0,spin);
    aimX-=(sim.x-tx)*.92;
    if(Math.abs(sim.x-tx)<2) break;
  }
  const adx=aimX-HACK.x, ady=ty-HACK.y, ad=Math.hypot(adx,ady);
  return {vx:adx/ad*v0, vy:ady/ad*v0};
}

