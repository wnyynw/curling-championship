/* scene.js — Three.js arena: ice, houses, boards, stands, lights, granite stones, brooms, particles. */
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
/* slide trail: a fading ribbon of ice dust behind every moving stone,
   denser and brighter where the sweepers are brushing */
const TMAX=900;
const tGeo=new THREE.BufferGeometry();
const tPos=new Float32Array(TMAX*3), tCol=new Float32Array(TMAX*3);
tGeo.setAttribute('position',new THREE.BufferAttribute(tPos,3));
tGeo.setAttribute('color',new THREE.BufferAttribute(tCol,3));
const trailPoints=new THREE.Points(tGeo,new THREE.PointsMaterial({size:.23,vertexColors:true,transparent:true,opacity:.95}));
trailPoints.frustumCulled=false; scene.add(trailPoints);
let trail=[];
function spawnTrail(x,y,team,brushed,lifeScale=1){
  if(trail.length>=TMAX) trail.shift();
  const c=new THREE.Color(TEAMS[team].color);
  if(brushed) c.lerp(new THREE.Color(0xffffff),.45);   // brushed ice dust, tinted by the stone
  trail.push({x:wx(x)+(Math.random()-.5)*.3, z:wz(y)+(Math.random()-.5)*.3,
              life:(brushed?1.9:1.3)*lifeScale, r:c.r,g:c.g,b:c.b});
}
function updateTrail(dt){
  trail=trail.filter(p=>(p.life-=dt)>0);
  trail.forEach((p,i)=>{
    const fade=clamp(p.life,0,1);
    tPos.set([p.x,.03,p.z],i*3);
    tCol.set([p.r*fade+.75*(1-fade),p.g*fade+.88*(1-fade),p.b*fade+.97*(1-fade)],i*3);
  });
  tGeo.setDrawRange(0,trail.length);
  tGeo.attributes.position.needsUpdate=true;
  tGeo.attributes.color.needsUpdate=true;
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

