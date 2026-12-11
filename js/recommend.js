/* ============================ Candidate recommender (modal) ============================ */
import { $, ic, esc, toast } from './dom.js?v=6';
import { state, CRIT_DEFS, save, planAU } from './state.js?v=6';
import {
  activeCriteria, kSubsets, nCr, evalCombo, cmpCombo, whyBetter, maxFitByLimit, fitsAlone,
  fmtMin, fmtH, REC_COMBO_CAP,
} from './planner.js?v=6';

let hooks = { renderAll(){}, refreshSidebar(){} };
let recRun = 0;

export function initRecommender(h){
  hooks = h;
  $('recClose').onclick=closeRec;
  $('recScrim').onclick=e=>{ if(e.target===$('recScrim')) closeRec(); };
  $('recDec').onclick=()=>{ if(state.pickK>1){ state.pickK--; save(); hooks.refreshSidebar(); runRec(); } };
  $('recInc').onclick=()=>{ if(state.pickK<state.pool.length){ state.pickK++; save(); hooks.refreshSidebar(); runRec(); } };
  $('recPrios').onclick=()=>{ closeRec(); $('optBtn').click(); };
}

export function openRec(){
  if(!state.pool.length) return;
  state.pickK=Math.min(Math.max(1,state.pickK),state.pool.length);
  $('recScrim').classList.add('open');
  runRec();
}
export function closeRec(){ recRun++; $('recScrim').classList.remove('open'); }
export const recOpen = () => $('recScrim').classList.contains('open');

function runRec(){
  const run=++recRun;
  const K=state.pickK, M=state.pool.length, lim=state.auLimit;
  $('recK').textContent=K; $('recM').textContent=M;
  $('recDec').disabled=K<=1; $('recInc').disabled=K>=M;
  const fit=maxFitByLimit();
  const prios=activeCriteria().map(c=>CRIT_DEFS[c.key].label.toLowerCase());
  $('recSummary').innerHTML=
    `Each set is checked alongside the <b>${state.plan.length} module${state.plan.length===1?'':'s'}</b> you're already taking (${planAU()} AU)`+
    (lim?`, against your <b>${lim} AU</b> limit`:'')+`. Ranked by ${prios.length?'<b>'+esc(prios.join(', then '))+'</b>':'shortest gaps'}, then by how many fallback indexes each set leaves you.`+
    (fit!=null && fit<K?` <span style="color:var(--warn)">Your limit only leaves room for ${fit}.</span>`:'');
  const total=nCr(M,K);
  const combos=kSubsets(state.pool,K,REC_COMBO_CAP);
  $('recBody').innerHTML=`<div class="mini">Checking ${combos.length} combination${combos.length===1?'':'s'}…</div><div class="progress"><i id="recProg"></i></div>`;
  const cantFit=state.pool.filter(code=>!fitsAlone(code));
  const results=[]; let i=0;
  (function step(){
    if(run!==recRun) return;
    const end=Math.min(i+4,combos.length);
    for(;i<end;i++) results.push(evalCombo(combos[i]));
    const pg=$('recProg'); if(pg) pg.style.width=Math.round(i/combos.length*100)+'%';
    if(i<combos.length) setTimeout(step,0);
    else renderRec(results.sort(cmpCombo), {cantFit, truncated: total>combos.length, total});
  })();
}

const modChip=(code,skip)=>`<span class="mod-chip ${skip?'skip':''}"><i style="background:${state.colorOf[code]}"></i>${esc(code)}${state.starred.includes(code)?ic('star','chip-star'):''}</span>`;

function renderRec(results,{cantFit,truncated,total}){
  const body=$('recBody'); const lim=state.auLimit; const cons=state.cons;
  const ok=results.filter(r=>r.feasible);
  let html='';
  if(cantFit.length) html+=`<div class="callout bad" style="margin-bottom:12px">${ic('alert')}<div><b>${cantFit.map(esc).join(', ')}</b> ${cantFit.length>1?'have':'has'} no index that fits around your current plan${cons.freeDays.length||cons.minStart||cons.maxEnd<1440?' and constraints':''}. Unlock or change a module, or save ${cantFit.length>1?'them':'it'} for later.</div></div>`;
  if(!ok.length){
    html+=`<div class="callout warn">${ic('alert')}<div><b>No set of ${state.pickK} fits without clashes.</b> Try taking fewer, unlocking modules in your plan, or relaxing your Optimize constraints.</div></div>`;
    body.innerHTML=html; return;
  }
  const top=ok.slice(0,5);
  html+=top.map((r,i)=>{
    const skip=state.pool.filter(c=>!r.subset.includes(c));
    const reindex=state.plan.filter(p=>r.best[p.code] && p.chosen && r.best[p.code]!==p.chosen);
    const notes=[];
    if(r.ex.clashes.length) notes.push(['bad','alert',`Exam clash: ${r.ex.clashes.map(([a,b])=>esc(a)+' and '+esc(b)).join('; ')}`]);
    if(r.ex.sameDay.length) notes.push(['warn','info',`Same exam day: ${r.ex.sameDay.map(([a,b])=>esc(a)+' and '+esc(b)).join('; ')}`]);
    if(r.over) notes.push(['bad','alert',`${r.over} AU over your limit`]);
    if(reindex.length) notes.push(['warn','info',`Changes your index for ${reindex.map(p=>`${esc(p.code)} (${esc(p.chosen)} to ${esc(r.best[p.code])})`).join(', ')}`]);
    if(!r.ex.clashes.length && !r.over) notes.push(['ok','check-circle',`No exam clashes${lim?', within your limit':''}`]);
    return `<div class="rec-card ${i===0?'top':''}">
      <div class="rec-head"><span class="rec-rank">${i===0?'Best pick':'Option '+(i+1)}</span><span class="sp"></span>
        <span class="rec-au ${r.over?'over':''}"><b>${r.au}</b>${lim?' / '+lim:''} AU</span></div>
      <div class="rec-group"><span class="rec-lbl">Take</span><div class="chips">${r.subset.map(c=>modChip(c)).join('')}</div></div>
      ${skip.length?`<div class="rec-group"><span class="rec-lbl">Save for later</span><div class="chips">${skip.map(c=>modChip(c,true)).join('')}</div></div>`:''}
      <div class="rec-stats">
        <div class="rec-stat"><b>${r.st.days}</b><span>days on campus</span></div>
        <div class="rec-stat"><b>${fmtH(r.st.gap)}</b><span>gaps / week</span></div>
        <div class="rec-stat"><b>${fmtMin(r.st.earliest)}</b><span>earliest start</span></div>
        <div class="rec-stat"><b>${fmtMin(r.st.latest)}</b><span>latest finish</span></div>
        ${r.st.stack.Lab.days?`<div class="rec-stat"><b>${r.st.stack.Lab.days}</b><span>lab days</span></div>`:''}
        <div class="rec-stat"><b>${r.flex}${r.capped?'+':''}</b><span>index combos</span></div>
      </div>
      ${i===0?`<p class="rec-why">${whyBetter(r,ok[1]||results.find(x=>x!==r))}</p>`:''}
      <div class="rec-notes">${notes.map(([t,icn,txt])=>`<div class="rec-note ${t}">${ic(icn)}<span>${txt}</span></div>`).join('')}</div>
      <button class="btn ${i===0?'primary':''}" data-rec="${i}">${ic('check')}Take ${r.subset.length===1?'this module':'these '+r.subset.length}</button>
    </div>`;
  }).join('');
  const bad=results.length-ok.length;
  const foot=[];
  if(bad) foot.push(`${bad} other set${bad>1?'s':''} had no clash-free timetable.`);
  if(truncated) foot.push(`Checked the first ${results.length} of ${total} sets.`);
  if(foot.length) html+=`<div class="rec-foot">${foot.join(' ')}</div>`;
  body.innerHTML=html;
  body.querySelectorAll('[data-rec]').forEach(b=>b.onclick=()=>applyCombo(top[+b.dataset.rec]));
}

function applyCombo(r){
  const snap=JSON.stringify({plan:state.plan,pool:state.pool,later:state.later});
  for(const code of r.subset) state.plan.push({code, chosen:r.best[code]||null, locked:false, open:false});
  state.plan.forEach(p=>{ if(r.best[p.code]) p.chosen=r.best[p.code]; });
  const skipped=state.pool.filter(c=>!r.subset.includes(c));
  state.later=[...new Set([...state.later.filter(c=>!r.subset.includes(c)), ...skipped])];
  state.pool=[];
  closeRec(); hooks.renderAll();
  toast(`Taking ${r.subset.join(', ')}.`+(skipped.length?` Saved ${skipped.join(', ')} for next round.`:''),
    {actions:[{label:'Undo', fn:()=>{ Object.assign(state, JSON.parse(snap)); hooks.renderAll(); }}]});
}
