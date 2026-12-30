// Original SeatProof engine. No third-party runtime code or services.
export function validate(d) {
  const integer=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  if(!d||!Array.isArray(d.centers)||!Array.isArray(d.households))throw Error('Centers and households must be arrays.');
  if(!integer(d.centers.length,1,5)||!integer(d.households.length,1,8))throw Error('Use 1–5 centers and 1–8 households.');
  if(!integer(d.maxAgeMinutes,1,240))throw Error('Freshness limit must be 1–240 minutes.');
  for(const list of [d.centers,d.households]) {
    if(new Set(list.map(x=>x.id)).size!==list.length)throw Error('IDs must be unique.');
    for(const x of list)if(typeof x.id!=='string'||!/^[-\w]{1,24}$/.test(x.id))throw Error('Use simple IDs of at most 24 characters.');
  }
  for(const c of d.centers){
    if(typeof c.name!=='string'||!c.name.trim()||c.name.length>80)throw Error('Center names must contain 1–80 characters.');
    if(!integer(c.capacity,0,50))throw Error('Capacity must be 0–50 whole seats.');
    if(!Number.isFinite(Date.parse(c.verifiedAt)))throw Error('Use a valid verification timestamp.');
    if(['open','stepFree','pets'].some(k=>typeof c[k]!=='boolean'))throw Error('Center conditions must be true or false.');
  }
  for(const h of d.households){
    if(!integer(h.size,1,12))throw Error('Household size must be 1–12 people.');
    if(['stepFree','pets'].some(k=>typeof h[k]!=='boolean'))throw Error('Household needs must be true or false.');
    if(!h.minutes||typeof h.minutes!=='object'||Array.isArray(h.minutes))throw Error('Each household needs a travel-time object.');
    for(const t of Object.values(h.minutes))if(!integer(t,0,240))throw Error('Travel times must be 0–240 whole minutes.');
  }
  return d;
}
// One shared definition of verification age, so the cards and the planner can never disagree.
export function verification(c,d,now=Date.now()) {
  const verifiedMs=Date.parse(c.verifiedAt),age=(now-verifiedMs)/60000;
  const state=age>d.maxAgeMinutes?'expired':age< -1?'future':'fresh';
  return {state,age,minutesLeft:(verifiedMs+d.maxAgeMinutes*60000-now)/60000,validFrom:verifiedMs-60000,expiresAfter:verifiedMs+d.maxAgeMinutes*60000};
}
// Next moment (ms epoch) at which any center changes verification state, or null.
export function nextVerificationChange(d,now=Date.now()) {
  const times=[];
  for(const c of d.centers){const v=verification(c,d,now);if(v.state==='fresh')times.push(v.expiresAfter+1);else if(v.state==='future')times.push(v.validFrom+1);}
  const later=times.filter(t=>t>now);return later.length?Math.min(...later):null;
}
export function barriers(h,c,d,now=Date.now()) {
  const r=[]; const v=verification(c,d,now);
  if(!c.open)r.push('closed');
  if(v.state==='expired')r.push('verification expired');
  if(v.state==='future')r.push('verification is in the future');
  if(h.stepFree&&!c.stepFree)r.push('no step-free entry');
  if(h.pets&&!c.pets)r.push('pets not accepted');
  if(!Object.hasOwn(h.minutes,c.id))r.push('travel time not checked');
  return r;
}
export function plan(data,{now=Date.now(),greedy=false}={}) {
  validate(data);if(!Number.isFinite(now))throw Error('Invalid planning time.');
  const {centers,households}=data;
  const options=households.map(h=>centers.map((c,i)=>({i,m:h.minutes[c.id]})).filter(x=>!barriers(h,centers[x.i],data,now).length).sort((a,b)=>a.m-b.m||a.i-b.i));
  const caps=centers.map(c=>c.capacity),choice=Array(households.length).fill(-1);
  const remaining=households.map((_,i)=>households.slice(i).reduce((n,h)=>n+h.size,0));
  let best={people:-1,families:-1,personMinutes:Infinity,choice:[...choice]},visited=0;
  const better=(p,f,t)=>p>best.people||(p===best.people&&(f>best.families||(f===best.families&&t<best.personMinutes)));
  function search(i,p,f,t){
    visited++;
    if(i===households.length){if(better(p,f,t))best={people:p,families:f,personMinutes:t,choice:[...choice]};return;}
    if(p+remaining[i]<best.people)return;
    const h=households[i];
    for(const o of options[i])if(caps[o.i]>=h.size){
      choice[i]=o.i;caps[o.i]-=h.size;search(i+1,p+h.size,f+1,t+h.size*o.m);caps[o.i]+=h.size;
      if(greedy)return;
    }
    choice[i]=-1;search(i+1,p,f,t);
  }
  search(0,0,0,0);
  const assigned=households.map((h,i)=>({household:h.id,people:h.size,center:best.choice[i]<0?null:centers[best.choice[i]].id,minutes:best.choice[i]<0?null:h.minutes[centers[best.choice[i]].id],reason:best.choice[i]>=0?'All checked constraints met.':centers.map((c,j)=>{const blocks=barriers(h,c,data,now);const free=c.capacity-best.choice.reduce((n,k,x)=>n+(k===j?households[x].size:0),0);return `${c.name}: ${blocks.length?blocks.join(', '):`${free} ${free===1?'seat':'seats'} remain; household needs ${h.size}`}`;}).join('; ')}));
  return {mode:greedy?'Arrival-order nearest feasible':'Exact capacity-aware search',generatedAt:new Date(now).toISOString(),...best,choice:undefined,totalPeople:households.reduce((n,h)=>n+h.size,0),assigned,centers:centers.map((c,i)=>({id:c.id,name:c.name,capacity:c.capacity,used:assigned.filter(a=>a.center===c.id).reduce((n,a)=>n+a.people,0),verification:verification(c,data,now).state,open:c.open})),visited};
}
export function fixture(now=Date.now()){
  return {label:'Fictional heatwave drill · no real residents or facilities',maxAgeMinutes:30,centers:[
    {id:'A',name:'Library',capacity:3,stepFree:true,pets:false,open:true,verifiedAt:new Date(now-5*60000).toISOString()},
    {id:'B',name:'Sports hall',capacity:4,stepFree:false,pets:true,open:true,verifiedAt:new Date(now-8*60000).toISOString()},
    {id:'C',name:'Community room',capacity:2,stepFree:true,pets:true,open:true,verifiedAt:new Date(now-2*60000).toISOString()}],households:[
    {id:'H1',size:2,stepFree:false,pets:false,minutes:{A:4,B:10,C:8}},
    {id:'H2',size:3,stepFree:true,pets:false,minutes:{A:6,B:8,C:14}},
    {id:'H3',size:1,stepFree:false,pets:true,minutes:{A:5,B:10,C:4}},
    {id:'H4',size:3,stepFree:false,pets:false,minutes:{A:12,B:6,C:14}}]};
}

const plural=(n,one,many)=>`${n} ${n===1?one:many}`;
// Plain-language summary of what a change did to the plan (used for the live status bar).
export function describeChange(prev,next,cause){
  const total=next.totalPeople,name=id=>next.centers.find(c=>c.id===id)?.name??id;
  const head=prev?`${cause?cause+': ':''}${next.people}/${total} placed (was ${prev.people}/${prev.totalPeople}).`:'people placed.';
  const waiting=next.assigned.filter(a=>!a.center);
  const parts=[waiting.length?`Waiting: ${waiting.map(a=>`${a.household} (${a.people})`).join(', ')}.`:'Nobody is waiting.'];
  if(prev){const moved=next.assigned.filter(a=>a.center&&prev.assigned.find(p=>p.household===a.household)?.center!==a.center&&prev.assigned.find(p=>p.household===a.household)?.center);if(moved.length)parts.push(`Moved: ${moved.map(a=>`${a.household} to ${name(a.center)}`).join(', ')}.`);
    if(next.people===prev.people&&JSON.stringify(prev.assigned.map(a=>a.center))===JSON.stringify(next.assigned.map(a=>a.center)))return `${cause?cause+': ':''}plan unchanged, ${next.people}/${total} placed. ${parts[0]}`;}
  return head+' '+parts.join(' ');
}
export {plural};
