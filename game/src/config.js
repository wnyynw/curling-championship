/* config.js — sheet constants, match state, helpers and sound. */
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

