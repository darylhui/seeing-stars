/* ============================ Rendering ============================ */
import { $, ic, esc, toast } from './dom.js?v=6';

const isStar = code => state.starred.includes(code);
const starBtn = code => `<button class="icon-btn sm star-btn ${isStar(code)?'on':''}" data-star="${esc(code)}" aria-pressed="${isStar(code)}" title="${isStar(code)?'Priority module: planned first. Click to unstar':'Make this a priority module: planned first'}" aria-label="Priority: ${esc(code)}">${ic('star')}</button>`;
import { state, DAYS, DAYFULL, CRIT_DEFS, save, GRID_START, GRID_END, PX_PER_MIN, planAU } from './state.js?v=6';
import { allThemes, applyTheme, deleteTheme, isLightTheme, BUILTIN_THEMES } from './themes.js?v=6';
import {
  getIndex, indexClashCodes, placedSessions, clashReport,
  counts, isLec, fmtMin, computeSwapOrder, activeRank, maxFitByLimit,
} from './planner.js?v=6';

// Compact week label: none for every week, ODD/EVEN, otherwise ranges like W1–9 or W2,4,6.
export function weekLabel(w){
  if(!w || !w.length || w.length>=13) return null;
  const odd=[1,3,5,7,9,11,13], even=[2,4,6,8,10,12];
  const eq=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  if(eq(w,odd)) return 'ODD';
  if(eq(w,even)) return 'EVEN';
  const parts=[]; let a=w[0], b=w[0];
  for(const x of w.slice(1)){ if(x===b+1) b=x; else { parts.push(a===b?a:`${a}–${b}`); a=b=x; } }
  parts.push(a===b?a:`${a}–${b}`);
  const label='W'+parts.join(',');
  return label.length<=9 ? label : `${w.length} wks`;
}
export function sessAbbr(t){ return t==='Lec/Studio'?'LEC':t==='Tut'?'TUT':t==='Lab'?'LAB':t.slice(0,3).toUpperCase(); }

export function hexA(hex,a){
  const h=hex.replace('#',''); const r=parseInt(h.slice(0,2),16),g=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16);
  return `rgba(${r},${g},${b},${a})`;
}
// Module colour for text: on light themes it is mixed toward the ink colour so it stays readable.
export const inkOf = col => `color-mix(in srgb, ${col}, var(--ink) var(--mod-mix))`;

/* ---------- Header ---------- */
export function renderHeaderStats(){
  const au=planAU(), lim=state.auLimit;
  $('auTotal').textContent=au;
  $('auLimitTxt').textContent=lim?`/ ${lim} AU`:'AU';
  const ub=$('unitsBtn');
  ub.classList.toggle('nolimit',!lim);
  ub.classList.toggle('over',!!lim && au>lim);
  $('auBar').style.width=lim?Math.min(100,au/lim*100)+'%':'0';
  ub.setAttribute('aria-label',`${au} AU in plan${lim?`, limit ${lim}`:', no limit set'}. Set unit limit.`);
  const conf=clashReport();
  const pill=$('clashPill');
  if(conf.length===0){ pill.className='pill ok'; $('clashTxt').textContent='No clashes'; $('clashIcon').setAttribute('href','#i-check-circle'); }
  else{ pill.className='pill bad'; $('clashTxt').textContent=conf.length+' clash'+(conf.length>1?'es':''); $('clashIcon').setAttribute('href','#i-alert'); }
  pill.title=$('clashTxt').textContent;
  $('planCount').textContent=state.plan.length+state.pool.length;
  $('catCount').textContent=state.catalog.size;
}

export function renderClashBanner(){
  const conf=clashReport(); const el=$('clashBanner');
  if(!conf.length){ el.innerHTML=''; return; }
  const seen=new Set(); const items=[];
  conf.forEach(([a,b])=>{
    const key=[a.code,b.code,a.day,a.start].join('|');
    if(seen.has(key))return; seen.add(key);
    items.push(`<li><b>${esc(a.code)}</b> ${sessAbbr(a.type)} and <b>${esc(b.code)}</b> ${sessAbbr(b.type)}, ${DAYFULL[a.day]} ${fmtMin(Math.max(a.start,b.start))}</li>`);
  });
  el.innerHTML=`<div class="inner" role="alert">${ic('alert')}<div><b>${conf.length} clash${conf.length>1?'es':''}.</b> Pick another index in Plan, or run Optimize.<ul>${items.join('')}</ul></div></div>`;
}

/* ---------- Sidebar ---------- */
export function renderSidebar(){
  [['plan','tabPlan'],['catalog','tabCatalog'],['swap','tabSwap']].forEach(([k,id])=>{
    $(id).classList.toggle('active',state.sideTab===k); $(id).setAttribute('aria-selected',state.sideTab===k);
  });
  const body=$('sideBody');
  if(state.sideTab==='plan') body.innerHTML=planHTML();
  else if(state.sideTab==='catalog') body.innerHTML=catalogHTML();
  else body.innerHTML=swapHTML();
}

export function emptyState(icon,title,desc,action=''){
  return `<div class="empty">${ic(icon)}<div class="et">${title}</div><div>${desc}</div>${action}</div>`;
}

// Venue changes mid-semester make STARS list one class twice; fold those rows together.
function foldSessions(sessions){
  const out=[];
  for(const s of sessions){
    const f=out.find(o=>o.type===s.type&&o.day===s.day&&o.start===s.start&&o.end===s.end);
    if(!f){ out.push({...s, venues:[s.venue], weeks:[...s.weeks]}); continue; }
    if(!f.venues.includes(s.venue)) f.venues.push(s.venue);
    f.weeks=[...new Set([...f.weeks,...s.weeks])].sort((a,b)=>a-b);
  }
  return out;
}

function planCardHTML(p){
  const c=state.catalog.get(p.code); const col=state.colorOf[p.code];
  const others=placedSessions(p.code);
  const chosen=p.chosen?getIndex(p.code,p.chosen):null;
  let summary='';
  if(chosen){
    const clashCodes=indexClashCodes(p.code,chosen,others);
    summary=`<span class="idx-chip">${esc(p.chosen)}</span>`+
      foldSessions(chosen.sessions).map(s=>`<span class="sess-mini">${sessAbbr(s.type)} ${DAYS[s.day]} ${fmtMin(s.start)}</span>`).join('')+
      (clashCodes.length?`<span class="clash-note">${ic('alert')}Clashes ${clashCodes.map(esc).join(', ')}</span>`:'');
  } else summary=`<span class="idx-chip unset">No index</span>`;
  const opts=p.open?`<div class="idx-list">${c.indexes.map(ix=>{
    const clashCodes=indexClashCodes(p.code,ix,others);
    const free=clashCodes.length===0;
    const sel=ix.index===p.chosen;
    return `<button class="idx-opt ${sel?'sel':''}" data-pick="${esc(p.code)}|${esc(ix.index)}" aria-pressed="${sel}">
      <span class="idx-status ${free?'free':'clash'}" aria-hidden="true"></span>
      <span class="idx-num">${esc(ix.index)}</span>
      <span class="idx-sess">${foldSessions(ix.sessions).map(s=>`<span><b>${sessAbbr(s.type)}</b> ${DAYS[s.day]} ${fmtMin(s.start)}–${fmtMin(s.end)} · ${s.venues.map(esc).join(' / ')}${weekLabel(s.weeks)?' · '+weekLabel(s.weeks):''}</span>`).join('')}
      ${free?'':`<span class="idx-clashwith">Clashes with ${clashCodes.map(esc).join(', ')}</span>`}</span>
    </button>`;
  }).join('')}</div>`:'';
  return `<div class="card plan-card ${p.open?'open':''}">
    <div class="card-head" data-toggle="${esc(p.code)}" role="button" tabindex="0" aria-expanded="${!!p.open}" aria-label="${esc(p.code)}: choose index">
      <div class="swatch" style="background:${col}"></div>
      <div class="meta">
        <div class="code">${esc(p.code)} <span class="tag">${c.au} AU</span></div>
        <div class="title" title="${esc(c.title)}">${esc(c.title)}</div>
      </div>
      <div class="card-acts">
        ${starBtn(p.code)}
        <button class="icon-btn sm" data-demote="${esc(p.code)}" title="Move to candidates" aria-label="Move ${esc(p.code)} to candidates">${ic('layers')}</button>
        <button class="icon-btn sm danger" data-remove="${esc(p.code)}" title="Remove from plan" aria-label="Remove ${esc(p.code)} from plan">${ic('x')}</button>
        <span class="chev">${ic('chevron-down')}</span>
      </div>
    </div>
    <div class="card-row">
      ${summary}
      <button class="lockbtn ${p.locked?'on':''}" data-lock="${esc(p.code)}" aria-pressed="${!!p.locked}" title="Keep this index fixed when optimizing">
        ${ic(p.locked?'lock':'unlock')}${p.locked?'Locked':'Lock'}
      </button>
    </div>
    ${opts}
  </div>`;
}

function planHTML(){
  const {plan,pool,auLimit}=state;
  if(!plan.length && !pool.length) return emptyState('plus','Your plan is empty','Import modules, then add them from the Catalog.',
    state.catalog.size?`<button class="btn sm" data-goto="catalog">${ic('arrow-right')}Open Catalog</button>`:`<button class="btn sm primary" data-goto="import">${ic('import')}Import modules</button>`);
  const au=planAU();
  let html=`<div class="sec-h"><span>Taking</span><span class="sp"></span><span class="num ${auLimit&&au>auLimit?'over':''}">${plan.length} module${plan.length===1?'':'s'} · ${au}${auLimit?' / '+auLimit:''} AU</span></div>`;
  html+=plan.length?plan.map(planCardHTML).join(''):`<div class="callout" style="margin-bottom:8px">${ic('info')}<div>Nothing confirmed yet. Use <b>Take</b> in Catalog for modules you're sure of.</div></div>`;
  html+='<div class="sec-gap"></div>';
  html+=`<div class="sec-h"><span>Candidates</span><span class="sp"></span><span class="num">${pool.length?pool.length+' to choose from':''}</span></div>`;
  if(!pool.length){
    html+=`<div class="callout">${ic('layers')}<div>Choosing between electives? Mark them as <b>Candidates</b> in Catalog, say how many you want, and the planner picks the set that fits best. The rest get saved for next round.</div></div>`;
    return html;
  }
  const K=Math.min(Math.max(1,state.pickK),pool.length);
  const fit=maxFitByLimit();
  html+=`<div class="pick-bar">
    <span>Take</span>
    <div class="stepper sm">
      <button data-k="-1" aria-label="Take fewer" ${K<=1?'disabled':''}>${ic('minus')}</button>
      <output aria-live="polite">${K}</output>
      <button data-k="1" aria-label="Take more" ${K>=pool.length?'disabled':''}>${ic('plus')}</button>
    </div>
    <span>of ${pool.length}</span>
    <span class="hspacer"></span>
    <button class="btn sm primary" id="recBtn">${ic('scale')}Recommend</button>
  </div>`;
  if(fit!=null) html+=`<p class="pick-hint">${fit<K?`<span style="color:var(--warn)">Your ${auLimit} AU limit only leaves room for ${fit}.</span>`:`Your ${auLimit} AU limit leaves room for up to ${fit}.`}</p>`;
  else html+='<div style="height:4px"></div>';
  html+=pool.map(code=>{
    const c=state.catalog.get(code);
    return `<div class="cand">
      <div class="swatch" style="background:${state.colorOf[code]}"></div>
      <div class="meta"><div class="code">${esc(code)} <span class="tag">${c.au} AU</span></div><div class="title" title="${esc(c.title)}">${esc(c.title)}</div></div>
      <div class="card-acts">
        ${starBtn(code)}
        <button class="btn sm" data-take="${esc(code)}" title="Move into your plan">${ic('plus')}Take</button>
        <button class="icon-btn sm danger" data-unpool="${esc(code)}" title="Remove candidate" aria-label="Remove ${esc(code)} from candidates">${ic('x')}</button>
      </div>
    </div>`;
  }).join('');
  return html;
}

function catalogHTML(){
  const {catalog,plan,pool,later,catFilter,catSearch}=state;
  if(!catalog.size) return emptyState('import','No modules yet','Import Content of Course pages from STARS Planner to fill your catalog.',
    `<button class="btn sm primary" data-goto="import">${ic('import')}Import modules</button>`);
  const q=catSearch.toLowerCase();
  const inCat=(c,f)=> f==='all' ? true : f==='later' ? later.includes(c.code) : (c.category||'Other')===f;
  let list=[...catalog.values()].filter(c=> !q || c.code.toLowerCase().includes(q)||String(c.title).toLowerCase().includes(q));
  list=list.filter(c=>inCat(c,catFilter));
  list.sort((a,b)=>a.code.localeCompare(b.code));
  const cnt=f=>[...catalog.values()].filter(c=>inCat(c,f)).length;
  const pill=(val,lbl)=>`<button class="fpill ${catFilter===val?'active':''}" data-filter="${val}" aria-pressed="${catFilter===val}">${lbl}<span class="fcount">${cnt(val)}</span></button>`;
  const filters=`<div class="filter-row">${pill('all','All')}${pill('Core','Core')}${pill('MPE','MPE')}${pill('Other','Other')}${later.length||catFilter==='later'?pill('later','Later'):''}</div>`;
  const search=`<div class="field">${ic('search')}<input class="search" id="catSearch" type="search" aria-label="Search modules" placeholder="Search code or title" value="${esc(catSearch)}"></div>`;
  if(!list.length) return search+filters+emptyState('search','No matches','Try another code, title or filter.');
  return search+filters+list.map(c=>{
    const code=c.code;
    const inPlan=plan.some(p=>p.code===code);
    const inPool=pool.includes(code);
    const cat=c.category||'';
    const catSel=`<select class="catsel ${cat?'cat-'+cat:''}" data-setcat="${esc(code)}" aria-label="Category for ${esc(code)}">
      ${['','Core','MPE','Other'].map(v=>`<option value="${v}" ${v===cat?'selected':''}>${v||'Category'}</option>`).join('')}
    </select>`;
    const acts = inPlan ? `<span class="state good">${ic('check')}Taking</span>`
      : inPool ? `<span class="state">${ic('layers')}Candidate</span>`
      : `<button class="icon-btn sm" data-pool="${esc(code)}" title="Add as candidate" aria-label="Add ${esc(code)} as candidate">${ic('layers')}</button>
         <button class="btn sm" data-add="${esc(code)}" title="Add to plan">${ic('plus')}Take</button>`;
    return `<div class="card">
      <div class="card-head">
        <div class="swatch" style="background:${state.colorOf[code]}"></div>
        <div class="meta">
          <div class="code">${esc(code)}</div>
          <div class="title" title="${esc(c.title)}">${esc(c.title)}</div>
        </div>
        <div class="card-acts">
          ${acts}
          <button class="icon-btn sm danger" data-del="${esc(code)}" title="Delete from catalog" aria-label="Delete ${esc(code)} from catalog">${ic('trash')}</button>
        </div>
      </div>
      <div class="card-row">
        ${catSel}
        <span class="tag">${c.au} AU</span>
        <span class="tag">${c.indexes.length} idx</span>
        ${c.exam?`<span class="tag warn">Exam ${esc(c.exam.split(' ')[0])}</span>`:`<span class="tag">No exam</span>`}
        ${later.includes(code)?`<span class="tag accent">${ic('archive')}Next round</span>`:''}
        ${isStar(code)?`<span class="tag pri">${ic('star')}Priority</span>`:''}
      </div>
    </div>`;
  }).join('');
}

/* ---------- Swap Planner ---------- */
function swapHTML(){
  const active=state.plan.filter(p=>p.chosen);
  if(!active.length) return emptyState('arrow-right','Nothing to swap yet','Add modules and pick target indexes in Plan first.');
  const rows=active.map(p=>{
    const c=state.catalog.get(p.code); const col=state.colorOf[p.code];
    const assigned=state.baseline[p.code]||'';
    const target=p.chosen;
    const same=assigned&&assigned===target;
    const opts=c.indexes.map(ix=>`<option value="${esc(ix.index)}"${ix.index===assigned?' selected':''}>${esc(ix.index)}</option>`).join('');
    const tClass=assigned?(same?'same':'diff'):'unset';
    const tLabel=assigned?(same?ic('check')+esc(target):esc(target)):'Target '+esc(target);
    return `<div class="swap-row">
      <div class="swap-swatch" style="background:${col}"></div>
      <div class="swap-meta">
        <div class="swap-code">${esc(p.code)}</div>
        <select class="swap-sel" data-swapcode="${esc(p.code)}" aria-label="Index you currently hold for ${esc(p.code)}">
          <option value="">Current index</option>
          ${opts}
        </select>
      </div>
      <div class="swap-arrow">${ic('arrow-right')}</div>
      <div class="swap-target ${tClass}">${tLabel}</div>
    </div>`;
  }).join('');
  return `<div>
    <p class="swap-intro">Set the index STARS gave you for each module. The planner works out an order to swap into your targets one at a time without clashing.</p>
    <div class="swap-list">${rows}</div>
    <button class="btn primary wide" id="computeSwap" style="margin-top:12px">Get swap order</button>
    <div id="swapResult"></div>
  </div>`;
}

export function renderSwapResult(){
  const el=$('swapResult'); if(!el) return;
  const {order,stuck,noDiff}=computeSwapOrder();
  if(noDiff){el.innerHTML=`<div class="callout swap-ok">${ic('check-circle')}<div>Every module is already on its target index, or no current index is set.</div></div>`;return;}
  let html='<div style="margin-top:16px">';
  if(order.length){
    html+=`<div class="sec-h">Swap in this order</div>`;
    order.forEach(({code,from,to},i)=>{
      const col=state.colorOf[code]||'var(--accent)';
      html+=`<div class="swap-step">
        <div class="swap-step-num" style="background:${col};color:#111">${i+1}</div>
        <div>
          <div class="swap-step-code">${esc(code)}</div>
          <div class="swap-step-detail">${esc(from)} ${ic('arrow-right')} ${esc(to)}</div>
        </div>
      </div>`;
    });
  }
  if(stuck.length){
    html+=`<div class="callout bad" style="margin-top:8px">${ic('alert')}<div><b>These swaps block each other:</b> ${stuck.map(({code,from,to})=>`${esc(code)} (${esc(from)} to ${esc(to)})`).join(', ')}. Drop one of them in STARS temporarily, swap the others, then add it back.</div></div>`;
  }
  html+='</div>';
  el.innerHTML=html;
}

/* ---------- Timetable grid ---------- */
function dayMinutes(){
  const mins=[0,0,0,0,0], hasLec=[false,false,false,false,false];
  for(const p of state.plan){ if(!p.chosen) continue; const ix=getIndex(p.code,p.chosen); if(!ix) continue;
    for(const s of ix.sessions){ if(s.day<5){ if(counts(s)) mins[s.day]+=s.end-s.start; if(isLec(s)) hasLec[s.day]=true; } } }
  return {mins,hasLec};
}
function fmtHrs(m){ return m? (Math.round(m/60*10)/10)+'h' : '0h'; }

// One block per class. STARS lists a class twice when its venue changes partway through
// the semester (LT27 for weeks 1–9, ONLINE for 10–13, say), so rows with the same module,
// type, day and time are merged back into one block that keeps every venue.
function gridItems(clashSet){
  const merged=new Map();
  for(const p of state.plan){
    if(!p.chosen) continue; const ix=getIndex(p.code,p.chosen); if(!ix) continue;
    for(const s of ix.sessions){
      if(s.day>4) continue;
      const key=`${p.code}|${s.type}|${s.day}|${s.start}|${s.end}`;
      let it=merged.get(key);
      if(!it){
        it={code:p.code, chosen:p.chosen, col:state.colorOf[p.code], type:s.type, day:s.day, start:s.start, end:s.end,
          weeks:new Set(), venues:[], isClash:false, optional:!counts(s)};
        merged.set(key,it);
      }
      s.weeks.forEach(w=>it.weeks.add(w));
      const v=it.venues.find(x=>x.v===s.venue);
      if(v) v.w.push(...s.weeks); else it.venues.push({v:s.venue, w:[...s.weeks]});
      if(clashSet.has(p.code+'|'+p.chosen+'|'+s.day+'|'+s.start)) it.isClash=true;
    }
  }
  return [...merged.values()].map(it=>{
    it.weeks=[...it.weeks].sort((a,b)=>a-b);
    it.venues.forEach(x=>x.w.sort((a,b)=>a-b));
    it.venues.sort((a,b)=>a.w[0]-b.w[0]);
    return it;
  });
}

// Overlapping classes on a day sit side by side in columns instead of on top of each other.
function layoutDay(items){
  items.sort((a,b)=>a.start-b.start || b.end-a.end);
  let cluster=[], colEnds=[], clusterEnd=-1;
  const close=()=>{ cluster.forEach(it=>it.ncols=colEnds.length); cluster=[]; colEnds=[]; };
  for(const it of items){
    if(it.start>=clusterEnd) close();
    let c=colEnds.findIndex(e=>e<=it.start);
    if(c<0){ c=colEnds.length; colEnds.push(0); }
    colEnds[c]=it.end; it.col_=c;
    cluster.push(it); clusterEnd=Math.max(clusterEnd,it.end);
  }
  close();
}

export function renderGrid(){
  const head=$('ttHead'); const body=$('ttBody');
  const todayIdx=(new Date().getDay()+6)%7; // Mon=0
  const {mins,hasLec}=dayMinutes();
  head.innerHTML='<div class="axis-h"></div>'+DAYS.map((d,i)=>{
    const free = mins[i]===0;
    const lecOnly = free && hasLec[i];
    const cls = free ? (lecOnly?'free lec':'free') : '';
    const label = mins[i]>0 ? fmtHrs(mins[i]) : (lecOnly?'Lec only':'Free');
    return `<div class="day ${i===todayIdx?'today':''}"><b>${d}</b><span class="dayhrs ${cls}">${label}</span></div>`;
  }).join('');
  const wk=$('wkHrs'); if(wk) wk.innerHTML=`<b>${fmtHrs(mins.reduce((a,b)=>a+b,0))}</b> / week`;

  const conf=clashReport();
  const clashSet=new Set();
  conf.forEach(([a,b])=>{ clashSet.add(a.code+'|'+a.idx+'|'+a.day+'|'+a.start); clashSet.add(b.code+'|'+b.idx+'|'+b.day+'|'+b.start); });
  const items=gridItems(clashSet);

  // Hours shown: 08:00–18:00 at least, stretched to fit the earliest and latest class.
  const gStart=Math.min(GRID_START, ...items.map(it=>Math.floor(it.start/60)*60));
  const gEnd=Math.max(1080, ...items.map(it=>Math.ceil(it.end/60)*60));

  let axis='<div class="axis">';
  for(let m=gStart;m<gEnd;m+=60) axis+=`<div class="hr"><span>${fmtMin(m)}</span></div>`;
  axis+='</div>';
  let cols='';
  for(let d=0;d<5;d++){
    let hrs=''; for(let m=gStart;m<gEnd;m+=60) hrs+='<div class="hr"></div>';
    cols+=`<div class="daycol ${d===todayIdx?'today':''}" data-day="${d}">${hrs}</div>`;
  }
  body.innerHTML=axis+cols;
  const colEls=[...body.querySelectorAll('.daycol')];

  for(let d=0;d<5;d++){
    const dayItems=items.filter(it=>it.day===d);
    layoutDay(dayItems);
    for(const it of dayItems){
      const {code,chosen,col}=it;
      const top=(it.start-gStart)*PX_PER_MIN;
      const h=(it.end-it.start)*PX_PER_MIN-3;
      const wl=weekLabel(it.weeks);
      const venue=it.venues.map(x=>x.v).filter(Boolean).join(' / ');
      const venueTip=it.venues.length>1
        ? it.venues.map(x=>`${x.v} (${weekLabel(x.w)||'all weeks'})`).join(', ')
        : venue;
      const div=document.createElement('div');
      div.className='block'+(it.isClash?' clash':'')+(it.optional?' optional':'')+(h<40?' compact':'');
      div.title=`${code} ${sessAbbr(it.type)} · index ${chosen}\n${DAYFULL[d]} ${fmtMin(it.start)}–${fmtMin(it.end)}`
        +(venueTip?`\n${venueTip}`:'')+(wl?`\nWeeks ${it.weeks.join(', ')}`:'')+(it.optional?'\nLecture: ignored in hours and constraints':'');
      div.style.top=top+'px'; div.style.height=h+'px';
      div.style.left=`calc(${it.col_*100/it.ncols}% + 3px)`;
      div.style.width=`calc(${100/it.ncols}% - 6px)`;
      div.style.background=hexA(col,.2); div.style.borderColor=hexA(col,.35); div.style.borderLeftColor=col;
      const wkBadge=wl?`<span class="bk-wk" style="color:${inkOf(col)};background:${hexA(col,.22)}">${esc(wl)}</span>`:'';
      div.innerHTML = it.ncols>1
        // Side-by-side blocks are narrow: give the code its own line.
        ? `<div class="bk-row1"><span class="bk-code" style="color:${inkOf(col)}">${esc(code)}</span></div>
           <div class="bk-row1"><span class="bk-kind">${sessAbbr(it.type)}</span>${wkBadge}</div>
           <div class="bk-type">${esc(chosen)}${venue?' · '+esc(venue):''}</div>`
        : `<div class="bk-row1">
             <span class="bk-code" style="color:${inkOf(col)}">${esc(code)}</span>
             <span class="bk-kind">${sessAbbr(it.type)}</span>${wkBadge}
           </div>
           <div class="bk-type">${esc(chosen)}${venue?' · '+esc(venue):''}</div>`;
      colEls[d].appendChild(div);
    }
  }
}

/* ---------- Theme picker ---------- */
export function buildThemePicker(){
  const list=$('themeList'); if(!list) return;
  const themes=Object.entries(allThemes());
  const opt=([key,t])=>`<div class="theme-opt-wrap">
    <button class="theme-opt ${key===state.currentTheme?'cur':''}" data-tid="${esc(key)}" aria-pressed="${key===state.currentTheme}" aria-label="${esc(t.name)} theme">
      <span class="theme-prev" style="background:${t['--bg']};border-color:${t['--line']}" aria-hidden="true">
        <span class="tp-panel" style="background:${t['--panel']};border-right:1px solid ${t['--line']}"></span>
        <span class="tp-line" style="left:6px;top:8px;width:20%;background:${t['--ink']}"></span>
        <span class="tp-line" style="left:6px;top:17px;width:14%;background:${t['--mut']}"></span>
        <span class="tp-line" style="left:40%;top:22px;width:26%;background:${t['--accent']};opacity:.35;height:12px;border-radius:3px"></span>
        <span class="tp-dots"><i style="background:${t['--good']}"></i><i style="background:${t['--warn']}"></i><i style="background:${t['--bad']}"></i></span>
        <span class="tp-btn" style="background:${t['--accent']}"></span>
      </span>
      <span class="theme-meta"><span class="theme-oname">${esc(t.name)}</span><span class="theme-check">${ic('check')}</span></span>
    </button>
    ${themes.length>1?`<button class="theme-del" data-deltheme="${esc(key)}" title="Delete theme" aria-label="Delete ${esc(t.name)} theme">${ic('trash')}</button>`:''}
  </div>`;
  const custom=themes.filter(([k])=>!BUILTIN_THEMES[k]);
  const builtIn=themes.filter(([k])=>BUILTIN_THEMES[k]);
  const group=(title,items)=>items.length?`<div class="theme-group">${title}</div><div class="theme-grid">${items.map(opt).join('')}</div>`:'';
  list.innerHTML=group('Yours',custom)
    +group('Dark',builtIn.filter(([,t])=>!isLightTheme(t)))
    +group('Light',builtIn.filter(([,t])=>isLightTheme(t)));
  // Picking a theme previews it live; the menu stays open so you can compare.
  list.querySelectorAll('.theme-opt').forEach(el=>el.onclick=()=>{
    applyTheme(el.dataset.tid);
    list.querySelectorAll('.theme-opt').forEach(x=>{const on=x.dataset.tid===el.dataset.tid; x.classList.toggle('cur',on); x.setAttribute('aria-pressed',on);});
  });
  list.querySelectorAll('[data-deltheme]').forEach(btn=>btn.onclick=e=>{
    e.stopPropagation();
    const key=btn.dataset.deltheme;
    const t=allThemes()[key]; const wasCurrent=state.currentTheme===key;
    if(!deleteTheme(key)) return;
    buildThemePicker();
    toast(`Deleted the ${t.name} theme.`,{actions:[{label:'Undo', fn:()=>{
      if(BUILTIN_THEMES[key]) state.removedThemes=state.removedThemes.filter(k=>k!==key);
      else state.customThemes[key]=t;
      if(wasCurrent) applyTheme(key); else save();
      buildThemePicker();
    }}]});
  });
}

/* ---------- Optimize modal: priorities + constraints ---------- */
function timeOptions(current){
  let h=''; for(let m=480;m<=1290;m+=30) h+=`<option value="${m}" ${m===current?'selected':''}>${fmtMin(m)}</option>`;
  return h;
}
export function buildOptControls(){
  const stars=state.starred.filter(c=>state.plan.some(p=>p.code===c)||state.pool.includes(c));
  $('priNote').innerHTML=stars.length?`<div class="pri-note">${ic('star')}<span>Planned first: <b>${stars.map(esc).join(', ')}</b>. ${stars.length>1?'Their timetables are':'Its timetable is'} ranked by these priorities before everything else.</span></div>`:'';
  const cl=$('critList');
  cl.innerHTML=state.criteria.map((c,i)=>`
    <div class="crit ${c.enabled?'on':''}">
      <button class="crit-ck" data-ckey="${c.key}" role="checkbox" aria-checked="${c.enabled}" aria-label="${CRIT_DEFS[c.key].label}">${c.enabled?ic('check'):''}</button>
      <span class="crit-lbl">${CRIT_DEFS[c.key].label}${CRIT_DEFS[c.key].hint?`<small>${CRIT_DEFS[c.key].hint}</small>`:''}</span>
      <span class="crit-pri">${c.enabled?('P'+(activeRank(c.key))):''}</span>
      <button class="crit-mv" data-up="${i}" ${i===0?'disabled':''} aria-label="Move up">${ic('chevron-up')}</button>
      <button class="crit-mv" data-dn="${i}" ${i===state.criteria.length-1?'disabled':''} aria-label="Move down">${ic('chevron-down')}</button>
    </div>`).join('');
  cl.querySelectorAll('[data-ckey]').forEach(b=>b.onclick=()=>{const c=state.criteria.find(x=>x.key===b.dataset.ckey);c.enabled=!c.enabled;save();buildOptControls();});
  cl.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{const i=+b.dataset.up;[state.criteria[i-1],state.criteria[i]]=[state.criteria[i],state.criteria[i-1]];save();buildOptControls();});
  cl.querySelectorAll('[data-dn]').forEach(b=>b.onclick=()=>{const i=+b.dataset.dn;[state.criteria[i+1],state.criteria[i]]=[state.criteria[i],state.criteria[i+1]];save();buildOptControls();});
  $('consMin').innerHTML='<option value="0">Any time</option>'+timeOptions(state.cons.minStart||0);
  $('consMin').value=state.cons.minStart||0;
  $('consMax').innerHTML='<option value="1440">Any time</option>'+timeOptions(state.cons.maxEnd||1440);
  $('consMax').value=state.cons.maxEnd||1440;
  $('consMin').onchange=()=>{state.cons.minStart=+$('consMin').value;save();};
  $('consMax').onchange=()=>{state.cons.maxEnd=+$('consMax').value;save();};
  $('freeDays').innerHTML=DAYS.map((d,i)=>`<button class="fday ${state.cons.freeDays.includes(i)?'on':''}" data-fd="${i}" aria-pressed="${state.cons.freeDays.includes(i)}">${d}</button>`).join('');
  $('freeDays').querySelectorAll('[data-fd]').forEach(b=>b.onclick=()=>{const i=+b.dataset.fd;const k=state.cons.freeDays.indexOf(i);if(k<0)state.cons.freeDays.push(i);else state.cons.freeDays.splice(k,1);save();buildOptControls();});
}
