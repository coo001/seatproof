import {fixture,plan,verification,nextVerificationChange,describeChange,plural} from './engine.mjs';
let data=fixture(),lastReport,prevPlan=null,prevStates=null,jsonDirty=false,timer=null;
const $=id=>document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock=t=>new Date(t).toLocaleTimeString('en-GB',{hour12:false,timeZoneName:'short'});
const typing=()=>document.activeElement?.matches('textarea,input[type=number],input[type=text]');
const rel=m=>{const a=Math.abs(m);return a<1?'under 1 min':plural(Math.floor(a),'min','min');};

function verifyText(c,v){
  if(v.state==='expired')return {cls:'warning',label:'EXPIRED',text:`${Math.ceil(v.age)} min ago (limit ${data.maxAgeMinutes} min). Excluded from the plan.`,btn:'Confirm now'};
  if(v.state==='future')return {cls:'warning',label:'FUTURE TIME',text:`stamped ${rel(v.age)} ahead of this device clock. Excluded from the plan.`,btn:'Confirm now'};
  return {cls:'',label:'Checked',text:`${rel(v.age)} ago · valid for ${rel(Math.max(0,v.minutesLeft))} more`,btn:'Mark stale'};
}
function focusKey(){const a=document.activeElement;return a&&a.dataset&&a.dataset.key?a.dataset.key:null;}
function restoreFocus(key){if(!key)return;const el=document.querySelector(`[data-key="${key}"]`);if(el)el.focus({preventScroll:true});}

function render(cause){
  const key=focusKey();
  try{
    const start=performance.now(),now=Date.now(),p=plan(data,{now}),g=plan(data,{now,greedy:true});
    $('error').hidden=true;$('served').textContent=p.people;$('total').textContent=p.totalPeople;
    $('comparison').textContent=`Nearest-first drill: ${g.people}/${g.totalPeople} people. Capacity-aware plan: ${p.people}/${p.totalPeople}.`;
    const missing=p.totalPeople-p.people;
    $('shortfall').textContent=missing===0?'All households placed in this proposal. Confirm before handoff.':`${plural(missing,'person still needs','people still need')} a compatible place. Do not treat this as a complete plan.`;
    $('shortfall').className=missing===0?'good':'warning';
    // Verification changes that happened because time passed (not because of a click) are named in the status bar.
    const states=data.centers.map(c=>verification(c,data,now).state);
    let why=cause;
    if(!why&&prevStates){const ch=data.centers.map((c,i)=>states[i]!==prevStates[i]?`${c.name} verification ${states[i]==='fresh'?'is valid again':states[i]==='expired'?'expired':'is in the future'}`:null).filter(Boolean);if(ch.length)why='Time passed. '+ch.join('; ');}
    const msg=describeChange(prevPlan,p,why),changed=!!prevPlan&&(why||prevPlan.people!==p.people);
    $('cbScore').textContent=`${p.people}/${p.totalPeople}`;
    if(!prevPlan||changed){$('cbText').textContent=msg;const bar=$('changebar');bar.classList.remove('flash');void bar.offsetWidth;if(prevPlan)bar.classList.add('flash');}
    prevPlan=p;prevStates=states;

    $('centers').innerHTML=data.centers.map((c,i)=>{const usage=p.centers[i],v=verification(c,data,now),t=verifyText(c,v);
      return `<article class="center"><div class="center-head"><h4>${esc(c.name)}</h4><label class="switch"><input type="checkbox" aria-label="${esc(c.name)}: open" data-key="open-${i}" data-type="open" data-i="${i}" ${c.open?'checked':''}> Open</label></div><p class="tags">${c.stepFree?'Step-free':'Stairs'} · ${c.pets?'Pets accepted':'No pets'}</p><div class="capacity"><label>Available seats <input aria-label="${esc(c.name)}: available seats" data-key="cap-${i}" data-type="capacity" data-i="${i}" type="number" min="0" max="50" value="${c.capacity}"></label><span>${usage.used} proposed / ${c.capacity} ${c.capacity===1?'seat':'seats'}</span></div><meter class="bar" aria-label="${esc(c.name)} proposed occupancy" min="0" max="${Math.max(1,c.capacity)}" value="${usage.used}"></meter><p class="fresh ${t.cls}"><span><strong>${t.label}</strong> · ${t.text}</span><button data-key="verify-${i}" data-type="verify" data-i="${i}" aria-label="${esc(c.name)}: ${t.btn==='Mark stale'?'mark verification stale':'confirm verification now'}">${t.btn}</button></p></article>`;}).join('');
    $('households').innerHTML=data.households.map((h,i)=>`<fieldset class="household"><legend>${esc(h.id)}</legend><label>People <input aria-label="${esc(h.id)}: people" data-key="size-${i}" data-type="size" data-i="${i}" type="number" min="1" max="12" value="${h.size}"></label><label><input aria-label="${esc(h.id)}: needs step-free entry" data-key="stepFree-${i}" data-type="stepFree" data-i="${i}" type="checkbox" ${h.stepFree?'checked':''}> Step-free needed</label><label><input aria-label="${esc(h.id)}: has a pet" data-key="pets-${i}" data-type="pets" data-i="${i}" type="checkbox" ${h.pets?'checked':''}> With pet</label><div class="minutes">${data.centers.map((c,j)=>`<label>To ${esc(c.name)} <input aria-label="${esc(h.id)}: minutes to ${esc(c.name)}" data-key="min-${i}-${j}" data-type="minutes" data-i="${i}" data-j="${j}" type="number" min="0" max="240" placeholder="not checked" value="${Object.hasOwn(h.minutes,c.id)?h.minutes[c.id]:''}"> min</label>`).join('')}</div></fieldset>`).join('');
    $('assignments').innerHTML=p.assigned.map(a=>{const h=data.households.find(x=>x.id===a.household);const needs=[h.stepFree&&'Step-free needed',h.pets&&'Pet space needed'].filter(Boolean);
      return `<article class="assignment"><div><strong>${esc(a.household)}</strong><span>${plural(a.people,'person','people')}</span><span class="needs">${needs.length?needs.join(' · '):''}</span></div><div><strong>${a.center?esc(data.centers.find(c=>c.id===a.center).name):'WAITING / no compatible place'}</strong><p>${a.center?`${a.minutes} min estimate · household stays together`:esc(a.reason)}</p></div></article>`;}).join('');
    $('audit').textContent=`${p.visited} search states · ${(performance.now()-start).toFixed(1)} ms · calculated ${clock(now)}. The clock keeps checking verification ages; center verification is only renewed by "Confirm now".`;
    lastReport={notice:'FICTIONAL DRILL. NOT A RESERVATION OR EMERGENCY DISPATCH.',scenario:data,plan:p,baseline:g};
    $('report').textContent=JSON.stringify(lastReport,null,2);
    if(!jsonDirty&&document.activeElement!==$('json'))$('json').value=JSON.stringify(data,null,2);
    schedule(now);
  }catch(e){$('error').hidden=false;$('error').textContent=e.message;}
  restoreFocus(key);
}
// Re-render exactly when a center's verification flips (expiry or future time becoming valid), plus a slow tick for the minute counters.
function schedule(now){
  clearTimeout(timer);const nxt=nextVerificationChange(data,now);
  const wait=Math.min(nxt?Math.max(50,nxt-now+50):30000,30000);
  timer=setTimeout(()=>{if(typing()){schedule(Date.now());return;}render();},wait);
}
function fail(err){$('error').hidden=false;$('error').textContent=err.message;}
document.addEventListener('change',e=>{
  const t=e.target,k=t.dataset.type;if(!k||k==='verify')return;const i=Number(t.dataset.i),old=structuredClone(data);let cause='';
  if(k==='open'){data.centers[i].open=t.checked;cause=`${data.centers[i].name} ${t.checked?'opened':'closed'}`;}
  else if(k==='capacity'){data.centers[i].capacity=t.valueAsNumber;cause=`${data.centers[i].name} seats set to ${t.value}`;}
  else if(k==='size'){data.households[i].size=t.valueAsNumber;cause=`${data.households[i].id} size set to ${t.value}`;}
  else if(k==='minutes'){const h=data.households[i],c=data.centers[Number(t.dataset.j)];if(t.value==='')delete h.minutes[c.id];else h.minutes[c.id]=t.valueAsNumber;cause=`${h.id} to ${c.name}: ${t.value===''?'travel time cleared':t.value+' min'}`;}
  else{data.households[i][k]=t.checked;cause=`${data.households[i].id} ${k==='stepFree'?'step-free need':'pet'} ${t.checked?'added':'removed'}`;}
  try{plan(data);setTimeout(()=>render(cause),0);}catch(err){data=old;setTimeout(()=>{render();fail(err);},0);}  // deferred so a Tab out of an edited box lands on the next control, not <body>
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.dataset.type!=='verify')return;
  const c=data.centers[Number(b.dataset.i)],v=verification(c,data);
  if(v.state==='fresh'){c.verifiedAt=new Date(Date.now()-(data.maxAgeMinutes+30)*60000).toISOString();render(`${c.name} marked stale`);}
  else{c.verifiedAt=new Date().toISOString();render(`${c.name} confirmed just now`);}
});
$('json').addEventListener('input',()=>{jsonDirty=true;});
$('reset').onclick=()=>{data=fixture();jsonDirty=false;prevStates=null;render('Drill reset');};
$('confirmAll').onclick=()=>{const t=new Date().toISOString();data.centers.forEach(c=>c.verifiedAt=t);render('All centers confirmed just now');};
$('apply').onclick=()=>{try{const next=JSON.parse($('json').value);plan(next);data=next;jsonDirty=false;prevStates=null;render('Imported drill applied');}catch(e){fail(e);}};
$('export').onclick=()=>{render();const text=JSON.stringify(lastReport,null,2),b=new Blob([text],{type:'application/json'}),url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download='seatproof-handoff.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('exportNote').textContent=`Downloaded seatproof-handoff.json (${(b.size/1024).toFixed(1)} KB) at ${clock(Date.now())}. It reflects the plan shown now.`;};
render();
