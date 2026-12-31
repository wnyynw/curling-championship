/* main.js — cameras (45°/top/follow), render sync, main loop and demo scenes. */
/* ================= camera ================= */
const camPos=new THREE.Vector3(0,13,24), camLook=new THREE.Vector3(0,0,-3);
function updateCamera(dt){
  lightRigs.visible = view!=='top';   // keep the top view unobstructed
  const moving=[...stones].reverse().find(s=>!s.dead&&speed(s)>8);
  const focus=moving||stones[stones.length-1];
  let tp,tl;
  if(view==='top'){
    tp=new THREE.Vector3(0,31,1.2); tl=new THREE.Vector3(0,0,-.6);
  } else if(view==='follow'&&focus){
    tp=new THREE.Vector3(wx(focus.x)*.72,4.4,wz(focus.y)+7.6);
    tl=new THREE.Vector3(wx(focus.x),.2,wz(focus.y)-3.2);
  } else if(view==='follow'){
    tp=new THREE.Vector3(0,4.6,wz(HACK.y)+7.6); tl=new THREE.Vector3(0,.2,wz(HACK.y)-4);
  } else {                                   // 45-degree broadcast view, gentle dolly with the stone
    const fz=focus&&phase==='moving'?wz(focus.y):wz(HACK.y);
    tp=new THREE.Vector3(0,11.8,clamp(fz+14.5,9.5,25));
    tl=new THREE.Vector3(0,0,clamp(fz-5.5,-8.6,5.2));
  }
  const k=1-Math.pow(.0018,dt);              // smooth, frame-rate independent
  camPos.lerp(tp,k); camLook.lerp(tl,k);
  camera.position.copy(camPos); camera.lookAt(camLook);
}
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight;
  renderer.setSize(w,h,false);
  camera.aspect=w/h; camera.updateProjectionMatrix();
}
window.addEventListener('resize',resize); resize();

/* ================= render sync + main loop ================= */
function syncMeshes(){
  for(const s of stones){
    s.mesh.visible=!s.dead;
    s.mesh.position.set(wx(s.x),0,wz(s.y));
    s.mesh.rotation.y=-s.angle;
  }
  const t=currentThrower();
  const aiming=phase==='aim'&&t>=0&&humanControls(t);
  ghostMesh.visible=aiming;
  if(aiming){
    ghostMesh.position.set(wx(HACK.x),0,wz(HACK.y));
    const a=aimVelocity();
    const sim=simulate(HACK.x,HACK.y,a.vx,a.vy,+$('spin').value/100);
    aimDots.forEach((d,i)=>{
      const p=sim.pts[i];
      d.visible=!!p;
      if(p) d.position.set(wx(p.x),.07,wz(p.y));
    });
    stopRing.visible=true;
    stopRing.position.set(wx(sim.x),.02,wz(sim.y));
  } else {
    aimDots.forEach(d=>d.visible=false);
    stopRing.visible=false;
  }
  const inHouse=stones.filter(s=>!s.dead&&dist(s,HOUSE)<=HOUSE.r+STONE_R)
                      .sort((a,b)=>dist(a,HOUSE)-dist(b,HOUSE));
  shotRing.visible=inHouse.length>0&&phase!=='moving'&&phase!=='menu';
  if(shotRing.visible) shotRing.position.set(wx(inHouse[0].x),.02,wz(inHouse[0].y));
  const sweepNow=phase==='moving'&&((lastThrower>=0&&humanControls(lastThrower)&&sweeping)
                                     ||(mode==='ai'&&lastThrower===1&&aiSweeping));
  const s=[...stones].reverse().find(x=>!x.dead&&x.team===lastThrower&&speed(x)>30);
  brooms.forEach((b,i)=>{
    b.visible=!!(sweepNow&&s);
    if(b.visible){
      const wob=Math.sin(performance.now()/55+i*Math.PI)*.16;
      b.position.set(wx(s.x)+(i?0.62:-0.62)+wob,0,wz(s.y)+.62);
      b.rotation.y=i?-.25:.25;
    }
  });
}
let lastT=performance.now(), settleAt=0;
function loop(now){
  const dt=clamp((now-lastT)/1000,0,.033); lastT=now;
  if(phase==='moving'){
    if(mode==='ai'&&lastThrower===1){        // AI sweepers judge the weight
      const s=[...stones].reverse().find(x=>!x.dead&&x.team===1&&speed(x)>25);
      if(s&&s.vy<0){
        const stopY=s.y-(s.vy*s.vy)/(2*FRICTION);
        aiSweeping=stopY>aiTargetY+16&&s.y>HOG_FAR;
      } else aiSweeping=false;
    }
    let moving=false;
    for(let i=0;i<4;i++) moving=stepPhysics(dt/4)||moving;   // sub-steps: no tunnelling
    if(!moving){
      if(!settleAt) settleAt=now+450;
      if(now>=settleAt){ settleAt=0; settleShot(); }
    } else settleAt=0;
    sweepBtn.disabled=!(lastThrower>=0&&humanControls(lastThrower));
  }
  updateParticles(dt);
  updateTrail(dt);
  updateSlideSound();
  syncMeshes();
  updateCamera(dt);
  renderer.render(scene,camera);
  requestAnimationFrame(loop);
}

/* ================= demo scenes (screenshots) ================= */
function demoScene(n){
  mode='ai'; startMatch();
  $('banner').classList.remove('show'); clearTimeout(bannerTimer);
  const put=(team,x,y)=>addStone(team,x,y);
  if(n===1){
    put(0,HOUSE.x-14,HOUSE.y+8); put(1,HOUSE.x+30,HOUSE.y-20); put(0,HOUSE.x+6,HOUSE.y+118);
    put(1,HOUSE.x-52,HOUSE.y+34); put(0,HOUSE.x+58,HOUSE.y+52); put(1,HOUSE.x-4,HOUSE.y-64);
    thrown=[3,3]; scores[0][0]=2; scores[1][1]=1; end=3; hammer=0; phase='aim';
  } else if(n===2){
    put(1,HOUSE.x+4,HOUSE.y-6); put(0,HOUSE.x-38,HOUSE.y+16); put(0,HOUSE.x+44,HOUSE.y+30);
    put(1,HOUSE.x-10,HOUSE.y+132); put(0,HOUSE.x+16,HOUSE.y-58); put(1,HOUSE.x+70,HOUSE.y-8);
    thrown=[5,5]; end=9; hammer=1; phase='aim';
    scores[0]=[2,0,1,0,3,0,1,0,null,null]; scores[1]=[0,1,0,2,0,1,0,2,null,null];
  } else if(n===3){
    put(0,HOUSE.x-20,HOUSE.y+16); put(1,HOUSE.x+26,HOUSE.y-14); put(1,HOUSE.x-6,HOUSE.y+120);
    thrown=[4,3]; end=5; hammer=0;
    scores[0]=[1,0,2,0,null,null,null,null,null,null];
    scores[1]=[0,2,0,1,null,null,null,null,null,null];
    const s=addStone(0,HOUSE.x+18,430,-14,-215,.55);
    phase='moving'; lastThrower=0; sweeping=true;
    for(let i=0;i<40;i++) spawnParticles(s.x+(Math.random()-.5)*40,s.y+18+Math.random()*16,1,2.4,1.2,0xffffff);
    for(let i=0;i<70;i++) spawnTrail(s.x+Math.sin(i*.16)*7-i*.12, s.y+16+i*3.4, 0, i<26, 7);
  }
  updatePanel(); syncMeshes();
  /* settle the camera instantly for a clean still */
  for(let i=0;i<90;i++) updateCamera(1/30);
  renderer.render(scene,camera);
}
const params=new URLSearchParams(location.search);
if(params.get('view')){ view=params.get('view');
  document.querySelectorAll('.viewBtn').forEach(x=>x.classList.toggle('sel',x.dataset.view===view)); }
if(params.get('demo')) demoScene(+params.get('demo'));
else { updatePanel(); syncMeshes(); }
requestAnimationFrame(loop);
/* exposed for automated smoke tests */
window.__curling={ simulate,planShot,stepPhysics,settleShot,aiThrow,throwStone,startMatch,
  setMode:m=>{mode=m;}, get state(){return{phase,mode,end,thrown:[...thrown],hammer,
    scores:scores.map(r=>[...r]),
    stones:stones.map(s=>({team:s.team,x:Math.round(s.x),y:Math.round(s.y),dead:s.dead}))};} };
