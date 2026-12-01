// Kinbar coaching rules for the Expo prototype.
//
// Everything between "COPY START" and "COPY END" is copied byte-for-byte from src/index.html
// (the current Lift Log / Kinbar app), one statement per original statement, in this order:
// e1, estSet, unit, tm, lastFor, defRpe, readyToday, readyScore, readyAdj, rpeFor, rpeFactor,
// repsFor, barStep, roundW, bestEst, suggest, isBarbell, GEAR, gear, plateText.
// __tests__/coach.test.js checks that every copied line still exists unchanged in src/index.html
// and that both versions return the same numbers.
//
// Edits, all outside the copied block:
// 1. The HTML app reads two globals, S ({profile, sessions}) and view ({date}). Here they are
//    module variables, set with setContext().
// 2. restFor() and isPR() are new: they wrap logic that is inline in the HTML app's event
//    handlers (rest length after a set, and "estSet > best * 1.005" for PRs).

let S = { profile: {}, sessions: {} };
let view = { date: '' };

export function setContext({ profile, sessions, date } = {}) {
  S = { profile: profile || {}, sessions: sessions || {} };
  view = { date: date || '' };
}

/* ---------- COPY START (verbatim from src/index.html) ---------- */
const e1=(w,r,rpe)=>w*(1+(r+10-(rpe||10))/30);
const estSet=x=>e1(+x.w||0,+x.r||0,+x.e||+x.t||10);
const unit=()=>(S.profile&&S.profile.unit)||'lb';
const tm=()=>Object.assign({rest:90,main:180,auto:true,sound:true,adapt:true},(S.profile&&S.profile.timer)||{});
function lastFor(name,exceptId,beforeDate){
  let best=null;
  for(const [id,d] of Object.entries(S.sessions)){if(id===exceptId||!d.ex||!d.ex[name]||!d.ex[name].length)continue;if(beforeDate&&d.date>beforeDate)continue;if(!best||d.date>best.date||(d.date===best.date&&(d.updated||0)>(best.updated||0)))best=d}
  return best?{date:best.date,sets:best.ex[name]}:null;
}
const defRpe=()=>(S.profile&&S.profile.rpeDef)||8;
const readyToday=()=>{const r=S.profile&&S.profile.ready;return r&&r.date===view.date?r:null};
const readyScore=r=>r?(r.sl+r.so+r.en)/3:null;
function readyAdj(){const v=readyScore(readyToday());if(v==null)return 0;return v<=2?-1:v<=3?-0.5:0}
const rpeFor=x=>Math.max(5,Math.min(10,(x.rpe||defRpe())+(x.test?0:readyAdj())));
const rpeFactor=e=>e>=9.5?1.5:e>=9?1.25:e<=7?0.75:1;
const repsFor=(x,k)=>{const m=String(x.reps).match(/\d+/g);if(!m)return 0;return String(x.reps).includes(',')?+(m[k]!=null?m[k]:m[m.length-1]):+m[0]};
const barStep=()=>{const pl=(gear().plates||[]).map(Number).filter(v=>v>0);return pl.length?2*Math.min(...pl):(unit()==='kg'?2.5:5)};
const roundW=(w,name)=>{if(name&&isBarbell(name)){const g=gear(),b=+g.bar||0,st=barStep();return Math.max(0,+(b+Math.round((w-b)/st)*st).toFixed(2))}const inc=unit()==='kg'?2.5:5;return Math.max(0,Math.round(w/inc)*inc)};
function bestEst(sets){let b=0;for(const x of sets||[]){if(+x.w>0&&+x.r>0)b=Math.max(b,estSet(x))}return b}
function suggest(x,todaySets,last){
  if(!repsFor(x,0))return null;let est=bestEst(todaySets),src='today';
  if(!est&&last){est=bestEst(last.sets);src='last'}
  if(!est)return null;
  return {est,src,w:k=>{const r=repsFor(x,k);return r?roundW(est/(1+(r+10-rpeFor(x))/30),x.n):''}};
}
const isBarbell=n=>/bench press|squat|deadlift|overhead press|barbell|pendlay|rack pull|close-grip bench|good morning|floor press|hip thrust/i.test(n)&&!/\bDB\b|dumbbell|goblet|bulgarian|split|hack|sissy|spanish|machine|smith|landmine|trap-bar|leg press/i.test(n);
const GEAR={lb:{bar:45,plates:[45,35,25,10,5,2.5]},kg:{bar:20,plates:[25,20,15,10,5,2.5,1.25]}};
const gear=()=>{const d=GEAR[unit()],c=((S.profile&&S.profile.gear)||{})[unit()]||{},b=+c.bar;
  const pl=Array.isArray(c.plates)?c.plates.map(Number).filter(v=>Number.isFinite(v)&&v>0):[];
  return {bar:Number.isFinite(b)&&b>0?b:d.bar,plates:pl.length?pl:d.plates.slice()}};
function plateText(W){
  const g=gear();W=+W;if(!(W>0))return '';
  if(W<g.bar)return `Lighter than the ${g.bar} ${unit()} bar`;
  let per=(W-g.bar)/2;if(per<1e-9)return 'Just the bar';
  const out=[];for(const p of [...g.plates].sort((a,b)=>b-a)){if(!(p>0))continue;while(per>=p-1e-9&&out.length<200){out.push(p);per-=p}}
  return `${out.length?out.join(' + '):'Nothing'} per side${per>0.01?` (${+(per*2).toFixed(2)} ${unit()} short: closest you can load)`:''}`;
}
/* ---------- COPY END ---------- */

// Rest after a set, same rule as the HTML app's change handler:
// main lift (first exercise) uses tm().main, others tm().rest, scaled by rpeFactor when "adapt" is on.
export function restFor(exIndex, rpe) {
  const base = exIndex === 0 ? tm().main : tm().rest;
  const ev = parseFloat(rpe);
  const f = tm().adapt && ev > 0 ? rpeFactor(ev) : 1;
  return {
    sec: Math.round(base * f),
    why: f > 1 ? `longer: RPE ${ev} set` : f < 1 ? `shorter: RPE ${ev} set` : '',
  };
}

// Same PR test as the HTML app's history cards: beats the previous best e1RM by more than 0.5 %.
export function isPR(set, bestBefore) {
  return +set.w > 0 && +set.r > 0 && bestBefore > 0 && estSet(set) > bestBefore * 1.005;
}

export {
  e1, estSet, unit, tm, lastFor, defRpe, readyAdj, rpeFor, rpeFactor, repsFor,
  barStep, roundW, bestEst, suggest, isBarbell, gear, plateText,
};
