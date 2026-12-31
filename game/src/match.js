/* match.js — 10-end match flow, scoring, hammer rotation and the tactical AI. */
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

