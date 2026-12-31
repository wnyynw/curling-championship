/* ui.js — turn banner, stones remaining and the 10-end scoreboard. */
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

