/* ============================ Event wiring ============================ */
import { $, ic, esc, toast } from './dom.js?v=6';
import { state, save, assignColor, CRIT_DEFS, planAU } from './state.js?v=6';
import { allThemes, applyTheme, addCustomTheme, restoreDefaultThemes, THEME_FIELDS } from './themes.js?v=6';
import {
  placedSessions, indexClashCodes, solve, solStats, cmpStats, activeCriteria, rankAlternatives, fmtMin,
} from './planner.js?v=6';
import { parseCourseText, htmlToText, pdfToText } from './parser.js?v=6';
import { exportIcs } from './ics.js?v=6';
import {
  renderHeaderStats, renderClashBanner, renderSidebar, renderGrid, renderSwapResult,
  buildThemePicker, buildOptControls, hexA, inkOf,
} from './render.js?v=6';
import { initRecommender, openRec, closeRec, recOpen } from './recommend.js?v=6';

export function renderAll(){ renderHeaderStats(); renderSidebar(); renderClashBanner(); renderGrid(); wireSidebar(); save(); }
function refreshSidebar(){ renderSidebar(); wireSidebar(); }

/* ----- Plan, candidates and catalog actions ----- */
function addCourse(code, force){
  if(state.plan.some(p=>p.code===code)) return;
  const c=state.catalog.get(code); if(!c) return;
  const next=planAU()+c.au;
  if(!force && state.auLimit && next>state.auLimit){
    const acts=[{label:'Add anyway', fn:()=>addCourse(code,true)}];
    if(!state.pool.includes(code)) acts.unshift({label:'Make candidate', fn:()=>addCandidate(code)});
    toast(`${code} would bring you to ${next} AU, over your ${state.auLimit} AU limit.`,{tone:'warn',actions:acts});
    return;
  }
  state.pool=state.pool.filter(x=>x!==code); state.later=state.later.filter(x=>x!==code);
  // auto-pick first clash-free index if possible
  const others=placedSessions(code);
  let chosen=null;
  for(const ix of c.indexes){ if(indexClashCodes(code,ix,others).length===0){chosen=ix.index;break;} }
  if(!chosen && c.indexes.length) chosen=c.indexes[0].index;
  state.plan.push({code,chosen,locked:false,open:false});
  renderAll();
}
function addCandidate(code){
  if(state.pool.includes(code)) return;
  state.plan=state.plan.filter(p=>p.code!==code); state.later=state.later.filter(x=>x!==code);
  state.pool.push(code);
  renderAll();
}
function demote(code){
  state.plan=state.plan.filter(p=>p.code!==code);
  if(!state.pool.includes(code)) state.pool.push(code);
  renderAll();
}
function removeCourse(code){ state.plan=state.plan.filter(p=>p.code!==code); renderAll(); }
function deleteCourse(code){
  const course=state.catalog.get(code); if(!course) return;
  const snap={planIdx:state.plan.findIndex(p=>p.code===code), planEntry:state.plan.find(p=>p.code===code),
    poolIdx:state.pool.indexOf(code), later:state.later.includes(code), base:state.baseline[code], star:state.starred.includes(code)};
  state.catalog.delete(code);
  state.plan=state.plan.filter(p=>p.code!==code); state.pool=state.pool.filter(c=>c!==code); state.later=state.later.filter(c=>c!==code);
  state.starred=state.starred.filter(c=>c!==code);
  delete state.baseline[code];
  renderAll();
  toast(`Deleted ${code} from your catalog.`,{actions:[{label:'Undo', fn:()=>{
    state.catalog.set(code,course);
    if(snap.planEntry) state.plan.splice(Math.min(snap.planIdx,state.plan.length),0,snap.planEntry);
    if(snap.poolIdx>=0) state.pool.splice(Math.min(snap.poolIdx,state.pool.length),0,code);
    if(snap.later) state.later.push(code);
    if(snap.base) state.baseline[code]=snap.base;
    if(snap.star) state.starred.push(code);
    renderAll();
  }}]});
}

function wireSidebar(){
  const body=$('sideBody');
  const on=(sel,fn)=>body.querySelectorAll(sel).forEach(b=>b.onclick=e=>{e.stopPropagation();fn(b,e);});
  on('[data-add]',b=>addCourse(b.dataset.add));
  on('[data-pool]',b=>addCandidate(b.dataset.pool));
  on('[data-take]',b=>addCourse(b.dataset.take));
  on('[data-unpool]',b=>{state.pool=state.pool.filter(c=>c!==b.dataset.unpool);renderAll();});
  on('[data-demote]',b=>demote(b.dataset.demote));
  on('[data-remove]',b=>removeCourse(b.dataset.remove));
  on('[data-del]',b=>deleteCourse(b.dataset.del));
  on('[data-star]',b=>{
    const code=b.dataset.star, on=!state.starred.includes(code);
    state.starred=on?[...state.starred,code]:state.starred.filter(c=>c!==code);
    renderAll();
    if(on) toast(`${code} is now a priority module. Optimize and Recommend plan it first.`);
  });
  on('[data-k]',b=>{state.pickK=Math.min(state.pool.length,Math.max(1,state.pickK+ +b.dataset.k));save();refreshSidebar();});
  on('[data-goto]',b=>{ if(b.dataset.goto==='import') $('importScrim').classList.add('open'); else {state.sideTab=b.dataset.goto;refreshSidebar();} });
  const rb=$('recBtn'); if(rb) rb.onclick=openRec;
  body.querySelectorAll('[data-toggle]').forEach(h=>{
    const tog=()=>{const p=state.plan.find(x=>x.code===h.dataset.toggle);p.open=!p.open;refreshSidebar();};
    h.onclick=tog;
    h.onkeydown=e=>{ if(e.target===h && (e.key==='Enter'||e.key===' ')){e.preventDefault();tog();} };
  });
  on('[data-pick]',b=>{const i=b.dataset.pick.indexOf('|');const code=b.dataset.pick.slice(0,i), idx=b.dataset.pick.slice(i+1);const p=state.plan.find(x=>x.code===code);p.chosen=idx;p.open=false;renderAll();});
  on('[data-lock]',b=>{const p=state.plan.find(x=>x.code===b.dataset.lock);p.locked=!p.locked;renderAll();});
  const cs=$('catSearch'); if(cs){ cs.oninput=()=>{state.catSearch=cs.value; const pos=cs.selectionStart; refreshSidebar(); const n=$('catSearch'); if(n){n.focus();n.setSelectionRange(pos,pos);} }; }
  on('[data-filter]',b=>{state.catFilter=b.dataset.filter;refreshSidebar();});
  body.querySelectorAll('[data-setcat]').forEach(sel=>{ sel.onclick=e=>e.stopPropagation(); sel.onchange=()=>{const c=state.catalog.get(sel.dataset.setcat);if(c){c.category=sel.value;save();refreshSidebar();}}; });
  // swap tab
  body.querySelectorAll('.swap-sel').forEach(sel=>sel.onchange=()=>{
    const code=sel.dataset.swapcode;
    if(sel.value) state.baseline[code]=sel.value; else delete state.baseline[code];
    const shown=$('swapResult')&&$('swapResult').innerHTML;
    save(); refreshSidebar();
    if(shown) renderSwapResult();
  });
  const cb=$('computeSwap'); if(cb) cb.onclick=renderSwapResult;
}

function addImported(c){
  const existed = state.catalog.has(c.code);
  // Preserve a manually-set category if re-importing and the new import left it blank
  if(existed && !c.category){ const old=state.catalog.get(c.code); if(old && old.category) c.category=old.category; }
  state.catalog.set(c.code,c); assignColor(c.code);
  // If this module is in the plan, keep it but fix the chosen index if it no longer exists
  const inPlan=state.plan.find(p=>p.code===c.code);
  if(inPlan){
    const stillValid = inPlan.chosen && c.indexes.some(ix=>ix.index===inPlan.chosen);
    if(!stillValid){
      const others=placedSessions(c.code);
      let pick=null;
      for(const ix of c.indexes){ if(indexClashCodes(c.code,ix,others).length===0){pick=ix.index;break;} }
      inPlan.chosen = pick || (c.indexes[0]&&c.indexes[0].index) || null;
      inPlan.locked = false;
    }
    renderAll();
  } else {
    renderHeaderStats();
    if(state.sideTab!=='swap') refreshSidebar();
  }
  return existed;
}

/* ----- Unit limit popover ----- */
const LIMIT_PRESETS=[null,18,20,21,23];
function renderLimitPop(){
  $('limInput').value=state.auLimit||'';
  $('limPresets').innerHTML=LIMIT_PRESETS.map(v=>`<button class="chip-btn ${state.auLimit===v?'on':''}" data-lim="${v??''}">${v?v+' AU':'No limit'}</button>`).join('');
  $('limPresets').querySelectorAll('[data-lim]').forEach(b=>b.onclick=()=>setLimit(b.dataset.lim?+b.dataset.lim:null));
}
function setLimit(v){
  state.auLimit = v && v>0 ? Math.min(40,Math.round(v)) : null;
  renderLimitPop(); renderAll();
}
function toggleUnitsPop(open){
  const pop=$('unitsPop'); const o=open??!pop.classList.contains('open');
  pop.classList.toggle('open',o); $('unitsBtn').setAttribute('aria-expanded',o);
  if(o){ renderLimitPop(); $('themeMenu').classList.remove('open'); }
}

export function initEvents(){
  initRecommender({renderAll, refreshSidebar});

  /* ----- tabs ----- */
  $('tabPlan').onclick=()=>{state.sideTab='plan';refreshSidebar();};
  $('tabCatalog').onclick=()=>{state.sideTab='catalog';refreshSidebar();};
  $('tabSwap').onclick=()=>{state.sideTab='swap';refreshSidebar();};

  /* ----- mobile sidebar ----- */
  function openSide(o){ $('sidebar').classList.toggle('open',o); $('sideScrim').classList.toggle('open',o); }
  $('mtoggle').onclick=()=>openSide(!$('sidebar').classList.contains('open'));
  $('sideScrim').onclick=()=>openSide(false);

  /* ----- ignore-lectures toggle ----- */
  $('lecToggle').onclick=()=>{ state.ignoreLec=!state.ignoreLec; syncLecToggle(); renderAll(); };

  /* ----- Unit limit ----- */
  $('unitsBtn').onclick=e=>{e.stopPropagation();toggleUnitsPop();};
  $('limDec').onclick=()=>setLimit((state.auLimit||Math.max(planAU(),19))-1);
  $('limInc').onclick=()=>setLimit((state.auLimit||Math.max(planAU(),17))+1);
  $('limInput').onchange=()=>setLimit(+$('limInput').value||null);

  /* ----- Optimize modal: priorities + constraints ----- */
  $('optBtn').onclick=()=>{ buildOptControls(); $('optBody').innerHTML=''; $('optScrim').classList.add('open'); };
  $('optClose').onclick=()=>$('optScrim').classList.remove('open');
  $('optScrim').onclick=e=>{if(e.target===$('optScrim'))$('optScrim').classList.remove('open');};

  $('runOpt').onclick=()=>{
    const active=state.plan.filter(p=>p.code);
    const body=$('optBody');
    if(!active.length){ body.innerHTML=`<div class="callout">${ic('info')}<div>Add some modules to your plan first.</div></div>`; return; }
    body.innerHTML='<p class="mini">Searching…</p>';
    setTimeout(()=>{
      const res=solve(2500);
      if(res.blocked && res.blocked.length){
        body.innerHTML=`<div class="callout bad">${ic('alert')}<div><b>${res.blocked.map(esc).join(', ')}</b> ha${res.blocked.length>1?'ve':'s'} no index that fits your constraints. Loosen the time limits or free days.</div></div>`;
        return;
      }
      if(!res.sols.length){
        body.innerHTML=`<div class="callout bad">${ic('alert')}<div><b>No clash-free combination exists</b> for these ${active.length} modules with the current locks and constraints. Unlock a module, relax a constraint, or move one to Candidates.</div></div>`;
        return;
      }
      const ranked=res.sols.map(m=>({m,st:solStats(m)})).sort((a,b)=>cmpStats(a.st,b.st));
      const top=ranked.slice(0,6);
      const act=activeCriteria();
      const order = act.length ? act.map(c=>CRIT_DEFS[c.key].label).join(', then ') : 'shortest gaps (no priorities set)';
      const n=res.sols.length;
      body.innerHTML=`<p>${n>=2500?'2500+':n} clash-free option${n>1?'s':''}, ranked by <b>${esc(order)}</b>.</p>`+
        top.map(({m,st},i)=>`<div class="sol-card">
            <div class="sol-top"><span class="sol-badge">${i===0?'Best':'Option '+(i+1)}</span>
              <div class="sol-stats">
                <span><b>${st.days}</b> days</span>
                <span><b>${(st.contact/60).toFixed(1)}h</b>${state.ignoreLec?' excl. lectures':''}</span>
                <span>gaps <b>${(st.gap/60).toFixed(1)}h</b></span>
                <span>first <b>${fmtMin(st.earliest)}</b></span>
                <span>last <b>${fmtMin(st.latest)}</b></span>
                ${st.stack.Lab.days?`<span>labs on <b>${st.stack.Lab.days}</b> day${st.stack.Lab.days>1?'s':''}</span>`:''}
                ${st.stack.Tut.days?`<span>tutorials on <b>${st.stack.Tut.days}</b></span>`:''}
              </div></div>
            <div class="sol-idx">${Object.keys(m).sort().map(code=>`<span style="color:${inkOf(state.colorOf[code])};border-color:${hexA(state.colorOf[code],.4)}">${esc(code)} ${esc(m[code])}</span>`).join('')}</div>
            <button class="btn ${i===0?'primary':''}" data-apply="${i}">Apply this option</button>
          </div>`).join('');
      body.querySelectorAll('[data-apply]').forEach(btn=>btn.onclick=()=>{
        const m=top[+btn.dataset.apply].m;
        state.plan.forEach(p=>{ if(m[p.code]) p.chosen=m[p.code]; });
        $('optScrim').classList.remove('open'); renderAll();
        toast('Applied. Your timetable is updated.');
      });
    },30);
  };

  /* ----- Import modal ----- */
  $('importBtn').onclick=()=>$('importScrim').classList.add('open');
  $('importClose').onclick=()=>$('importScrim').classList.remove('open');
  $('importScrim').onclick=e=>{if(e.target===$('importScrim'))$('importScrim').classList.remove('open');};

  $('parsePaste').onclick=()=>{
    const txt=$('pasteArea').value;
    try{ const c=parseCourseText(txt, state.impCat); const upd=addImported(c);
      $('pasteStatus').textContent=`${upd?'Updated':'Added'} ${c.code} (${c.indexes.length} indexes, ${state.impCat})`; $('pasteStatus').style.color='var(--good)';
      $('pasteArea').value=''; save();
    }catch(err){ $('pasteStatus').textContent=err.message; $('pasteStatus').style.color='var(--bad)'; }
  };
  $('impCatSeg').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    $('impCatSeg').querySelectorAll('button').forEach(x=>x.classList.remove('active'));
    b.classList.add('active'); state.impCat=b.dataset.cat;
  });

  $('pdfFile').onchange=async e=>{
    const files=[...e.target.files]; if(!files.length) return;
    const st=$('pdfStatus'); st.style.color='var(--mut)'; st.textContent='Reading…';
    let added=0,updated=0,errs=[];
    for(const f of files){
      try{
        const isHtml=/\.html?$/i.test(f.name)||f.type==='text/html';
        const txt=isHtml ? htmlToText(await f.text()) : await pdfToText(f);
        const c=parseCourseText(txt, state.impCat); const upd=addImported(c); upd?updated++:added++;
      }
      catch(err){ errs.push(f.name+': '+err.message); }
    }
    save();
    const okAny=added||updated;
    st.style.color=okAny?'var(--good)':'var(--bad)';
    const parts=[];
    if(added) parts.push(`added ${added}`);
    if(updated) parts.push(`updated ${updated}`);
    st.textContent=(okAny?`Done: ${parts.join(', ')} as ${state.impCat}. `:'')+(errs.length?errs.join(' | '):'');
    e.target.value='';
  };

  /* ----- Export CSV: selected index + next-best 5 alternatives per module ----- */
  function csvCell(v){ v=(v==null?'':String(v)); return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; }
  $('exportBtn').onclick=()=>{
    const rows=[['Module','Title','Category','Selected index','Alt 1','Alt 2','Alt 3','Alt 4','Alt 5']];
    const inPlan=state.plan.filter(p=>p.code);
    if(!inPlan.length){ toast('Add some modules to your plan first.',{tone:'warn'}); return; }
    for(const p of inPlan){
      const c=state.catalog.get(p.code);
      const alts=rankAlternatives(p.code,5);
      while(alts.length<5) alts.push('');           // blanks if not enough indexes
      rows.push([p.code, c.title, c.category||'', p.chosen||'', ...alts]);
    }
    const csv=rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
    const blob=new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
    a.download='zenith-indexes.csv'; a.click(); URL.revokeObjectURL(a.href);
  };

  /* ----- Welcome / help ----- */
  function openWelcome(){ $('welcomeScrim').classList.add('open'); }
  function closeWelcome(){ $('welcomeScrim').classList.remove('open'); state.welcomeSeen=true; save(); }
  $('helpBtn').onclick=openWelcome;
  $('welcomeClose').onclick=closeWelcome;
  $('welcomeGo').onclick=closeWelcome;
  $('welcomeScrim').onclick=e=>{ if(e.target===$('welcomeScrim')) closeWelcome(); };
  if(!state.welcomeSeen) openWelcome();

  /* ----- Sidebar minimise / reopen ----- */
  function applySidebarMin(){
    $('app').classList.toggle('side-collapsed', state.sidebarMin);
    $('sideReopen').hidden = !state.sidebarMin;
  }
  $('sideMin').onclick=()=>{ state.sidebarMin=true; applySidebarMin(); save(); };
  $('sideReopen').onclick=()=>{ state.sidebarMin=false; applySidebarMin(); save(); };
  applySidebarMin();

  /* ----- ICS export ----- */
  $('icsBtn').onclick=()=>{
    if(!state.plan.filter(p=>p.chosen).length){ toast('Add some modules and pick indexes first.',{tone:'warn'}); return; }
    $('icsScrim').classList.add('open');
  };
  $('icsClose').onclick=()=>$('icsScrim').classList.remove('open');
  $('icsScrim').onclick=e=>{if(e.target===$('icsScrim'))$('icsScrim').classList.remove('open');};
  $('icsExport').onclick=exportIcs;

  /* ----- Theme picker ----- */
  $('themeBtn').onclick=e=>{
    e.stopPropagation(); toggleUnitsPop(false);
    const menu=$('themeMenu');
    if(!menu.classList.contains('open')) buildThemePicker();
    menu.classList.toggle('open');
  };

  /* ----- Custom theme editor ----- */
  function buildColorGrid(source){
    $('colorGrid').innerHTML = THEME_FIELDS.map(([v,label])=>`
      <label class="color-field">
        <input type="color" data-var="${v}" value="${source[v]||'#000000'}">
        <span>${label}</span>
      </label>`).join('');
  }
  function openThemeEditor(){
    const themes=allThemes();
    const base=themes[state.currentTheme]||Object.values(themes)[0];
    $('themeBase').innerHTML=Object.entries(themes).map(([key,t])=>`<option value="${esc(key)}" ${key===state.currentTheme?'selected':''}>${esc(t.name)}</option>`).join('');
    $('themeName').value='';
    buildColorGrid(base);
    $('themeMenu').classList.remove('open');
    $('themeEditScrim').classList.add('open');
    $('themeName').focus();
  }
  $('themeBase').onchange=()=>{ buildColorGrid(allThemes()[$('themeBase').value]); };
  $('newThemeBtn').onclick=e=>{ e.stopPropagation(); openThemeEditor(); };
  $('themeEditClose').onclick=()=>$('themeEditScrim').classList.remove('open');
  $('themeEditScrim').onclick=e=>{if(e.target===$('themeEditScrim'))$('themeEditScrim').classList.remove('open');};
  $('themeSaveBtn').onclick=()=>{
    const name=$('themeName').value.trim();
    if(!name){ toast('Give your theme a name first.',{tone:'warn'}); $('themeName').focus(); return; }
    const colors={};
    $('colorGrid').querySelectorAll('input[data-var]').forEach(inp=>{ colors[inp.dataset.var]=inp.value; });
    const key=addCustomTheme(name, colors);
    applyTheme(key);
    $('themeEditScrim').classList.remove('open');
    toast(`Saved and applied ${name}.`);
  };
  $('resetThemesBtn').onclick=e=>{
    e.stopPropagation();
    const n=state.removedThemes.length;
    restoreDefaultThemes(); buildThemePicker();
    toast(n?`Restored ${n} built-in theme${n>1?'s':''}.`:'All built-in themes are already here.');
  };

  /* ----- Global dismiss: outside clicks and Escape ----- */
  document.addEventListener('click',e=>{
    if(!$('themeWrap').contains(e.target)) $('themeMenu').classList.remove('open');
    if(!$('unitsWrap').contains(e.target)) toggleUnitsPop(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape') return;
    if($('unitsPop').classList.contains('open')){ toggleUnitsPop(false); $('unitsBtn').focus(); return; }
    if($('themeMenu').classList.contains('open')){ $('themeMenu').classList.remove('open'); $('themeBtn').focus(); return; }
    if(recOpen()){ closeRec(); return; }
    if($('welcomeScrim').classList.contains('open')){ closeWelcome(); return; }
    const open=[...document.querySelectorAll('.scrim.open')].pop();
    if(open){ open.classList.remove('open'); return; }
    if($('sidebar').classList.contains('open')) openSide(false);
  });
}

export function syncLecToggle(){ $('lecToggle').classList.toggle('on',state.ignoreLec); $('lecToggle').setAttribute('aria-checked',state.ignoreLec); }
