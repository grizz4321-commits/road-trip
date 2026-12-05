'use strict';
/* Are We There Yet? All data stays on this phone (localStorage). Outside services only see
   search text, the start and end of a trip, and points along the route. */
if(window.top!==window.self){
  /* Refuse to run inside someone else's page (clickjacking guard). */
  document.body.replaceChildren();
  const a=document.createElement('a');a.href=location.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open Are We There Yet? in its own tab';
  document.body.append(a);
}else{
const $=id=>document.getElementById(id);
const f1=n=>n.toFixed(1);
const MI=1609.344;
const rng=seed=>{let s=seed%2147483646+1;return()=>(s=s*16807%2147483647)/2147483647;};
const KINDS=new Set(['home','town','city','bridge','tower','wind','lake','plane','stadium','peak','castle','light','fun','goal']);
const DRIVERS=['pup','kitty','dino'];
const fin=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
const str=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';
const okLL=(lat,lon)=>fin(lat,-90,90)&&fin(lon,-180,180);
const MAXPTS=20000;
/* Everything read back from storage or from the internet is checked here before use. */
function cleanPlace(p){
  if(!p||typeof p!=='object')return null;
  const lat=+p.lat,lon=+p.lon;if(!okLL(lat,lon))return null;
  const name=str(p.name,80)||'Place';
  return {name,nick:str(p.nick,26)||name.slice(0,26),full:str(p.full,300)||name,lat,lon};
}
function thin(c){if(c.length<=MAXPTS)return c;const step=c.length/MAXPTS,out=[];for(let i=0;i<MAXPTS;i++)out.push(c[Math.floor(i*step)]);out.push(c[c.length-1]);return out;}
function cleanTrip(t){
  if(!t||typeof t!=='object'||!Array.isArray(t.c)||t.c.length<2||t.c.length>MAXPTS+1)return null;
  const c=[];
  for(const q of t.c){if(!Array.isArray(q)||!okLL(q[0],q[1]))return null;c.push([q[0],q[1]]);}
  if(!Array.isArray(t.dest)||!okLL(t.dest[0],t.dest[1])||!fin(t.total,.01,20000))return null;
  const total=t.total;
  const stops=(Array.isArray(t.stops)?t.stops:[]).filter(x=>x&&KINDS.has(x.k)&&fin(x.m,0,total)).slice(0,10)
    .map(x=>({n:str(x.n,80)||'Stop',k:x.k,m:x.m,look:str(x.look,160)||'Look out your window!'}));
  return {to:str(t.to,26)||'Our trip',full:str(t.full,300),dest:[t.dest[0],t.dest[1]],c,total,
    dur:fin(t.dur,1,1e7)?t.dur:total*65,stops,mi:fin(t.mi,0,total)?t.mi:0,
    mode:t.mode==='fake'||t.mode==='gps'?t.mode:null,said:Array.isArray(t.said)?t.said.filter(Number.isInteger).slice(0,20):[],
    half:t.half===true,almost:t.almost===true,arrived:t.arrived===true,trav:DRIVERS.includes(t.trav)?t.trav:'pup'};
}
const loadRecent=()=>(Array.isArray(store.get('awty-recent',[]))?store.get('awty-recent',[]):[]).map(cleanPlace).filter(Boolean).slice(0,6);
const loadTrip=()=>cleanTrip(store.get('awty-trip',null));
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v,(key,val)=>key==='cum'?undefined:val));}catch(e){}}};

/* ---------- geography helpers ---------- */
function hav(a,b){const R=6371008,t=Math.PI/180,dl=(b[0]-a[0])*t,dn=(b[1]-a[1])*t;const h=Math.sin(dl/2)**2+Math.cos(a[0]*t)*Math.cos(b[0]*t)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));}
function cumOf(c){const out=[0];for(let i=1;i<c.length;i++)out[i]=out[i-1]+hav(c[i-1],c[i]);return out;}
function project(c,cum,lat,lon,i0,i1){
  const kx=111320*Math.cos(lat*Math.PI/180),ky=110540;
  let best={off:Infinity,d:0,i:0};
  i0=Math.max(0,i0|0);i1=Math.min(c.length-1,i1|0);
  for(let i=i0;i<i1;i++){
    const ax=(c[i][1]-lon)*kx,ay=(c[i][0]-lat)*ky,bx=(c[i+1][1]-lon)*kx,by=(c[i+1][0]-lat)*ky;
    const vx=bx-ax,vy=by-ay,L2=vx*vx+vy*vy;
    let u=L2?-(ax*vx+ay*vy)/L2:0;u=Math.max(0,Math.min(1,u));
    const px=ax+vx*u,py=ay+vy*u,off=Math.hypot(px,py);
    if(off<best.off)best={off,d:cum[i]+(cum[i+1]-cum[i])*u,i};
  }
  return best;
}
async function getJSON(url,opt={},ms=25000){
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),ms);
  try{
    const r=await fetch(url,{...opt,signal:ac.signal,credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin',redirect:'error'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    return await r.json();
  }
  finally{clearTimeout(tm);}
}
function here(timeout=15000){
  return new Promise((res,rej)=>{
    if(!navigator.geolocation)return rej(new Error('This phone does not share location with the browser.'));
    navigator.geolocation.getCurrentPosition(p=>{lastLoc=[p.coords.latitude,p.coords.longitude];res(lastLoc);},e=>rej(new Error(e.code===1?'Location is blocked. Allow location for this site, or pick "Somewhere else".':'Could not get a GPS fix. Try again outside, or pick "Somewhere else".')),{enableHighAccuracy:true,timeout,maximumAge:60000});
  });
}
let lastLoc=null;

/* ---------- setup screen ---------- */
let dest=null,from=null,trav=store.get('awty-driver','pup'),trip=null;
if(!DRIVERS.includes(trav))trav='pup';
const statusEl=$('status');
function status(msg,err){statusEl.textContent=msg||'';statusEl.className='status'+(err?' err':'');}

async function search(q){
  let url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q='+encodeURIComponent(q);
  if(lastLoc)url+=`&viewbox=${lastLoc[1]-2},${lastLoc[0]+2},${lastLoc[1]+2},${lastLoc[0]-2}`;
  const r=await getJSON(url,{headers:{'Accept-Language':navigator.language||'en'}},15000);
  if(!Array.isArray(r))return [];
  return r.slice(0,6).map(x=>{const full=str(x&&x.display_name,300);return cleanPlace({name:str(x&&x.name,80)||full.split(', ')[0],full,lat:+(x&&x.lat),lon:+(x&&x.lon)});}).filter(Boolean);
}
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const SVGNS='http://www.w3.org/2000/svg';
function icon(kind){
  const s=document.createElementNS(SVGNS,'svg'),u=document.createElementNS(SVGNS,'use');
  s.setAttribute('viewBox','-24 -26 48 48');s.setAttribute('aria-hidden','true');
  u.setAttribute('href','#i-'+(KINDS.has(kind)?kind:'town'));s.append(u);return s;
}
function showResults(ul,list,onPick){
  ul.replaceChildren();
  if(!list.length){ul.append(el('li','meta','No places found. Try adding the town or state.'));return;}
  list.forEach(p=>{
    const li=document.createElement('li'),b=document.createElement('button');b.type='button';
    b.append(el('b',null,p.name),el('small',null,p.full));
    b.addEventListener('click',()=>{ul.replaceChildren();onPick(p);});
    li.appendChild(b);ul.appendChild(li);
  });
}
function pickDest(p){
  dest=p;$('destPicked').hidden=false;$('destFull').textContent=p.full;$('nick').value=p.nick||p.name;
  $('preview').hidden=true;syncPlan();
}
function syncPlan(){
  const other=document.querySelector('input[name=from]:checked').value==='other';
  $('planBtn').disabled=!dest||(other&&!from);
}
function renderRecent(){
  const rec=loadRecent(),box=$('recent');box.replaceChildren();
  rec.forEach(p=>{const b=el('button','chip',p.nick);b.type='button';b.addEventListener('click',()=>{$('destRes').replaceChildren();pickDest(p);});box.appendChild(b);});
  $('clearData').hidden=!rec.length&&!store.get('awty-trip',null);
}
$('destForm').addEventListener('submit',async e=>{
  e.preventDefault();const q=$('destQ').value.trim();if(!q)return;
  status('Searching…');
  try{showResults($('destRes'),await search(q),pickDest);status('');}catch(err){status('Search did not work. Check the internet connection and try again.',true);}
});
$('fromForm').addEventListener('submit',async e=>{
  e.preventDefault();const q=$('fromQ').value.trim();if(!q)return;
  status('Searching…');
  try{showResults($('fromRes'),await search(q),p=>{from=p;const fp=$('fromPicked');fp.hidden=false;fp.textContent='Starting from '+p.full;syncPlan();});status('');}catch(err){status('Search did not work. Check the internet connection and try again.',true);}
});
document.querySelectorAll('input[name=from]').forEach(r=>r.addEventListener('change',()=>{$('fromOther').hidden=document.querySelector('input[name=from]:checked').value!=='other';syncPlan();}));
document.querySelectorAll('.trv').forEach(b=>{
  b.setAttribute('aria-pressed',String(b.dataset.t===trav));
  b.addEventListener('click',()=>{trav=b.dataset.t;store.set('awty-driver',trav);document.querySelectorAll('.trv').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
});

/* ---------- finding things to spot ---------- */
const OVERPASS='https://overpass-api.de/api/interpreter';
function sampleLine(c,cum,n){
  const out=[],L=cum[cum.length-1];let j=0;
  for(let k=0;k<=n;k++){const d=L*k/n;while(j<cum.length-2&&cum[j+1]<d)j++;out.push(c[j]);}
  return out;
}
function classify(t){
  const pop=+(t.population||0),pb=pop>0?Math.max(0,Math.min(4,Math.log10(pop)-3)):0;
  if(t.place==='city')return {k:'city',s:10+pb};
  if(t.place==='town')return {k:'town',s:6+pb};
  if(t.waterway==='river')return {k:'bridge',s:8.5};
  if(t.tourism==='theme_park'||t.tourism==='zoo')return {k:'fun',s:9};
  if(t.aeroway==='aerodrome')return {k:'plane',s:8};
  if(t.historic==='castle')return {k:'castle',s:8};
  if(t.man_made==='lighthouse')return {k:'light',s:8};
  if(t.leisure==='stadium')return {k:'stadium',s:7};
  if(t['generator:source']==='wind'||t['plant:source']==='wind')return {k:'wind',s:7};
  if(t.natural==='peak')return {k:'peak',s:5.5};
  if(t.natural==='water')return {k:'lake',s:5.5};
  if(t.man_made==='water_tower')return {k:'tower',s:5};
  if(t.historic==='monument')return {k:'castle',s:5};
  if(t.tourism==='attraction')return {k:'fun',s:4};
  return null;
}
const LOOK={
  city:n=>`Here comes the big city of ${n}!`,town:n=>`Wave hello to ${n}!`,bridge:n=>`We're crossing the ${n}! Look at the water!`,
  fun:n=>`We're going past ${n}!`,plane:n=>`Look up for airplanes near ${n}!`,castle:n=>`Can you spot ${n}?`,light:n=>`Look for ${n}!`,
  stadium:n=>`Can you see ${n}?`,wind:()=>`Count the giant windmills!`,peak:n=>`Look for the mountain ${n}!`,lake:n=>`Look for ${n}!`,tower:()=>`Find the tall water tower!`
};
function wclass(d){
  if(/^(independent |capital |consolidated )?city\b|^largest city/.test(d))return {k:'city',s:10,lim:6000};
  if(/^(town|borough|village)\b/.test(d))return {k:'town',s:6.5,lim:4000};
  if(/^census-designated place/.test(d))return {k:'town',s:5,lim:3500};
  if(/^(unincorporated community|hamlet)/.test(d))return {k:'town',s:3,lim:2000};
  if(/amusement park|theme park|\bzoo\b|aquarium|water park/.test(d))return {k:'fun',s:9,lim:2000};
  if(/\bairport\b/.test(d)&&!/heliport/.test(d))return {k:'plane',s:8,lim:3000};
  if(/\blighthouse\b/.test(d))return {k:'light',s:8,lim:3000};
  if(/\bcastle\b/.test(d))return {k:'castle',s:8,lim:2000};
  if(/\b(stadium|ballpark|arena|speedway|raceway)\b/.test(d))return {k:'stadium',s:7,lim:1500};
  if(/^((road|truss|suspension|covered|arch|toll) )?bridge\b|\bbridge (in|over|across)\b/.test(d))return {k:'bridge',s:8.5,lim:400};
  if(/^(river|tributary)\b|\briver in\b/.test(d))return {k:'bridge',s:6,lim:1500};
  if(/^((man-made|artificial) )?(lake|reservoir)\b|\b(lake|reservoir) in\b/.test(d))return {k:'lake',s:6,lim:2500};
  if(/^(mountain|peak|summit|ridge|hill|butte|mesa)\b|\bmountain in\b/.test(d))return {k:'peak',s:5.5,lim:6000};
  if(/\bwind farm\b/.test(d))return {k:'wind',s:8,lim:3000};
  if(/\bwater tower\b/.test(d))return {k:'tower',s:6,lim:600};
  return null;
}
async function wikiCands(c,cum,cc,ccum,scale){
  const total=cum[cum.length-1],n=Math.min(40,Math.max(2,Math.ceil(total/10000))),pts=sampleLine(c,cum,n),pages=[];
  const one=async p=>{const j=await getJSON(`https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${p[0].toFixed(5)}|${p[1].toFixed(5)}&ggsradius=10000&ggslimit=50&prop=coordinates|description&colimit=max`,{},20000);return Object.values((j.query&&j.query.pages)||{});};
  for(let i=0;i<pts.length;i+=6){
    const rs=await Promise.allSettled(pts.slice(i,i+6).map(one));
    rs.forEach(r=>{if(r.status==='fulfilled')pages.push(...r.value);});
  }
  if(!pages.length)throw new Error('wikipedia');
  const out=[];
  for(const pg of pages){
    const co=pg&&Array.isArray(pg.coordinates)&&pg.coordinates[0];if(!co||!okLL(co.lat,co.lon))continue;
    const cl=wclass(String(pg.description||'').toLowerCase());if(!cl)continue;
    const pr=project(cc,ccum,co.lat,co.lon,0,cc.length);if(pr.off>cl.lim)continue;
    const name=str(pg.title,120).replace(/\s*\(.*\)$/,'').split(',')[0].trim().slice(0,80);if(!name)continue;
    out.push({n:name,k:cl.k,s:cl.s-pr.off/4000,d:pr.d*scale});
  }
  return out;
}
async function findStops(c,cum){
  const total=cum[cum.length-1],cc=sampleLine(c,cum,Math.min(800,c.length-1)),ccum=cumOf(cc),scale=total/(ccum[ccum.length-1]||1);
  const rs=await Promise.allSettled([wikiCands(c,cum,cc,ccum,scale),osmCands(c,cum,cc,ccum,scale)]);
  const cand=[];rs.forEach(r=>{if(r.status==='fulfilled')cand.push(...r.value);});
  if(rs.every(r=>r.status==='rejected'))throw new Error('no landmark data');
  const seen=new Map();
  for(const x of cand){
    const key=x.k==='wind'||x.k==='tower'?x.k+Math.round(x.d/8000):(x.k==='city'?'town':x.k)+'|'+x.n.toLowerCase();
    const o=seen.get(key);if(!o||x.s>o.s)seen.set(key,x);
  }
  const miles=total/MI,N=miles<12?3:miles<30?5:miles<80?6:7,gap=total/(N+1)*.6;
  const pool=[...seen.values()].filter(x=>x.d>total*.04&&x.d<total*.95).sort((a,b)=>b.s-a.s);
  const pick=[];
  for(const x of pool){if(pick.length>=N)break;if(pick.every(p=>Math.abs(p.d-x.d)>gap))pick.push(x);}
  return pick.sort((a,b)=>a.d-b.d).map(x=>({n:x.n,k:x.k,m:x.d/MI,look:LOOK[x.k](x.n)}));
}
async function osmCands(c,cum,cc,ccum,scale){
  const total=cum[cum.length-1],line=sampleLine(c,cum,Math.min(120,Math.max(20,Math.round(total/3000)))).map(p=>p[0].toFixed(5)+','+p[1].toFixed(5)).join(',');
  const q=`[out:json][timeout:22];(
node["place"~"^(city|town)$"](around:3500,${line});
way["waterway"="river"]["name"](around:80,${line});
nwr["tourism"~"^(theme_park|zoo)$"]["name"](around:1500,${line});
nwr["aeroway"="aerodrome"]["name"]["aerodrome:type"!~"private"](around:2500,${line});
nwr["historic"="castle"]["name"](around:1500,${line});
nwr["man_made"="lighthouse"](around:2500,${line});
nwr["leisure"="stadium"]["name"](around:1200,${line});
node["generator:source"="wind"](around:1500,${line});
node["natural"="peak"]["name"](around:5000,${line});
nwr["natural"="water"]["name"]["water"~"^(lake|reservoir)$"](around:700,${line});
nwr["man_made"="water_tower"](around:600,${line});
nwr["historic"="monument"]["name"](around:300,${line});
);out center tags;`;
  const data=await getJSON(OVERPASS,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)},25000);
  const cand=[];
  for(const el of (data&&Array.isArray(data.elements)?data.elements:[]).slice(0,5000)){
    const t=el.tags||{},cl=classify(t);if(!cl)continue;
    const lat=el.lat??el.center?.lat,lon=el.lon??el.center?.lon;if(!okLL(lat,lon))continue;
    const pr0=project(cc,ccum,lat,lon,0,cc.length),pr={off:pr0.off,d:pr0.d*scale};
    const lim={city:6000,town:4500,bridge:6000,lake:4000,peak:6000}[cl.k]||3000;
    if(pr.off>lim)continue;
    let name=str(t['name:en'],80)||str(t.name,80);
    if(cl.k==='wind')name=t.name&&!/^\d|turbine/i.test(t.name)?t.name:'Wind Turbines';
    if(cl.k==='tower')name=t.name||'Water Tower';
    if(cl.k==='light')name=t.name||'Lighthouse';
    if(!name)continue;
    cand.push({n:name,k:cl.k,s:cl.s-pr.off/4000,d:pr.d});
  }
  return cand;
}

$('planBtn').addEventListener('click',async()=>{
  $('planBtn').disabled=true;$('preview').hidden=true;
  try{
    let start;
    if(document.querySelector('input[name=from]:checked').value==='other')start=[from.lat,from.lon];
    else{status('Finding where we are…');start=await here();}
    status('Finding the route…');
    if(!okLL(start[0],start[1])||!okLL(dest.lat,dest.lon))throw new Error('That place has no usable location. Try another search.');
    const ll=(lat,lon)=>lon.toFixed(6)+','+lat.toFixed(6);
    const r=await getJSON(`https://router.project-osrm.org/route/v1/driving/${ll(start[0],start[1])};${ll(dest.lat,dest.lon)}?overview=full&geometries=geojson`,{},25000);
    const rt=r&&Array.isArray(r.routes)&&r.routes[0],gc=rt&&rt.geometry&&rt.geometry.coordinates;
    if(!Array.isArray(gc)||gc.length<2||!fin(rt.duration,0,1e7))throw new Error('No driving route found to that place.');
    const c=thin(gc.filter(q=>Array.isArray(q)&&okLL(q[1],q[0])).map(q=>[q[1],q[0]]));
    if(c.length<2)throw new Error('No driving route found to that place.');
    const cum=cumOf(c);
    status('Looking for fun things to spot… this can take up to half a minute.');
    let stops=[],note='';
    try{stops=await findStops(c,cum);}catch(e){note=' The landmark finder was busy, so this trip only shows the start and finish. Try planning again in a minute for more stops.';}
    const nick=($('nick').value.trim()||dest.name).slice(0,26);
    trip=cleanTrip({to:nick,full:dest.full,dest:[dest.lat,dest.lon],c,total:Math.max(.01,cum[cum.length-1]/MI),dur:rt.duration||1,stops,mi:0,mode:null,said:[],half:false,arrived:false,trav});
    if(!trip)throw new Error('That route could not be used. Try again.');
    const rec=loadRecent().filter(p=>Math.abs(p.lat-dest.lat)+Math.abs(p.lon-dest.lon)>.0005);
    rec.unshift(cleanPlace({nick,name:dest.name,full:dest.full,lat:dest.lat,lon:dest.lon}));store.set('awty-recent',rec.slice(0,6));renderRecent();
    status(stops.length?'':note.trim(),!stops.length);
    showPreview();
  }catch(e){status(e.name==='AbortError'?'That took too long. Check the connection and try again.':(e.message||'Something went wrong. Try again.'),true);}
  syncPlan();
});
function fmtDur(s){const m=Math.max(1,Math.round(s/60));return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';}
function showPreview(){
  $('preview').hidden=false;
  $('pvTitle').textContent='Trip to '+trip.to;
  $('pvMeta').textContent=`${Math.round(trip.total)} miles, about ${fmtDur(trip.dur)} of driving. ${trip.stops.length} things to spot. Tap × to drop any you don't like.`;
  const ol=$('pvStops');ol.replaceChildren();
  trip.stops.forEach((s,i)=>{
    const li=document.createElement('li'),sp=el('span');
    sp.append(el('b',null,s.n),el('small',null,'mile '+Math.round(s.m)));li.append(icon(s.k),sp);
    const x=document.createElement('button');x.type='button';x.className='x';x.textContent='×';x.setAttribute('aria-label','Remove '+s.n);
    x.addEventListener('click',()=>{trip.stops.splice(i,1);showPreview();});
    li.appendChild(x);ol.appendChild(li);
  });
  $('preview').scrollIntoView({behavior:'smooth',block:'start'});
}
$('goBtn').addEventListener('click',()=>startTrip('gps'));
$('fakeBtn').addEventListener('click',()=>startTrip('fake'));

/* ---------- kids screen ---------- */
const sc=$('sc');
let arriveHits=0,ST=[],TOT=1,G=null,sx=1,mi=0,target=0,mode='gps',playing=false,fspd=0,arrived=false,watchId=null,lastIdx=null,moving=false,lastFix=0,wake=null,hudKey='',sound=store.get('awty-sound',true),saveT=0,lastT=0;
const FAKE=[180,60,20];

function startTrip(m){
  trip.mode=m;trip.mi=0;trip.said=[];trip.half=false;trip.almost=false;trip.arrived=false;trip.trav=trav;
  store.set('awty-trip',trip);
  enterKids(true);
}
function enterKids(fresh){
  mode=trip.mode;mi=target=trip.mi||0;arriveHits=0;arrived=!!trip.arrived;trav=trip.trav||trav;lastIdx=null;hudKey='';
  TOT=Math.max(.1,trip.total);
  ST=[{n:'Start',k:'home',m:0},...trip.stops,{n:trip.to,k:'goal',m:TOT}];
  trip.cum=cumOf(trip.c);
  $('setup').hidden=true;$('kids').hidden=false;$('menu').hidden=true;
  $('destName').textContent=trip.to;$('arriveTo').textContent='Hello, '+trip.to+'!';
  $('arrive').hidden=!arrived;
  playing=mode==='fake'&&!arrived;
  try{document.documentElement.requestFullscreen?.({navigationUI:'hide'}).catch(()=>{});}catch(e){}
  keepAwake();
  if(mode==='gps')startGPS();
  build();
  if(fresh)speak(`Let's go to ${trip.to}! Watch for ${trip.stops.length?trip.stops.length+' fun things on the way':'the road'}.`);
}
function exitKids(){
  stopGPS();playing=false;
  try{if(document.fullscreenElement)document.exitFullscreen();}catch(e){}
  try{wake&&wake.release();}catch(e){}wake=null;
  $('kids').hidden=true;$('setup').hidden=false;showResume();
}
async function keepAwake(){try{if('wakeLock' in navigator&&!$('kids').hidden)wake=await navigator.wakeLock.request('screen');}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!$('kids').hidden)keepAwake();});

function startGPS(){
  stopGPS();
  const note=$('gpsNote');note.hidden=false;note.textContent='Finding GPS…';
  if(!navigator.geolocation){note.textContent='This phone is not sharing location';return;}
  watchId=navigator.geolocation.watchPosition(onPos,e=>{note.hidden=false;note.textContent=e.code===1?'Location is blocked for this site':'Looking for GPS…';},{enableHighAccuracy:true,maximumAge:3000,timeout:30000});
}
function stopGPS(){if(watchId!=null){navigator.geolocation.clearWatch(watchId);watchId=null;}}
function onPos(p){
  const {latitude:lat,longitude:lon,accuracy,speed}=p.coords;
  if(!okLL(lat,lon)||!(accuracy<=150))return; /* ignore rough fixes; car GPS is usually 5-20 m */
  lastLoc=[lat,lon];lastFix=Date.now();
  const c=trip.c,cum=trip.cum;
  let pr=lastIdx==null?project(c,cum,lat,lon,0,c.length):project(c,cum,lat,lon,lastIdx-40,lastIdx+600);
  if(pr.off>1500)pr=project(c,cum,lat,lon,0,c.length);
  const note=$('gpsNote');
  if(pr.off>3000){note.hidden=false;note.textContent='Off the planned road';}else note.hidden=true;
  lastIdx=pr.i;
  const along=pr.d/MI;
  moving=(speed||0)>1.5;
  /* Arrival needs a precise fix right at the destination, seen twice in a row (or once while stopped).
     Until then the driver waits just short of the finish instead of celebrating early. */
  const dDest=hav([lat,lon],trip.dest),remain=cum[cum.length-1]-pr.d;
  if(accuracy<=60&&(dDest<=35||(remain<=25&&dDest<=80))){
    arriveHits++;
    if(arriveHits>=2||(speed!=null&&speed<1.5)){target=TOT;return;}
  }else arriveHits=0;
  const capped=Math.min(along,TOT-.012);
  if(capped>=target||target-capped>.25)target=Math.max(0,capped);
}

function at(fr){
  const {pts,cum,L}=G,d=Math.max(0,Math.min(1,fr))*L;
  let lo=0,hi=cum.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<d)lo=m;else hi=m;}
  const u=(d-cum[lo])/((cum[hi]-cum[lo])||1),a=pts[lo],b=pts[hi];
  const p0=pts[Math.max(0,lo-2)],p1=pts[Math.min(pts.length-1,hi+2)];
  return {x:a[0]+(b[0]-a[0])*u,y:a[1]+(b[1]-a[1])*u,dx:p1[0]-p0[0],dy:p1[1]-p0[1]};
}
function build(){
  const W=sc.clientWidth,H=sc.clientHeight;
  if(!W||!H||$('kids').hidden)return;
  const tall=W/H<1.1,LAST=ST.length-1;
  const r=tall?Math.max(19,Math.min(26,W*.062)):Math.max(19,Math.min(27,Math.min(W,H)*.056));
  const R=r*1.3,rw=Math.max(14,Math.min(24,Math.min(W,H)*.045));
  const pts=[],N=320,mx=R+24;
  for(let i=0;i<=N;i++){
    const t=i/N;let x,y;
    if(tall){const A=W*.12,y0=H-44,y1=2*R+30;y=y0-t*(y0-y1);x=W/2+A*Math.sin(Math.PI*2*1.25*t);}
    else{const A=H*.12;x=mx+t*(W-2*mx);y=H*.58+A*Math.sin(Math.PI*2*1.5*t+.4);}
    pts.push([x,y]);
  }
  const cum=[0];
  for(let i=1;i<=N;i++)cum[i]=cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
  G={W,H,tall,r,R,rw,pts,cum,L:cum[N]};
  const hz=tall?H*.17:H*.28;
  let prevSide=0,prevY=-1e9,prevX=-1e9,flip=1;
  const B=ST.map((st,i)=>{
    const p=at(st.m/TOT),rad=i===LAST?R:r;
    let cx,cy,lx=0,ly=0,anc='middle';
    if(i===LAST){cx=p.x;cy=p.y-R-10;if(tall){lx=cx-R-8;ly=cy+5;anc='end';}else{lx=cx;ly=cy-R-10;}}
    else if(tall){
      let side=p.x>W/2+1?-1:1;
      if(side===prevSide&&Math.abs(p.y-prevY)<2*r+14)side=-side;
      prevSide=side;prevY=p.y;cx=p.x+side*(r+36);cy=p.y;
    }else{
      if(Math.abs(p.x-prevX)<2*r+16)flip=-flip;else flip=i%2?1:-1;
      prevX=p.x;const side=flip;cx=p.x;cy=p.y+side*(r+30);lx=cx;ly=side<0?cy-r-10:cy+r+20;
    }
    let name=st.n.length>14?st.n.slice(0,13).trim()+'…':st.n;
    const w=name.length*7.6;
    if(!tall&&i!==LAST&&(ly>H-6||ly<16)){ly=cy+5;if(cx+rad+10+w<W-8){lx=cx+rad+8;anc='start';}else{lx=cx-rad-8;anc='end';}}
    if(anc==='middle')lx=Math.max(12+w/2,Math.min(W-12-w/2,lx));
    return {p,cx,cy,lx,ly,anc,rad,name,w,lab:!tall||i===LAST};
  });
  const rand=rng(4242+ST.length*97+Math.round(TOT));
  let h=`<rect width="${W}" height="${H}" fill="url(#gsky)"/>`;
  for(let i=0;i<22;i++)h+=`<circle class="sk" cx="${f1(rand()*W)}" cy="${f1(8+rand()*hz*.85)}" r="${f1(.7+rand()*1.1)}"/>`;
  const sunX=W-44,sunY=40;
  h+=`<circle class="glow" cx="${sunX}" cy="${sunY}" r="28"/><circle class="sun" cx="${sunX}" cy="${sunY}" r="18"/><circle class="cr" cx="${sunX-5}" cy="${sunY-4}" r="3.6"/><circle class="cr" cx="${sunX+5}" cy="${sunY+6}" r="2.4"/>`;
  for(let i=0;i<3;i++){
    const cx=W*(.12+i*.3)+rand()*W*.1,cy=Math.max(26,hz*(.3+rand()*.35)),s=.7+rand()*.5;
    h+=`<g class="cl" transform="translate(${f1(cx)},${f1(cy)}) scale(${f1(s)})"><ellipse rx="24" ry="9"/><circle cx="-9" cy="-5" r="9"/><circle cx="6" cy="-8" r="11"/></g>`;
  }
  [[hz,14,'--h1',.011],[hz+(H-hz)*.24,20,'--h2',.008],[hz+(H-hz)*.55,24,'--h3',.006]].forEach(([y0,a,v,fq],k)=>{
    let d=`M0 ${H}`;
    for(let x=0;x<=W+16;x+=16)d+=`L${x} ${f1(y0+a*Math.sin(x*fq+k*1.7))}`;
    h+=`<path d="${d}L${W+16} ${H}Z" class="hl${k+1}"/>`;
  });
  const nearRoad=(x,y,m)=>pts.some(q=>Math.hypot(q[0]-x,q[1]-y)<m);
  const trees=[];
  for(let n=0;n<90&&trees.length<14;n++){
    const x=10+rand()*(W-20),y=hz+26+rand()*(H-hz-30),ts=(.8+rand()*.4)*Math.min(1.25,Math.max(.85,Math.min(W,H)/440));
    const cy=y-14*ts;
    if(nearRoad(x,cy,rw/2+16*ts))continue;
    if(B.some(b=>Math.hypot(b.cx-x,b.cy-cy)<b.rad+18*ts+6))continue;
    if(B.some(b=>{if(!b.lab)return false;const x0=b.anc==='end'?b.lx-b.w:b.anc==='start'?b.lx:b.lx-b.w/2;return x>x0-14&&x<x0+b.w+14&&cy>b.ly-30&&cy<b.ly+18;}))continue;
    if(Math.hypot(x-sunX,cy-sunY)<50||trees.some(t=>Math.hypot(t[0]-x,t[1]-y)<22))continue;
    trees.push([x,y,ts,rand()<.45?'pine':'tree']);
  }
  trees.sort((a,b)=>a[1]-b[1]).forEach(t=>{h+=`<use href="#${t[3]}" transform="translate(${f1(t[0])},${f1(t[1])}) scale(${t[2].toFixed(2)})"/>`;});
  B.forEach(b=>{h+=`<line class="post" x1="${f1(b.p.x)}" y1="${f1(b.p.y)}" x2="${f1(b.cx)}" y2="${f1(b.cy)}"/>`;});
  const d='M'+pts.map(q=>f1(q[0])+' '+f1(q[1])).join('L');
  h+=`<path class="re" d="${d}" stroke-width="${f1(rw+6)}"/><path class="rd" d="${d}" stroke-width="${f1(rw)}"/><path class="rc" d="${d}"/><path id="trail" class="tr" d="${d}" stroke-width="${f1(rw*.42)}" stroke-dasharray="0 ${f1(G.L+20)}"/>`;
  B.forEach((b,i)=>{
    const k=(b.rad/24*.92).toFixed(3),sk=(b.rad/24*.95).toFixed(3);
    h+=`<g transform="translate(${f1(b.cx)},${f1(b.cy)})"><g class="bd" id="bd${i}"><circle class="ring" r="${f1(b.rad+4)}"/><circle class="face" r="${f1(b.rad)}"/><use href="#i-${KINDS.has(ST[i].k)?ST[i].k:'town'}" transform="translate(0,${f1(b.rad*.06)}) scale(${k})"/>${i>0&&i<LAST?`<use class="star" href="#star" transform="translate(${f1(b.rad*.8)},${f1(-b.rad*.8)}) scale(${sk})"/>`:''}</g></g>`;
  });
  B.forEach((b,i)=>{if(b.lab)h+=`<text class="lb" id="lb${i}" x="${f1(b.lx)}" y="${f1(b.ly)}" text-anchor="${b.anc}"></text>`;});
  h+=`<g id="tv"><g class="bob"><use href="#t-${DRIVERS.includes(trav)?trav:'pup'}"/></g></g>`;
  sc.innerHTML=h; /* built only from numbers and fixed names; place names are added below as plain text */
  B.forEach((b,i)=>{if(b.lab)$('lb'+i).textContent=b.name;});
  G.S=tall?Math.min(1.15,Math.max(.85,W/380)):Math.min(1.3,Math.max(.9,H/440));
  G.tv=$('tv');G.trail=$('trail');G.bd=ST.map((_,i)=>$('bd'+i));G.cls=ST.map(()=>'');
  const p=at(mi/TOT);sx=p.dx<-.01?-1:1;hudKey='';
  update(p);
}
new ResizeObserver(()=>build()).observe(sc);

function nextIdx(){for(let i=1;i<ST.length;i++)if(ST[i].m>mi+.001)return i;return -1;}
function lookWin(){return Math.max(.4,Math.min(2,TOT*.03));}
function lookIdx(){const w=lookWin();for(let i=1;i<ST.length-1;i++){const g=ST[i].m-mi;if(g<=w&&g>-w*.35)return i;}return -1;}
function fmtMi(v){return v<10?v.toFixed(1):String(Math.round(v));}

function update(p){
  if(!G||!G.tv)return;
  const LAST=ST.length-1,fr=mi/TOT;p=p||at(fr);
  let a=Math.atan2(p.dy,Math.abs(p.dx)||1e-6)*180/Math.PI;a=Math.max(-28,Math.min(28,a));
  G.tv.setAttribute('transform',`translate(${f1(p.x)},${f1(p.y)}) scale(${(sx*G.S).toFixed(3)},${G.S.toFixed(3)}) rotate(${f1(a)})`);
  G.trail.setAttribute('stroke-dasharray',`${f1(fr*G.L)} ${f1(G.L+20)}`);
  sc.classList.toggle('moving',(mode==='fake'&&playing)||(mode==='gps'&&moving&&Date.now()-lastFix<15000));
  const nx=nextIdx(),lk=lookIdx();
  ST.forEach((st,i)=>{
    let c='bd';
    if(i===0||mi>=st.m-.001)c+=' done';else if(i===nx)c+=' next';
    if(i===lk)c+=' near';
    if(G.cls[i]!==c){G.bd[i].setAttribute('class',c);G.cls[i]=c;}
  });
  const left=Math.max(0,TOT-mi),secs=trip.dur*left/TOT,mins=Math.ceil(secs/60);
  const key=[nx,lk,nx>0?fmtMi(ST[nx].m-mi):0,mins,arrived].join('|');
  if(key===hudKey)return;
  hudKey=key;
  $('stars').textContent=ST.filter((s,i)=>i>0&&i<LAST&&mi>=s.m-.001).length+' of '+(ST.length-2);
  $('eta').textContent=arrived?'Here!':fmtDur(secs);
  const c=Math.round(mins/22*2)/2;
  $('toons').textContent=arrived?'':c<=.5?'about half a cartoon':'about '+(c%1?(Math.floor(c)+'½'):c)+' cartoon'+(c>1?'s':'');
  const foot=$('foot');
  if(arrived){foot.className='foot look';$('footKick').textContent='You did it!';$('footName').textContent='We made it to '+trip.to;$('footDist').textContent='';$('footIcon').setAttribute('href','#i-goal');}
  else if(lk>=0){foot.className='foot look';$('footKick').textContent='Look out your window!';$('footName').textContent=ST[lk].look;$('footDist').textContent=ST[lk].m-mi>=.05?fmtMi(ST[lk].m-mi)+' mi':'';$('footIcon').setAttribute('href','#i-'+ST[lk].k);}
  else if(nx===LAST&&TOT-mi<=.3&&TOT>1){foot.className='foot look';$('footKick').textContent='Almost there!';$('footName').textContent='Look for '+trip.to+'!';$('footDist').textContent='';$('footIcon').setAttribute('href','#i-goal');}
  else if(nx>0){foot.className='foot';$('footKick').textContent=nx===LAST?'Last stop':'Next stop';$('footName').textContent=ST[nx].n;$('footDist').textContent=fmtMi(ST[nx].m-mi)+' mi';$('footIcon').setAttribute('href','#i-'+ST[nx].k);}
}

function speak(text){
  if(!sound||!('speechSynthesis' in window))return;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.rate=.95;u.pitch=1.15;speechSynthesis.speak(u);}catch(e){}
}
function events(){
  const lk=lookIdx();
  if(lk>0&&!trip.said.includes(lk)){trip.said.push(lk);speak('Look out your window! '+ST[lk].look);}
  if(!trip.half&&TOT>3&&mi>=TOT/2&&mi<TOT*.9){trip.half=true;speak("We're halfway there!");}
  if(!trip.almost&&!arrived&&TOT>1&&TOT-mi<=.3&&lookIdx()<0){trip.almost=true;speak(`Almost there! Look for ${trip.to}!`);}
  if(!arrived&&mi>=TOT-.001){
    arrived=trip.arrived=true;playing=false;$('arrive').hidden=false;confetti();speak(`We made it to ${trip.to}!`);store.set('awty-trip',trip);
  }
}
function confetti(){
  const box=$('arrive'),cols=['#ff5b4a','#ffc83d','#3d8bfd','#5bc561','#8b5cf6'],rand=rng(Date.now()%100000+7);
  box.querySelectorAll('.cf').forEach(e=>e.remove());
  for(let i=0;i<44;i++){const s=document.createElement('i');s.className='cf';s.style.left=(rand()*100)+'%';s.style.background=cols[i%5];s.style.animationDelay=(rand()*.7).toFixed(2)+'s';box.appendChild(s);}
}

function frame(t){
  const dt=Math.min(.1,(t-(lastT||t))/1000);lastT=t;
  if(!$('kids').hidden&&G&&G.tv&&trip){
    if(mode==='fake'&&playing)mi=Math.min(TOT,mi+TOT/FAKE[fspd]*dt);
    if(mode==='gps'){mi+=(target-mi)*Math.min(1,dt*1.2);if(Math.abs(target-mi)<.002)mi=target;}
    const p=at(mi/TOT),want=p.dx<-.01?-1:p.dx>.01?1:Math.sign(sx)||1;
    sx+=(want-sx)*Math.min(1,dt*9);if(Math.abs(sx)<.08)sx=.08*want;
    update(p);events();
    if(t-saveT>4000){saveT=t;trip.mi=mi;store.set('awty-trip',trip);}
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* grown-up menu: press and hold */
let holdT=null;
const gear=$('gear');
const openMenu=()=>{gear.classList.remove('holding');$('menu').hidden=false;$('sound').checked=sound;$('fakeCtl').hidden=mode!=='fake';
  $('menuInfo').textContent=(mode==='fake'?'Pretend drive':'Following GPS')+` · ${fmtMi(mi)} of ${Math.round(TOT)} miles`;
  document.querySelectorAll('#fakeCtl .seg button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.s===fspd)));};
gear.addEventListener('pointerdown',e=>{e.preventDefault();try{gear.setPointerCapture(e.pointerId);}catch(x){}gear.classList.add('holding');holdT=setTimeout(openMenu,900);});
['pointerup','pointercancel'].forEach(ev=>gear.addEventListener(ev,()=>{clearTimeout(holdT);gear.classList.remove('holding');}));
gear.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openMenu();}});
gear.addEventListener('contextmenu',e=>e.preventDefault());
$('closeMenu').addEventListener('click',()=>{$('menu').hidden=true;});
$('sound').addEventListener('change',e=>{sound=e.target.checked;store.set('awty-sound',sound);if(!sound)try{speechSynthesis.cancel();}catch(x){}});
document.querySelectorAll('#fakeCtl .seg button').forEach(b=>b.addEventListener('click',()=>{fspd=+b.dataset.s;document.querySelectorAll('#fakeCtl .seg button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(!arrived)playing=true;}));
$('hereBtn').addEventListener('click',()=>{$('menu').hidden=true;if(!arrived){target=TOT;mi=TOT;}});
$('restartBtn').addEventListener('click',()=>{trip.mi=0;trip.said=[];trip.half=false;trip.almost=false;trip.arrived=false;store.set('awty-trip',trip);$('menu').hidden=true;enterKids(true);});
$('endBtn').addEventListener('click',()=>{try{localStorage.removeItem('awty-trip');}catch(e){}trip=null;exitKids();$('preview').hidden=true;});

/* ---------- resume ---------- */
function showResume(){
  const t=loadTrip();
  $('resumeCard').hidden=!(t&&t.mode&&!t.arrived);
  if(t)$('resumeName').textContent=t.to;
}
$('resumeBtn').addEventListener('click',()=>{const t=loadTrip();if(!t||!t.mode)return;trip=t;enterKids(false);});
let clearArmed=false;
$('clearData').addEventListener('click',()=>{
  const b=$('clearData');
  if(!clearArmed){clearArmed=true;b.textContent='Tap again to erase saved places and trips';setTimeout(()=>{clearArmed=false;b.textContent='Erase saved places and trips';},5000);return;}
  try{localStorage.removeItem('awty-recent');localStorage.removeItem('awty-trip');}catch(e){}
  clearArmed=false;b.textContent='Erase saved places and trips';trip=null;$('preview').hidden=true;renderRecent();showResume();status('Saved places and trips erased from this phone.');
});
renderRecent();showResume();
const saved=loadTrip();
if(saved&&saved.mode&&!saved.arrived){trip=saved;enterKids(false);}
}
