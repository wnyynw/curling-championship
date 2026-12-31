/* Curling Championship 3D — entry point (main.ts)
   The full game logic lives in this file. It is plain, dependency-free
   TypeScript-compatible code: src/build.py embeds it (together with
   Three.js) into index.html, which runs offline in any browser.
   Open index.html to play; read README.md for controls and design. */
"use strict";
/* ================= Curling Championship 3D =================
   Three.js arena + a custom curling physics engine:
   sliding friction, spin-driven curl that grows as the stone slows,
   near-elastic stone collisions with spin transfer, sweeping that
   lowers friction and straightens the line. Physics runs on the
   sheet plane (x right, y down-sheet in "sheet units"); the 3D
   scene maps sheet units to metres.                          */
const SHEET = { left:52, right:428, top:20, bottom:740 };
const HOUSE = { x:240, y:152, r:94 };
const HOUSE_NEAR_Y = 608;                       // second house at the delivery end
const STONE_R = 13.5;
const HACK = { x:240, y:676 };
const HOG_FAR = 292, HOG_NEAR = 588, BACK_LINE = 52;
const FRICTION = 46, SWEEP_FRICTION = 33, CURL_K = 5.6, RESTITUTION = 0.93;
const STONES_PER_END = 8, ENDS = 10;
const TEAMS = [
  { name:'Red',  color:0xe8404f, css:'#ff8a94' },
  { name:'Blue', color:0x2f7fe0, css:'#8fc2ff' }
];
const DIFF = [
  { aimNoise:26, powerNoise:.085, smart:.35 },
  { aimNoise:15, powerNoise:.05,  smart:.7  },
  { aimNoise:7,  powerNoise:.026, smart:1   }
];
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const dist = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const speed = s=>Math.hypot(s.vx,s.vy);
function gauss(){ let u=0,v=0; while(!u)u=Math.random(); while(!v)v=Math.random();
  return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); }

/* sheet units -> world metres */
const S = 1/28;
const wx = x => (x-240)*S;
const wz = y => (y-380)*S;          // far house at z=-8.1, hack at z=+10.6

/* ---------- state ---------- */
let mode = 'ai';                    // ai | 2p | practice
let stones = [], end = 1, hammer = 1, thrown = [0,0];
let scores = [Array(ENDS).fill(null), Array(ENDS).fill(null)];
let phase = 'menu';                 // menu | aim | moving | aiWait | endOver | gameOver
let lastThrower = -1, shotTouched = false;
let sweeping = false, aiSweeping = false, aiTargetY = HOUSE.y;
let undoStack = [];
let view = 'angle';                 // angle | top | follow
let bannerTimer = 0;

function banner(msg, ms=2200){
  const b=$('banner'); b.textContent=msg; b.classList.add('show');
  clearTimeout(bannerTimer); bannerTimer=setTimeout(()=>b.classList.remove('show'),ms);
}
function setHint(t){ $('hint').textContent=t; }
function humanControls(team){
  if(mode==='practice') return team===0;
  if(mode==='2p') return true;
  return team===0;
}
function teamLabel(team){
  if(mode==='practice') return 'Practice';
  if(mode==='2p') return TEAMS[team].name+' team';
  return team===0 ? 'You (Red)' : 'AI (Blue)';
}

/* ---------- audio: slide noise, clacks, prompts ---------- */
let soundOn=false, audioCtx=null, slideGain=null, slideFilter=null;
function ensureAudio(){
  if(audioCtx) return;
  try{
    audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    const len=audioCtx.sampleRate*2, buf=audioCtx.createBuffer(1,len,audioCtx.sampleRate);
    const d=buf.getChannelData(0); let last=0;
    for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+.02*w)/1.02; d[i]=last*3.2; }
    const src=audioCtx.createBufferSource(); src.buffer=buf; src.loop=true;
    slideFilter=audioCtx.createBiquadFilter(); slideFilter.type='bandpass'; slideFilter.frequency.value=900; slideFilter.Q.value=.7;
    slideGain=audioCtx.createGain(); slideGain.gain.value=0;
    src.connect(slideFilter).connect(slideGain).connect(audioCtx.destination); src.start();
  }catch(e){}
}
function beep(freq,dur,type='sine',gain=.12){
  if(!soundOn) return; ensureAudio(); if(!audioCtx) return;
  const o=audioCtx.createOscillator(), g=audioCtx.createGain();
  o.type=type; o.frequency.value=freq;
  g.gain.setValueAtTime(gain,audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+dur);
  o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime+dur);
}
const clack=v=>beep(1300+Math.random()*700,.07,'triangle',clamp(v/800,.02,.25));
function updateSlideSound(){
  if(!audioCtx||!slideGain) return;
  let sp=0; for(const s of stones) if(!s.dead) sp=Math.max(sp,speed(s));
  const target=(soundOn&&phase==='moving')?clamp(sp/2600,0,.16):0;
  slideGain.gain.setTargetAtTime(target,audioCtx.currentTime,.08);
  slideFilter.frequency.setTargetAtTime(500+sp*2.2,audioCtx.currentTime,.1);
}

/* ================= Three.js scene ================= */
const stage=$('stage');
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputEncoding=THREE.sRGBEncoding;
stage.insertBefore(renderer.domElement, stage.firstChild);
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x0a1830);
scene.fog=new THREE.Fog(0x0a1830,34,78);
const camera=new THREE.PerspectiveCamera(46,640/720,.1,160);
camera.position.set(0,13,24);

scene.add(new THREE.HemisphereLight(0xd8ecff,0x1a2c48,.58));
const keyLight=new THREE.SpotLight(0xffffff,.98,70,.62,.45,1);
keyLight.position.set(0,22,2); keyLight.castShadow=true;
keyLight.shadow.mapSize.set(2048,2048);
keyLight.shadow.camera.near=6; keyLight.shadow.camera.far=55;
scene.add(keyLight); scene.add(keyLight.target);
for(const [x,z] of [[-11,-10],[11,-10],[-11,12],[11,12]]){
  const p=new THREE.PointLight(0xbfe0ff,.5,42); p.position.set(x,13,z); scene.add(p);
}

/* ---- ice texture: pebble grain, both houses, all lines ---- */
function makeIceTexture(){
  const c=document.createElement('canvas'); c.width=1024; c.height=2048;
  const g=c.getContext('2d');
  const grad=g.createLinearGradient(0,0,0,2048);
  grad.addColorStop(0,'#dceefb'); grad.addColorStop(.5,'#c4dff5'); grad.addColorStop(1,'#d6eaf9');
  g.fillStyle=grad; g.fillRect(0,0,1024,2048);
  for(let i=0;i<26000;i++){                       // pebble
    g.fillStyle=`rgba(${90+Math.random()*60|0},${140+Math.random()*50|0},200,${Math.random()*.14+.03})`;
    g.beginPath(); g.arc(Math.random()*1024,Math.random()*2048,Math.random()*1.7+.4,0,6.29); g.fill();
  }
  for(let i=0;i<260;i++){                         // skate scratches
    g.strokeStyle=`rgba(255,255,255,${Math.random()*.25})`; g.lineWidth=1;
    const x=Math.random()*1024,y=Math.random()*2048,a=Math.random()*6.28,l=20+Math.random()*90;
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l); g.stroke();
  }
  const px=x=>(x-SHEET.left)/(SHEET.right-SHEET.left)*1024;
  const py=y=>(y-SHEET.top)/(SHEET.bottom-SHEET.top)*2048;
  const pr=r=>r/(SHEET.right-SHEET.left)*1024;
  function house(cy){
    const cols=['#2f7fe0','#ffffff','#e8404f','#ffffff'];
    [94,63,32,11].forEach((r,i)=>{ g.fillStyle=cols[i];
      g.beginPath(); g.arc(px(240),py(cy),pr(r),0,6.29); g.fill(); });
    g.strokeStyle='rgba(20,50,90,.4)'; g.lineWidth=2;
    [94,63,32].forEach(r=>{ g.beginPath(); g.arc(px(240),py(cy),pr(r),0,6.29); g.stroke(); });
  }
  house(HOUSE.y); house(HOUSE_NEAR_Y);
  g.strokeStyle='rgba(20,50,90,.55)'; g.lineWidth=3;
  const line=(x1,y1,x2,y2)=>{g.beginPath();g.moveTo(px(x1),py(y1));g.lineTo(px(x2),py(y2));g.stroke();};
  line(SHEET.left,HOUSE.y,SHEET.right,HOUSE.y);
  line(SHEET.left,HOUSE_NEAR_Y,SHEET.right,HOUSE_NEAR_Y);
  line(240,SHEET.top,240,SHEET.bottom);
  g.strokeStyle='#e8404f'; g.lineWidth=7;
  line(SHEET.left,HOG_FAR,SHEET.right,HOG_FAR);
  line(SHEET.left,HOG_NEAR,SHEET.right,HOG_NEAR);
  g.strokeStyle='rgba(20,50,90,.85)'; g.lineWidth=4;
  line(SHEET.left,BACK_LINE,SHEET.right,BACK_LINE);
  line(SHEET.left,SHEET.bottom-(BACK_LINE-SHEET.top),SHEET.right,SHEET.bottom-(BACK_LINE-SHEET.top));
  g.fillStyle='rgba(20,50,90,.65)'; g.font='bold 26px system-ui'; g.textAlign='left';
  g.fillText('HOG LINE',px(SHEET.left)+14,py(HOG_FAR)-10);
  g.fillText('BACK LINE',px(SHEET.left)+14,py(BACK_LINE)-10);
  const tex=new THREE.CanvasTexture(c);
  tex.encoding=THREE.sRGBEncoding; tex.anisotropy=8;
  return tex;
}
const iceW=(SHEET.right-SHEET.left)*S, iceL=(SHEET.bottom-SHEET.top)*S;
const ice=new THREE.Mesh(
  new THREE.PlaneGeometry(iceW,iceL),
  new THREE.MeshPhysicalMaterial({map:makeIceTexture(),roughness:.14,metalness:0,
    clearcoat:.85,clearcoatRoughness:.18})
);
ice.rotation.x=-Math.PI/2; ice.position.set(0,0,wz((SHEET.top+SHEET.bottom)/2));
ice.receiveShadow=true; scene.add(ice);

/* ---- arena: floor, boards, ad panels, stands, light rigs ---- */
const floor=new THREE.Mesh(new THREE.PlaneGeometry(90,110),
  new THREE.MeshStandardMaterial({color:0x10233f,roughness:.9}));
floor.rotation.x=-Math.PI/2; floor.position.y=-.06; floor.receiveShadow=true; scene.add(floor);
function adTexture(text,bg,fg){
  const c=document.createElement('canvas'); c.width=512; c.height=64;
  const g=c.getContext('2d'); g.fillStyle=bg; g.fillRect(0,0,512,64);
  g.fillStyle=fg; g.font='bold 34px system-ui'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText(text,256,34);
  const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; return t;
}
const adMats=[['CURLING CHAMPIONSHIP','#123a6e','#bfe6ff'],['🥌 GRANITE & ICE','#e8404f','#ffffff'],
  ['SWEEP! SWEEP!','#0e5c34','#d8ffe9'],['10-END DUEL','#2f7fe0','#ffffff']]
  .map(([t,bg,fg])=>new THREE.MeshStandardMaterial({map:adTexture(t,bg,fg),roughness:.6}));
for(let side=-1;side<=1;side+=2){
  for(let i=0;i<6;i++){
    const board=new THREE.Mesh(new THREE.BoxGeometry(.18,.85,4.4),adMats[i%4]);
    board.position.set(side*(iceW/2+.55),.42,-11+i*4.45);
    board.castShadow=true; board.receiveShadow=true; scene.add(board);
  }
}
for(let i=0;i<3;i++){
  const board=new THREE.Mesh(new THREE.BoxGeometry(4.6,.85,.18),adMats[(i+1)%4]);
  board.position.set(-4.7+i*4.7,.42,wz(SHEET.top)-1.1);
  board.castShadow=true; scene.add(board);
}
/* tiered stands with a speckled crowd */
function crowdTexture(){
  const c=document.createElement('canvas'); c.width=512; c.height=128;
  const g=c.getContext('2d'); g.fillStyle='#16283f'; g.fillRect(0,0,512,128);
  const cols=['#8a6a52','#6e5138','#4c3a2a','#93a7bd','#7d3a42','#33597f','#8a7434','#2f5c46','#5b6b7d'];
  for(let i=0;i<1100;i++){ g.fillStyle=cols[Math.random()*cols.length|0];
    g.beginPath(); g.arc(Math.random()*512,Math.random()*128,2.6,0,6.29); g.fill(); }
  const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; return t;
}
const crowdMat=new THREE.MeshStandardMaterial({map:crowdTexture(),roughness:1});
for(let side=-1;side<=1;side+=2) for(let tier=0;tier<4;tier++){
  const stand=new THREE.Mesh(new THREE.BoxGeometry(2.2,1.1,34),crowdMat);
  stand.position.set(side*(12.5+tier*2.1),1.2+tier*1.15,0); scene.add(stand);
}
for(let tier=0;tier<4;tier++){
  const stand=new THREE.Mesh(new THREE.BoxGeometry(30,1.1,2.2),crowdMat);
  stand.position.set(0,1.2+tier*1.15,-19-tier*2.1); scene.add(stand);
}
/* overhead light rigs */
const rigMat=new THREE.MeshStandardMaterial({color:0x22344f,roughness:.5,metalness:.6});
const lampMat=new THREE.MeshBasicMaterial({color:0xf4fbff});
const lightRigs=new THREE.Group(); scene.add(lightRigs);
for(const z of [-10,0,10]){
  const bar=new THREE.Mesh(new THREE.BoxGeometry(13,.22,.5),rigMat);
  bar.position.set(0,15.5,z); lightRigs.add(bar);
  for(let i=-2;i<=2;i++){
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(1.5,.14,.42),lampMat);
    lamp.position.set(i*2.7,15.35,z); lightRigs.add(lamp);
  }
}
/* hack footholds */
const hackMat=new THREE.MeshStandardMaterial({color:0x33475f,roughness:.6,metalness:.4});
for(const dx of [-.34,.34]){
  const h=new THREE.Mesh(new THREE.BoxGeometry(.5,.09,.22),hackMat);
  h.position.set(wx(HACK.x)+dx,.045,wz(HACK.y)+.55); h.castShadow=true; scene.add(h);
}

/* ---- granite stones with metal handles ---- */
function graniteTexture(){
  const c=document.createElement('canvas'); c.width=c.height=256;
  const g=c.getContext('2d'); g.fillStyle='#9aa3ad'; g.fillRect(0,0,256,256);
  const cols=['#6e7780','#c3ccd6','#7d8791','#e8edf2','#565f68'];
  for(let i=0;i<9000;i++){ g.fillStyle=cols[Math.random()*cols.length|0];
    g.fillRect(Math.random()*256,Math.random()*256,1.8,1.8); }
  const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; return t;
}
const graniteMat=new THREE.MeshStandardMaterial({map:graniteTexture(),roughness:.38,metalness:.08});
const steelMat=new THREE.MeshStandardMaterial({color:0xd7dee8,roughness:.22,metalness:.95});
const stoneProfile=[[0,0],[.30,0],[.42,.05],[.475,.16],[.475,.30],[.42,.40],[.30,.46],[0,.47]]
  .map(([x,y])=>new THREE.Vector2(x,y));
const stoneGeo=new THREE.LatheGeometry(stoneProfile,40);
function makeStoneMesh(team){
  const grp=new THREE.Group();
  const body=new THREE.Mesh(stoneGeo,graniteMat);
  body.castShadow=true; body.receiveShadow=true; grp.add(body);
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(.30,.34,.07,36),
    new THREE.MeshStandardMaterial({color:TEAMS[team].color,roughness:.35,metalness:.15}));
  cap.position.y=.47; cap.castShadow=true; grp.add(cap);
  for(const dx of [-.20,.20]){                       // handle posts
    const post=new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,.17,12),steelMat);
    post.position.set(dx,.58,0); post.castShadow=true; grp.add(post);
  }
  const grip=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.52,14),
    new THREE.MeshStandardMaterial({color:TEAMS[team].color,roughness:.3,metalness:.3}));
  grip.rotation.z=Math.PI/2; grip.position.y=.68; grip.castShadow=true; grp.add(grip);
  const bolt=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.05,16),steelMat);
  bolt.position.y=.52; grp.add(bolt);
  return grp;
}
const ghostMesh=makeStoneMesh(0);
ghostMesh.traverse(o=>{ if(o.material){ o.material=o.material.clone();
  o.material.transparent=true; o.material.opacity=.55; o.castShadow=false; }});
scene.add(ghostMesh);

/* aim preview: dotted path + stop ring */
const aimDots=[];
const dotGeo=new THREE.SphereGeometry(.09,10,8);
const dotMat=new THREE.MeshBasicMaterial({color:0x1450a0});
for(let i=0;i<46;i++){ const d=new THREE.Mesh(dotGeo,dotMat); d.visible=false; scene.add(d); aimDots.push(d); }
const stopRing=new THREE.Mesh(new THREE.RingGeometry(STONE_R*S-.05,STONE_R*S+.02,40),
  new THREE.MeshBasicMaterial({color:0xe8404f,side:THREE.DoubleSide,transparent:true,opacity:.9}));
stopRing.rotation.x=-Math.PI/2; stopRing.position.y=.02; stopRing.visible=false; scene.add(stopRing);
const shotRing=new THREE.Mesh(new THREE.RingGeometry(STONE_R*S+.08,STONE_R*S+.17,40),
  new THREE.MeshBasicMaterial({color:0xffc94d,side:THREE.DoubleSide,transparent:true,opacity:.95}));
shotRing.rotation.x=-Math.PI/2; shotRing.position.y=.02; shotRing.visible=false; scene.add(shotRing);

/* brooms shown while sweeping */
function makeBroom(){
  const grp=new THREE.Group();
  const head=new THREE.Mesh(new THREE.BoxGeometry(.62,.09,.2),
    new THREE.MeshStandardMaterial({color:0x37d67a,roughness:.6}));
  head.position.y=.1; head.castShadow=true; grp.add(head);
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,1.5,10),
    new THREE.MeshStandardMaterial({color:0x9a6a35,roughness:.7}));
  shaft.position.set(0,.72,.34); shaft.rotation.x=.72; shaft.castShadow=true; grp.add(shaft);
  grp.visible=false; scene.add(grp); return grp;
}
const brooms=[makeBroom(),makeBroom()];

/* particles: ice spray + collision sparks */
const PMAX=700;
const pGeo=new THREE.BufferGeometry();
const pPos=new Float32Array(PMAX*3), pCol=new Float32Array(PMAX*3);
pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));
pGeo.setAttribute('color',new THREE.BufferAttribute(pCol,3));
const points=new THREE.Points(pGeo,new THREE.PointsMaterial({size:.09,vertexColors:true,transparent:true,opacity:.95}));
points.frustumCulled=false; scene.add(points);
let particles=[];
function spawnParticles(x,y,n,spread,up,color){
  const col=new THREE.Color(color);
  for(let i=0;i<n && particles.length<PMAX;i++){
    particles.push({x:wx(x),y:.06,z:wz(y),
      vx:(Math.random()-.5)*spread, vy:Math.random()*up+.4, vz:(Math.random()-.5)*spread,
      life:.4+Math.random()*.35, r:col.r,g:col.g,b:col.b});
  }
}
function updateParticles(dt){
  particles=particles.filter(p=>(p.life-=dt)>0);
  particles.forEach((p,i)=>{
    p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; p.vy-=5.5*dt;
    if(p.y<.02){p.y=.02;p.vy=0;}
    pPos.set([p.x,p.y,p.z],i*3); pCol.set([p.r,p.g,p.b],i*3);
  });
  pGeo.setDrawRange(0,particles.length);
  pGeo.attributes.position.needsUpdate=true;
  pGeo.attributes.color.needsUpdate=true;
}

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

/* ================= match flow ================= */
function clearStoneMeshes(){
  for(const s of stones) if(s.mesh) scene.remove(s.mesh);
  stones=[];
}
function addStone(team,x,y,vx=0,vy=0,spin=0){
  const s={team,x,y,vx,vy,spin,angle:Math.random()*6.28,dead:false,mesh:makeStoneMesh(team)};
  scene.add(s.mesh); stones.push(s); return s;
}
function startMatch(){
  scores=[Array(ENDS).fill(null),Array(ENDS).fill(null)];
  end=1; hammer=1; undoStack=[];
  $('menu').style.display='none';
  startEnd();
  banner(mode==='practice'?'Practice ice — throw, undo, experiment 🎯'
        :mode==='2p'?'End 1 — Red throws first. Good curling! 🥌'
        :'End 1 — you throw first. Good curling! 🥌');
  beep(660,.18,'sine',.1); setTimeout(()=>beep(880,.22,'sine',.1),160);
}
function startEnd(){
  clearStoneMeshes(); thrown=[0,0]; particles=[]; undoStack=[];
  phase='aim'; updatePanel(); maybeAI();
}
function currentThrower(){
  if(mode==='practice') return thrown[0]<STONES_PER_END?0:-1;
  const total=thrown[0]+thrown[1];
  if(total>=STONES_PER_END*2) return -1;
  return total%2===0?1-hammer:hammer;
}
function snapshot(){
  return JSON.stringify({thrown,stones:stones.map(s=>({team:s.team,x:s.x,y:s.y,spin:s.spin,angle:s.angle,dead:s.dead}))});
}
function restore(snap){
  const data=JSON.parse(snap);
  clearStoneMeshes(); thrown=data.thrown;
  for(const s of data.stones){ const ns=addStone(s.team,s.x,s.y,0,0,s.spin); ns.angle=s.angle; ns.dead=s.dead; }
  phase='aim'; updatePanel();
}
function throwStone(team,vx,vy,spin){
  if(mode==='practice'&&team===0) undoStack.push(snapshot());
  addStone(team,HACK.x,HACK.y,vx,vy,spin);
  thrown[team]++; lastThrower=team; shotTouched=false;
  phase='moving'; beep(300,.12,'sine',.06); updatePanel();
}
function maybeAI(){
  const t=currentThrower();
  if(mode==='ai'&&t===1&&phase==='aim'){
    phase='aiWait'; updatePanel();
    setTimeout(()=>{ if(phase==='aiWait') aiThrow(); },950+Math.random()*650);
  } else updatePanel();
}
function settleShot(){
  const s=stones[stones.length-1];
  if(s&&!s.dead&&!shotTouched&&s.y-STONE_R>HOG_FAR){
    s.dead=true; banner('Short of the hog line — stone removed');
  }
  aiSweeping=false; sweeping=false; $('sweepBtn').classList.remove('active');
  if(mode==='practice'){
    phase='aim';
    if(thrown[0]>=STONES_PER_END) banner('Sheet full — Undo a throw or Restart to clear',3200);
    updatePanel(); return;
  }
  if(thrown[0]+thrown[1]>=STONES_PER_END*2) endFinished();
  else { phase='aim'; maybeAI(); }
  updatePanel();
}
function endFinished(){
  const live=stones.filter(s=>!s.dead&&dist(s,HOUSE)<=HOUSE.r+STONE_R);
  let scorer=-1,pts=0;
  if(live.length){
    const sorted=[...live].sort((a,b)=>dist(a,HOUSE)-dist(b,HOUSE));
    scorer=sorted[0].team;
    const oppBest=Math.min(...live.filter(s=>s.team!==scorer).map(s=>dist(s,HOUSE)),1e9);
    pts=sorted.filter(s=>s.team===scorer&&dist(s,HOUSE)<oppBest).length;
  }
  scores[0][end-1]=scorer===0?pts:0;
  scores[1][end-1]=scorer===1?pts:0;
  if(scorer>=0) hammer=1-scorer;
  const total=[0,1].map(t=>scores[t].reduce((a,v)=>a+(v||0),0));
  if(end>=ENDS){
    phase='gameOver';
    const winner=total[0]===total[1]?null:(total[0]>total[1]?0:1);
    const msg=winner===null?`🤝 Dead heat ${total[0]}–${total[1]}!`
      :mode==='ai'?(winner===0?`🏆 You win ${total[0]}–${total[1]}! Champion!`:`AI wins ${total[1]}–${total[0]}. Rematch?`)
      :`🏆 ${TEAMS[winner].name} wins ${Math.max(...total)}–${Math.min(...total)}!`;
    banner(msg,7000); setHint(msg+' Press Restart for a new match.');
    beep(660,.3,'sine',.13); setTimeout(()=>beep(winner===1&&mode==='ai'?440:990,.45,'sine',.13),260);
  } else {
    phase='endOver';
    banner(scorer<0?`End ${end}: blank end — no score`
      :`End ${end}: ${teamLabel(scorer)} score${mode==='ai'&&scorer===1?'s':''} ${pts}! (${total[0]}–${total[1]})`,3400);
    beep(scorer===0?880:520,.25,'sine',.1);
    end++; setTimeout(()=>{ if(phase==='endOver') startEnd(); },3600);
  }
  updatePanel();
}

/* ================= AI ================= */
function aiThrow(){
  const diff=DIFF[+$('diff').value];
  const live=stones.filter(s=>!s.dead);
  const mine=live.filter(s=>s.team===1), theirs=live.filter(s=>s.team===0);
  const inHouse=s=>dist(s,HOUSE)<=HOUSE.r+STONE_R;
  const myBest=mine.filter(inHouse).sort((a,b)=>dist(a,HOUSE)-dist(b,HOUSE))[0];
  const theirBest=theirs.filter(inHouse).sort((a,b)=>dist(a,HOUSE)-dist(b,HOUSE))[0];
  const stonesLeft=STONES_PER_END-thrown[1];
  const spin=(Math.random()<.5?-1:1)*(.35+Math.random()*.45);
  let tx=HOUSE.x,ty=HOUSE.y,residual=0,plan='draw to the button';
  const iAmScoring=myBest&&(!theirBest||dist(myBest,HOUSE)<dist(theirBest,HOUSE));
  if(theirBest&&Math.random()<diff.smart+.25){
    tx=theirBest.x; ty=theirBest.y; residual=150+Math.random()*60; plan='takeout!';
  } else if(iAmScoring&&stonesLeft<=3&&Math.random()<diff.smart){
    tx=myBest.x+(Math.random()-.5)*30; ty=HOUSE.y+HOUSE.r+52; plan='guard';
  } else if(myBest&&!theirBest&&Math.random()<diff.smart){
    tx=HOUSE.x+(Math.random()<.5?-34:34); ty=HOUSE.y+(Math.random()-.5)*26; plan='draw for two';
  } else if(theirBest&&!myBest){
    tx=theirBest.x+(Math.random()-.5)*16; ty=theirBest.y-STONE_R*2.1; residual=8; plan='freeze';
  } else {
    tx=HOUSE.x+(Math.random()-.5)*44; ty=HOUSE.y+(Math.random()-.5)*40; plan='draw';
  }
  tx+=gauss()*diff.aimNoise; ty+=gauss()*diff.aimNoise*.8;
  const shot=planShot(tx,ty,spin,residual);
  const err=1+gauss()*diff.powerNoise;
  aiTargetY=ty; aiSweeping=false;
  banner(`AI plays: ${plan}`,1600);
  throwStone(1,shot.vx*err,shot.vy*err,spin);
}

/* ================= input ================= */
const dirEl=$('dir'), powerEl=$('power'), spinEl=$('spin');
function aimVelocity(){
  const a=+$('dir').value*Math.PI/180;
  const v=70+(+$('power').value)/100*450;
  return {vx:Math.sin(a)*v, vy:-Math.cos(a)*v, v};
}
function syncControls(){
  const d=+$('dir').value, p=+$('power').value, s=+$('spin').value;
  $('dirVal').textContent=(d>0?'+':'')+d.toFixed(1)+'° '+(d>0.05?'(right)':d<-0.05?'(left)':'');
  $('powerVal').textContent=Math.round(p)+'%';
  $('powerFill').style.width=p+'%';
  $('spinVal').textContent=s===0?'straight':(s>0?'R':'L')+Math.abs(s)+(s>0?' CW':' CCW');
}
[dirEl,powerEl,spinEl].forEach(el=>el.addEventListener('input',syncControls));
$('spinCW').addEventListener('click',()=>{ spinEl.value=clamp(Math.abs(+spinEl.value)||40,0,100); syncControls(); });
$('spinCCW').addEventListener('click',()=>{ spinEl.value=-clamp(Math.abs(+spinEl.value)||40,0,100); syncControls(); });
function humanThrow(){
  const t=currentThrower();
  if(phase!=='aim'||t<0||!humanControls(t)) return;
  const a=aimVelocity();
  throwStone(t,a.vx,a.vy,+$('spin').value/100);
}
$('launchBtn').addEventListener('click',humanThrow);
$('undoBtn').addEventListener('click',()=>{
  if(mode==='practice'&&phase==='aim'&&undoStack.length){ restore(undoStack.pop()); banner('Undone ↩'); }
});
const sweepBtn=$('sweepBtn');
function setSweep(on){
  sweeping=on&&phase==='moving'&&lastThrower>=0&&humanControls(lastThrower);
  sweepBtn.classList.toggle('active',sweeping);
}
sweepBtn.addEventListener('pointerdown',e=>{e.preventDefault();setSweep(true);});
['pointerup','pointerleave','pointercancel'].forEach(ev=>sweepBtn.addEventListener(ev,()=>setSweep(false)));
/* drag on the ice: sideways = direction, vertical = power; hold while sliding = sweep */
let dragAim=null;
renderer.domElement.addEventListener('pointerdown',e=>{
  renderer.domElement.setPointerCapture(e.pointerId);
  if(phase==='moving') setSweep(true);
  else if(phase==='aim'&&humanControls(currentThrower()))
    dragAim={x:e.clientX,y:e.clientY,dir:+dirEl.value,power:+powerEl.value};
});
renderer.domElement.addEventListener('pointermove',e=>{
  if(!dragAim) return;
  dirEl.value=clamp(dragAim.dir+(e.clientX-dragAim.x)*.045,-14,14);
  powerEl.value=clamp(dragAim.power-(e.clientY-dragAim.y)*.22,0,100);
  syncControls();
});
['pointerup','pointercancel'].forEach(ev=>renderer.domElement.addEventListener(ev,()=>{
  dragAim=null; setSweep(false);
}));
window.addEventListener('keydown',e=>{
  if(e.code==='Space'){ e.preventDefault(); setSweep(true); }
  else if(e.key==='Enter'){ humanThrow(); }
  else if(e.key==='a'||e.key==='A'||e.key==='ArrowLeft'){ dirEl.value=clamp(+dirEl.value-.4,-14,14); syncControls(); }
  else if(e.key==='d'||e.key==='D'||e.key==='ArrowRight'){ dirEl.value=clamp(+dirEl.value+.4,-14,14); syncControls(); }
  else if(e.key==='w'||e.key==='W'||e.key==='ArrowUp'){ powerEl.value=clamp(+powerEl.value+1.5,0,100); syncControls(); }
  else if(e.key==='s'||e.key==='S'||e.key==='ArrowDown'){ powerEl.value=clamp(+powerEl.value-1.5,0,100); syncControls(); }
  else if(e.key==='q'||e.key==='Q'){ spinEl.value=clamp(+spinEl.value-10,-100,100); syncControls(); }
  else if(e.key==='e'||e.key==='E'){ spinEl.value=clamp(+spinEl.value+10,-100,100); syncControls(); }
  else if((e.key==='u'||e.key==='U')&&mode==='practice'&&phase==='aim'&&undoStack.length){
    restore(undoStack.pop()); banner('Undone ↩');
  }
});
window.addEventListener('keyup',e=>{ if(e.code==='Space') setSweep(false); });
document.querySelectorAll('#modeRow button').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('#modeRow button').forEach(x=>x.classList.remove('sel'));
  b.classList.add('sel'); mode=b.dataset.mode;
}));
$('startBtn').addEventListener('click',()=>{ $('diff').value=$('diffMenu').value; startMatch(); });
$('restartBtn').addEventListener('click',startMatch);
document.querySelectorAll('.viewBtn').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.viewBtn').forEach(x=>x.classList.remove('sel'));
  b.classList.add('sel'); view=b.dataset.view;
}));
$('soundBtn').addEventListener('click',()=>{
  soundOn=!soundOn; $('soundBtn').textContent=soundOn?'🔊 Sound':'🔇 Sound';
  if(soundOn){ ensureAudio(); beep(880,.15); }
});
syncControls();

/* ================= panel / scoreboard ================= */
function updatePanel(){
  const t=currentThrower();
  const total=[0,1].map(x=>scores[x].reduce((a,v)=>a+(v||0),0));
  if(phase==='menu') $('turnLine').textContent='Welcome to the arena';
  else if(mode==='practice') $('turnLine').textContent=`🎯 Practice · stone ${Math.min(thrown[0]+1,8)} of 8`;
  else if(phase==='gameOver') $('turnLine').textContent=`Final: ${total[0]} – ${total[1]}`;
  else if(phase==='endOver') $('turnLine').textContent=`End ${Math.min(end,ENDS)} coming up…`;
  else $('turnLine').innerHTML=
    `End ${end} · ${t===0?'🔴':'🔵'} ${teamLabel(t)} to throw${hammer===t&&mode!=='practice'?' <span class="hammer">🔨 hammer</span>':''}`;
  if(phase==='aim'&&t>=0&&humanControls(t))
    setHint(mode==='practice'
      ? 'Experiment freely — Undo takes back your last throw.'
      : 'Set direction, power and spin, watch the dotted preview, then press THROW (Enter).');
  if(phase==='aiWait') setHint('AI is reading the ice…');
  if(phase==='aim'&&t>=0&&!humanControls(t)) setHint('AI to throw — watch how it plays the end.');
  if(phase==='moving') setHint(lastThrower>=0&&humanControls(lastThrower)
    ? 'Sweep! Hold SPACE / the button / the ice to carry it farther and straighter.'
    : 'Stone sliding…');
  $('launchBtn').disabled=!(phase==='aim'&&t>=0&&humanControls(t));
  $('launchBtn').textContent=t===1&&mode==='2p'?'🥌 THROW (Blue)':'🥌 THROW';
  $('undoBtn').disabled=!(mode==='practice'&&phase==='aim'&&undoStack.length);
  sweepBtn.disabled=!(phase==='moving'&&lastThrower>=0&&humanControls(lastThrower));
  for(const team of [0,1]){
    const el=$(team===0?'redDots':'blueDots'); el.innerHTML='';
    const used=mode==='practice'&&team===1?STONES_PER_END:thrown[team];
    for(let i=0;i<STONES_PER_END;i++){
      const d=document.createElement('span');
      d.className='dot '+(team===0?'red':'blue')+(i<used?' used':'');
      el.appendChild(d);
    }
  }
  let html='<table><tr><th></th>';
  for(let i=1;i<=ENDS;i++) html+=`<th>${i}</th>`;
  html+='<th>Total</th></tr>';
  for(const team of [0,1]){
    const label=mode==='practice'?(team===0?'🎯 You':'—')
      :mode==='2p'?`${team===0?'🔴 Red':'🔵 Blue'}`
      :(team===0?'🔴 You':'🔵 AI');
    html+=`<tr><td class="team" style="color:${TEAMS[team].css}">${label}${hammer===team&&mode!=='practice'?' <span class="hammer">🔨</span>':''}</td>`;
    for(let i=0;i<ENDS;i++){
      const v=scores[team][i];
      html+=`<td class="${i===end-1&&phase!=='gameOver'&&phase!=='menu'?'now':''}">${v===null?'·':v}</td>`;
    }
    html+=`<td class="total">${total[team]}</td></tr>`;
  }
  $('board').innerHTML=html+'</table>';
}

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
