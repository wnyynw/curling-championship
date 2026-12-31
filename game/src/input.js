/* input.js — direction/power/spin controls, throw and sweep input, keyboard and drag aiming. */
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

