/* ============================ Clash logic, optimizer & swap planner ============================ */
import { state, CRIT_DEFS, auOf, planAU } from './state.js?v=6';

// A session "counts" toward your on-campus burden unless it's a lecture and we're ignoring lectures
export const isLec = s => s.type==='Lec/Studio';
export const counts = s => !state.ignoreLec || !isLec(s);

export function weeksIntersect(a,b){ const S=new Set(a); for(const w of b) if(S.has(w)) return true; return false; }
export function sessClash(x,y){
  return x.day===y.day && x.start<y.end && y.start<x.end && weeksIntersect(x.weeks,y.weeks);
}
export function getIndex(code,idxStr){
  const c=state.catalog.get(code); if(!c) return null;
  return c.indexes.find(i=>i.index===idxStr)||null;
}
// sessions currently placed by everyone EXCEPT `exceptCode`
export function placedSessions(exceptCode){
  const out=[];
  for(const p of state.plan){
    if(p.code===exceptCode || !p.chosen) continue;
    const ix=getIndex(p.code,p.chosen); if(!ix) continue;
    for(const s of ix.sessions) out.push({...s, code:p.code, idx:p.chosen});
  }
  return out;
}
// does a candidate index clash with others? returns list of clashing course codes
export function indexClashCodes(code, ix, others){
  const codes=new Set();
  for(const s of ix.sessions) for(const o of others) if(sessClash(s,o)) codes.add(o.code);
  return [...codes];
}
// full current clash report
export function clashReport(){
  const all=[];
  for(const p of state.plan){ if(!p.chosen) continue; const ix=getIndex(p.code,p.chosen); if(!ix) continue;
    for(const s of ix.sessions) all.push({...s,code:p.code,idx:p.chosen}); }
  const conflicts=[];
  for(let i=0;i<all.length;i++) for(let j=i+1;j<all.length;j++){
    if(all[i].code!==all[j].code && sessClash(all[i],all[j]))
      conflicts.push([all[i],all[j]]);
  }
  return conflicts;
}

/* ============================ Optimizer ============================ */
// A counted session violates the user's hard constraints?
function violatesCons(s){
  if(!counts(s)) return false;               // lectures exempt while ignoring lectures
  if(state.cons.freeDays.includes(s.day)) return true;
  if(s.start < state.cons.minStart) return true;
  if(s.end > state.cons.maxEnd) return true;
  return false;
}
export function indexViolatesCons(ix){ return ix.sessions.some(violatesCons); }

function candidatesFor(p){
  const c=state.catalog.get(p.code);
  if(p.locked && p.chosen){ const ix=getIndex(p.code,p.chosen); return ix?[ix]:c.indexes; }
  return c.indexes;
}
// Backtracking search over index choices for a list of plan-like entries.
export function solveFor(entries, maxSolutions, nodeCap=600000){
  const active=entries.filter(p=>p.code && state.catalog.has(p.code)); if(!active.length) return {sols:[],blocked:[]};
  const cols=active.map(p=>({code:p.code, cands:candidatesFor(p).filter(ix=>!indexViolatesCons(ix))}));
  if(cols.some(c=>c.cands.length===0)) return {sols:[], blocked:cols.filter(c=>c.cands.length===0).map(c=>c.code)};
  cols.sort((a,b)=>a.cands.length-b.cands.length); // tightest first
  const sols=[]; let nodes=0;
  const acc=[]; const pick=[];
  function bt(i){
    if(sols.length>=maxSolutions || nodes>nodeCap) return;
    if(i===cols.length){ const m={}; pick.forEach((ix,k)=>m[cols[k].code]=ix.index); sols.push(m); return; }
    for(const ix of cols[i].cands){
      nodes++;
      if(nodes>nodeCap) return;
      let ok=true;
      for(const s of ix.sessions){ for(const a of acc){ if(sessClash(s,a)){ok=false;break;} } if(!ok)break; }
      if(!ok) continue;
      const added=ix.sessions.map(s=>({...s,code:cols[i].code}));
      added.forEach(s=>acc.push(s)); pick.push(ix);
      bt(i+1);
      added.forEach(()=>acc.pop()); pick.pop();
      if(sols.length>=maxSolutions||nodes>nodeCap) return;
    }
  }
  bt(0);
  return {sols, blocked:[]};
}
export function solve(maxSolutions){ return solveFor(state.plan, maxSolutions); }
/* ----- Stacking: same-type classes on as few days as possible, back to back ----- */
export const STACK_TYPES = { stackLab:'Lab', stackTut:'Tut', stackLec:'Lec/Studio' };
// For one session type: the number of days it lands on, and the idle time between
// those classes within a day. Idle time is worked out week by week, so an odd-week
// lab and an even-week lab on the same day are not counted as a gap.
function stackStats(ss, type){
  const byDay={};
  for(const s of ss) if(s.type===type) (byDay[s.day]=byDay[s.day]||[]).push(s);
  let gap=0;
  for(const d in byDay){
    const arr=byDay[d]; if(arr.length<2) continue;
    let tot=0, wks=0;
    for(let w=1; w<=13; w++){
      const inW=arr.filter(s=>s.weeks.includes(w)).sort((a,b)=>a.start-b.start);
      if(!inW.length) continue;
      wks++;
      let lastEnd=inW[0].end;
      for(const s of inW.slice(1)){ if(s.start>lastEnd) tot+=s.start-lastEnd; lastEnd=Math.max(lastEnd,s.end); }
    }
    if(wks) gap+=tot/wks;
  }
  return {days:Object.keys(byDay).length, gap:Math.round(gap)};
}

// `top` adds `pri`: the same stats for just your starred modules, which are ranked first.
export function solStats(m, top=true){
  const ss=[]; for(const code in m){ const ix=getIndex(code,m[code]); if(ix) ss.push(...ix.sessions); }
  const stack={}; for(const t of Object.values(STACK_TYPES)) stack[t]=stackStats(ss,t);
  let pri=null;
  if(top){
    const starred=Object.keys(m).filter(c=>state.starred.includes(c));
    if(starred.length) pri=solStats(Object.fromEntries(starred.map(c=>[c,m[c]])), false);
  }
  const byDay={};
  ss.forEach(s=>{ (byDay[s.day]=byDay[s.day]||[]).push(s); });
  // A day only "counts" if it has at least one non-lecture session (when ignoreLec is on).
  let days=0;
  for(const d in byDay){ if(byDay[d].some(counts)) days++; }
  // Gaps / first / last are measured over counted sessions, so lecture-only days don't add load.
  let gap=0, earliest=1e9, latest=0, contact=0, maxDay=0;
  for(const d in byDay){
    const arr=byDay[d].filter(counts).sort((a,b)=>a.start-b.start);
    if(!arr.length) continue;
    let lastEnd=arr[0].start, dayMin=0; earliest=Math.min(earliest,arr[0].start);
    for(const s of arr){ contact+=s.end-s.start; dayMin+=s.end-s.start; if(s.start>lastEnd) gap+=s.start-lastEnd; lastEnd=Math.max(lastEnd,s.end); latest=Math.max(latest,s.end); }
    maxDay=Math.max(maxDay,dayMin);
  }
  if(earliest===1e9) earliest=0;
  return {days, gap, earliest, latest, contact, maxDay, stack, pri};
}
// Active criteria in priority order
export function activeCriteria(){ return state.criteria.filter(c=>c.enabled); }
// Lower-is-better metric per criterion, bucketed (30-min) so lower-priority criteria can break near-ties.
export function critMetric(st, key){
  const b=v=>Math.round(v/30);
  switch(key){
    case 'days':    return st.days;
    case 'gaps':    return b(st.gap);
    case 'spread':  return b(st.maxDay);              // smaller heaviest-day = more spread out
    case 'estart':  return b(st.earliest);            // earlier start better
    case 'lstart':  return b(1440-st.earliest);       // later start better
    case 'efinish': return b(st.latest);              // earlier finish better
    case 'stackLab': case 'stackTut': case 'stackLec': {
      const t=st.stack[STACK_TYPES[key]];
      return t.days*100 + Math.min(99, b(t.gap));      // fewer days first, then less idle time between them
    }
    default: return 0;
  }
}
// Compare two solutions' stats lexicographically by active criteria; fall back to total gap.
function cmpCrit(sa,sb){
  for(const c of activeCriteria()){
    const va=critMetric(sa,c.key), vb=critMetric(sb,c.key);
    if(va!==vb) return va-vb;
  }
  return 0;
}
// Starred modules are planned first: their own timetable is compared before everything else.
export function cmpStats(sa,sb){
  if(sa.pri && sb.pri){ const c=cmpCrit(sa.pri,sb.pri) || (sa.pri.gap-sb.pri.gap); if(c) return c; }
  return cmpCrit(sa,sb) || (sa.gap-sb.gap) || (sa.days-sb.days);
}
export function cmpSol(a,b){ return cmpStats(solStats(a),solStats(b)); }
export function activeRank(key){ return activeCriteria().findIndex(c=>c.key===key)+1; }
export function fmtMin(m){ const h=Math.floor(m/60),mm=m%60; return String(h).padStart(2,'0')+':'+String(mm).padStart(2,'0'); }
export function fmtH(mins){ const h=Math.round(mins/6)/10; return (Number.isInteger(h)?h:h.toFixed(1))+'h'; }

/* ============================ Candidate recommender ============================ */
// Choose K of the candidate pool. Every K-subset is solved together with the
// modules already in the plan; subsets are ranked by feasibility, exam clashes,
// the unit limit, your Optimize priorities, then how many fallback index
// combinations exist (more = safer when STARS vacancies run out).
export const REC_SOL_CAP = 300, REC_NODE_CAP = 50000, REC_COMBO_CAP = 600;

export function kSubsets(arr,k,cap){
  const out=[]; const cur=[];
  (function rec(start){
    if(out.length>=cap) return;
    if(cur.length===k){ out.push(cur.slice()); return; }
    for(let i=start;i<=arr.length-(k-cur.length);i++){ cur.push(arr[i]); rec(i+1); cur.pop(); if(out.length>=cap) return; }
  })(0);
  return out;
}
export function nCr(n,k){ if(k<0||k>n) return 0; let r=1; for(let i=1;i<=k;i++) r=r*(n-k+i)/i; return Math.round(r); }
const examKey = code => { const e=state.catalog.get(code)?.exam; return e ? e.replace(/\s+/g,' ').trim() : null; };
const examDay = code => { const k=examKey(code); return k ? k.split(' ')[0] : null; };
function examIssues(codes){
  const clashes=[], sameDay=[];
  for(let i=0;i<codes.length;i++) for(let j=i+1;j<codes.length;j++){
    const a=examKey(codes[i]), b=examKey(codes[j]); if(!a||!b) continue;
    if(a===b) clashes.push([codes[i],codes[j]]);
    else if(examDay(codes[i])===examDay(codes[j])) sameDay.push([codes[i],codes[j]]);
  }
  return {clashes, sameDay};
}
// How many candidates fit under the unit limit (cheapest first), or null with no limit.
export function maxFitByLimit(){
  if(!state.auLimit) return null;
  let room=state.auLimit-planAU(), n=0;
  for(const a of state.pool.map(auOf).sort((x,y)=>x-y)){ if(a>room) break; room-=a; n++; }
  return n;
}
export function fitsAlone(code){
  return solveFor([...state.plan,{code,chosen:null,locked:false}],1,REC_NODE_CAP).sols.length>0;
}
export function evalCombo(subset){
  const entries=[...state.plan, ...subset.map(code=>({code, chosen:null, locked:false}))];
  const res=solveFor(entries, REC_SOL_CAP, REC_NODE_CAP);
  const au=planAU()+subset.reduce((s,c)=>s+auOf(c),0);
  let best=null, st=null;
  for(const m of res.sols){ const s=solStats(m); if(!best || cmpStats(s,st)<0){ best=m; st=s; } }
  return {subset, au, over: state.auLimit?Math.max(0,au-state.auLimit):0, feasible:!!best, best, st,
    stars: subset.filter(c=>state.starred.includes(c)),
    flex:res.sols.length, capped:res.sols.length>=REC_SOL_CAP, ex:examIssues(entries.map(e=>e.code)), blocked:res.blocked};
}
export function cmpCombo(a,b){
  if(a.feasible!==b.feasible) return a.feasible?-1:1;
  const ea=a.ex.clashes.length>0, eb=b.ex.clashes.length>0;
  if(ea!==eb) return ea?1:-1;
  if(a.over!==b.over) return a.over-b.over;
  if(a.stars.length!==b.stars.length) return b.stars.length-a.stars.length;
  if(a.feasible){ const c=cmpStats(a.st,b.st); if(c) return c; }
  if(a.flex!==b.flex) return b.flex-a.flex;
  return a.ex.sameDay.length-b.ex.sameDay.length;
}
// One sentence (HTML) on why `a` beats `b`.
export function whyBetter(a,b){
  if(!b) return '';
  if(!b.feasible) return 'It is the only set that fits without clashes.';
  if(b.ex.clashes.length && !a.ex.clashes.length) return 'The next option has an exam clash.';
  if(b.over>a.over) return `The next option goes over your ${state.auLimit} AU limit.`;
  if(a.stars.length>b.stars.length){
    const extra=a.stars.filter(c=>!b.stars.includes(c));
    return `Includes your priority module${extra.length>1?'s':''} <b>${extra.join(', ')}</b>.`;
  }
  if(a.st.pri && b.st.pri){
    for(const c of activeCriteria()){
      if(critMetric(a.st.pri,c.key)!==critMetric(b.st.pri,c.key))
        return `Gives your priority module${state.starred.length>1?'s':''} <b>${CRIT_DEFS[c.key].short}</b>. Priority modules are planned first.`;
    }
  }
  for(const c of activeCriteria()){
    if(critMetric(a.st,c.key)!==critMetric(b.st,c.key)){
      const r=activeRank(c.key);
      return `Beats the next option on <b>${CRIT_DEFS[c.key].short}</b>, your ${r===1?'top':'#'+r} priority.`;
    }
  }
  const pre=activeCriteria().length?'Ties on your priorities, but has ':'Has ';
  if(a.st.gap!==b.st.gap) return pre+`<b>shorter gaps</b> between classes (${fmtH(a.st.gap)} vs ${fmtH(b.st.gap)} a week).`;
  if(a.st.days!==b.st.days) return pre+`<b>fewer days on campus</b> (${a.st.days} vs ${b.st.days}).`;
  if(a.flex!==b.flex) return pre+`<b>more fallback index combinations</b> (${a.flex} vs ${b.flex}) if STARS slots fill up.`;
  return 'Effectively tied with the next option on everything measured. Go with the module you prefer.';
}

/* ============================ Swap Planner ============================ */
export function computeSwapOrder(){
  const active=state.plan.filter(p=>p.chosen);
  // modules that actually need a change
  const changes=active.filter(p=>state.baseline[p.code]&&state.baseline[p.code]!==p.chosen)
    .map(p=>({code:p.code,from:state.baseline[p.code],to:p.chosen}));
  if(!changes.length) return {order:[],stuck:[],noDiff:true};

  function idxClash(codeA,iA,codeB,iB){
    const xa=getIndex(codeA,iA); const xb=getIndex(codeB,iB);
    if(!xa||!xb) return false;
    for(const sa of xa.sessions) for(const sb of xb.sessions) if(sessClash(sa,sb)) return true;
    return false;
  }

  // current live state: baseline for changing modules, target for fixed ones
  const cur={};
  for(const p of active) cur[p.code]=state.baseline[p.code]||p.chosen;

  const targetMap=Object.fromEntries(changes.map(c=>[c.code,c.to]));
  const pending=new Set(changes.map(c=>c.code));
  const order=[];
  let progress=true;

  while(pending.size>0&&progress){
    progress=false;
    for(const code of [...pending]){
      let blocked=false;
      for(const [other,idx] of Object.entries(cur)){
        if(other===code) continue;
        if(idxClash(code,targetMap[code],other,idx)){blocked=true;break;}
      }
      if(!blocked){
        order.push({code,from:cur[code],to:targetMap[code]});
        cur[code]=targetMap[code];
        pending.delete(code);
        progress=true;
        break; // restart so updated state is used
      }
    }
  }
  const stuck=[...pending].map(code=>({code,from:cur[code],to:targetMap[code]}));
  return{order,stuck,noDiff:false};
}

/* ============================ Alternative ranking (for CSV export) ============================ */
// Rank a module's other indexes by how good the full plan would be with that index swapped in.
export function rankAlternatives(code, n){
  const p=state.plan.find(x=>x.code===code); const c=state.catalog.get(code); if(!p||!c) return [];
  const others=placedSessions(code); // sessions from the rest of the plan (their chosen indexes)
  // candidate indexes that are clash-free with the rest AND satisfy constraints, excluding the current pick
  const cand=c.indexes.filter(ix=>ix.index!==p.chosen
      && indexClashCodes(code,ix,others).length===0
      && !indexViolatesCons(ix));
  // score each by the resulting full-plan stats under current criteria
  const base={}; state.plan.forEach(q=>{ if(q.chosen) base[q.code]=q.chosen; });
  cand.sort((a,b)=>{ const ma={...base,[code]:a.index}, mb={...base,[code]:b.index}; return cmpSol(ma,mb); });
  return cand.slice(0,n).map(ix=>ix.index);
}
