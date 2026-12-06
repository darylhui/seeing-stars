export const $ = id => document.getElementById(id);

// Inline icon from the SVG sprite in index.html.
export const ic = (name, cls='') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// Escape text from imported files before it goes into innerHTML.
export const esc = s => String(s==null?'':s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

/* ----- Toast: one message at a time, with optional action buttons ----- */
let toastTimer = null;
export function toast(msg, {actions=[], tone='', timeout}={}){
  const host=$('toasts'); host.innerHTML=''; clearTimeout(toastTimer);
  const el=document.createElement('div'); el.className='toast '+tone; el.setAttribute('role','status');
  const span=document.createElement('span'); span.textContent=msg; el.appendChild(span);
  const dismiss=()=>{ clearTimeout(toastTimer); el.remove(); };
  actions.forEach((a,i)=>{
    const b=document.createElement('button'); b.textContent=a.label; if(i===0) b.className='act';
    b.onclick=()=>{ dismiss(); a.fn(); }; el.appendChild(b);
  });
  const x=document.createElement('button'); x.className='tx'; x.setAttribute('aria-label','Dismiss'); x.innerHTML=ic('x'); x.onclick=dismiss; el.appendChild(x);
  host.appendChild(el);
  toastTimer=setTimeout(dismiss, timeout || (actions.length?9000:4000));
  el.onmouseenter=()=>clearTimeout(toastTimer);
  el.onmouseleave=()=>{ toastTimer=setTimeout(dismiss,2500); };
}
