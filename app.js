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
const KINDS=new Set(['home','town','city','bridge','tower','wind','lake','plane','stadium','peak','castle','light','fun','goal','barn','food','train','tunnel','sign','park','heart','shop','star','gas']);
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
function thinTo(c,max){if(c.length<=max)return c;const step=c.length/max,out=[];for(let i=0;i<max;i++)out.push(c[Math.floor(i*step)]);out.push(c[c.length-1]);return out;}
const thin=c=>thinTo(c,MAXPTS);
function cleanStops(list,max){
  return (Array.isArray(list)?list:[]).filter(x=>x&&KINDS.has(x.k)&&fin(x.m,0,max)).slice(0,20)
    .map(x=>({n:str(x.n,40)||'Stop',full:str(x.full,80),k:x.k,m:x.m,look:str(x.look,160)||'Look out your window!',w:fin(x.w,.05,3)?x.w:.5,c:x.c===true,
      lat:okLL(x.lat,x.lon)?x.lat:undefined,lon:okLL(x.lat,x.lon)?x.lon:undefined,r:fin(x.r,10,10000)?x.r:300,sd:x.sd===true,seen:x.seen===true})).sort((a,b)=>a.m-b.m);
}
function cleanTrip(t){
  if(!t||typeof t!=='object'||!Array.isArray(t.c)||t.c.length<2||t.c.length>MAXPTS+1)return null;
  const c=[];
  for(const q of t.c){if(!Array.isArray(q)||!okLL(q[0],q[1]))return null;c.push([q[0],q[1]]);}
  if(!Array.isArray(t.dest)||!okLL(t.dest[0],t.dest[1])||!fin(t.total,.01,20000))return null;
  const total=t.total,stops=cleanStops(t.stops,total);
  /* Detours: the trail actually driven away from the planned road, as [along, signed offset, drawn along, driven] in miles. */
  const dets=[];
  for(const d of (Array.isArray(t.dets)?t.dets:[]).slice(-8)){
    if(!d||!fin(d.from,0,total)||!Array.isArray(d.pts)||!d.pts.length||d.pts.length>3001)continue;
    const pts=d.pts.filter(q=>Array.isArray(q)&&fin(q[0],-1,total+1)&&fin(q[1],-2000,2000)&&fin(q[2],-1,total+1)&&fin(q[3],0,1e5)).map(q=>[q[0],q[1],q[2],q[3]]);
    if(!pts.length)continue;
    dets.push({from:d.from,to:d.to==null?null:fin(d.to,0,total)?d.to:d.from,pts,amax:fin(d.amax,0,total)?d.amax:d.from,
      pits:(Array.isArray(d.pits)?d.pits:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<pts.length).slice(0,20),
      ll:Array.isArray(d.ll)&&okLL(d.ll[0],d.ll[1])?[d.ll[0],d.ll[1]]:null,onHits:0,
      turn:Number.isInteger(d.turn)&&d.turn>=0&&d.turn<pts.length?d.turn:null,omax:fin(d.omax,0,2000)?d.omax:0});
  }
  dets.forEach((d,i)=>{if(i<dets.length-1&&d.to==null)d.to=d.amax;});
  return {to:str(t.to,26)||'Our trip',full:str(t.full,300),dest:[t.dest[0],t.dest[1]],c,total,
    dur:fin(t.dur,1,1e7)?t.dur:total*65,stops,dets,mi:fin(t.mi,0,40000)?t.mi:0,
    mps:fin(t.mps,.5,80)?t.mps:Math.max(.5,Math.min(80,total*MI/(fin(t.dur,1,1e7)?t.dur:total*65))),
    mode:t.mode==='fake'||t.mode==='gps'?t.mode:null,
    half:t.half===true,almost:t.almost===true,arrived:t.arrived===true,trav:DRIVERS.includes(t.trav)?t.trav:'pup'};
}
const loadRecent=()=>(Array.isArray(store.get('awty-recent',[]))?store.get('awty-recent',[]):[]).map(cleanPlace).filter(Boolean).slice(0,6);
const loadTrip=()=>cleanTrip(store.get('awty-trip',null));
/* "My spots": places a parent added by hand, remembered for future trips that pass them. */
const cleanSpot=x=>{if(!x||typeof x!=='object'||!okLL(x.lat,x.lon)||!KINDS.has(x.k))return null;const t=str(x.t,24);return t?{t,look:str(x.look,100)||`Look for ${t}!`,k:x.k,lat:x.lat,lon:x.lon}:null;};
const loadSpots=()=>{const a=store.get('awty-spots',[]);return (Array.isArray(a)?a:[]).map(cleanSpot).filter(Boolean).slice(0,40);};
function saveSpot(sp,old){
  const a=loadSpots().filter(x=>!(old&&Math.abs(x.lat-old.lat)<1e-6&&Math.abs(x.lon-old.lon)<1e-6)&&!(Math.abs(x.lat-sp.lat)<1e-6&&Math.abs(x.lon-sp.lon)<1e-6));
  const c=cleanSpot(sp);if(c)a.unshift(c);store.set('awty-spots',a.slice(0,40));
}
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
  $('clearData').hidden=!rec.length&&!store.get('awty-trip',null)&&!loadSpots().length;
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

/* ---------- finding things to spot ----------
   Goal: pick what a parent would point out. Things you drive through, over or right past,
   big and famous sights first, a mix of kinds, spread out by drive time, with kid-friendly names. */
const OVERPASS='https://overpass-api.de/api/interpreter';
function sampleLine(c,cum,n){
  const out=[],L=cum[cum.length-1];let j=0;
  for(let k=0;k<=n;k++){const d=L*k/n;while(j<cum.length-2&&cum[j+1]<d)j++;out.push(c[j]);}
  return out;
}
function pointAt(c,cum,d){
  let lo=0,hi=cum.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<d)lo=m;else hi=m;}
  const u=Math.max(0,Math.min(1,(d-cum[lo])/((cum[hi]-cum[lo])||1)));
  return [c[lo][0]+(c[hi][0]-c[lo][0])*u,c[lo][1]+(c[hi][1]-c[lo][1])*u];
}
/* Grid index over the full route so distances and crossings are measured exactly and quickly. */
const CELL=.005;
function routeIndex(c,cum){
  const grid=new Map();
  for(let i=0;i<c.length-1;i++){
    const a0=Math.floor(Math.min(c[i][0],c[i+1][0])/CELL),a1=Math.floor(Math.max(c[i][0],c[i+1][0])/CELL);
    const b0=Math.floor(Math.min(c[i][1],c[i+1][1])/CELL),b1=Math.floor(Math.max(c[i][1],c[i+1][1])/CELL);
    if((a1-a0+1)*(b1-b0+1)>2500)continue;
    for(let a=a0;a<=a1;a++)for(let b=b0;b<=b1;b++){const k=a+','+b;let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(i);}
  }
  return {c,cum,grid,total:cum[cum.length-1]};
}
function cellsAround(ix,lat,lon,m,fn){
  const ky=110540,kx=111320*Math.cos(lat*Math.PI/180),ra=Math.ceil(m/ky/CELL)+1,rb=Math.ceil(m/kx/CELL)+1;
  const a0=Math.floor(lat/CELL),b0=Math.floor(lon/CELL),seen=new Set();
  for(let a=a0-ra;a<=a0+ra;a++)for(let b=b0-rb;b<=b0+rb;b++){
    const l=ix.grid.get(a+','+b);if(!l)continue;
    for(const i of l){if(!seen.has(i)){seen.add(i);fn(i);}}
  }
}
function nearest(ix,lat,lon,maxM){
  const {c,cum}=ix,kx=111320*Math.cos(lat*Math.PI/180),ky=110540;
  let best={off:Infinity,d:0};
  cellsAround(ix,lat,lon,maxM,i=>{
    const ax=(c[i][1]-lon)*kx,ay=(c[i][0]-lat)*ky,bx=(c[i+1][1]-lon)*kx,by=(c[i+1][0]-lat)*ky;
    const vx=bx-ax,vy=by-ay,L2=vx*vx+vy*vy;
    let u=L2?-(ax*vx+ay*vy)/L2:0;u=Math.max(0,Math.min(1,u));
    const off=Math.hypot(ax+vx*u,ay+vy*u);
    if(off<best.off)best={off,d:cum[i]+(cum[i+1]-cum[i])*u};
  });
  return best;
}
function segX(px,py,qx,qy,ax,ay,bx,by){
  const rx=qx-px,ry=qy-py,sx=bx-ax,sy=by-ay,den=rx*sy-ry*sx;if(Math.abs(den)<1e-9)return null;
  const t=((ax-px)*sy-(ay-py)*sx)/den,u=((ax-px)*ry-(ay-py)*rx)/den;
  return t>=0&&t<=1&&u>=0&&u<=1?u:null;
}
/* Where (meters along the route) does the route cross this line, if at all? */
function crossAt(ix,g){
  const {c,cum}=ix;let best=null;
  for(let j=0;j<g.length-1;j++){
    const p=g[j],q=g[j+1],kx=111320*Math.cos(p[0]*Math.PI/180),ky=110540;
    const X=v=>[(v[1]-p[1])*kx,(v[0]-p[0])*ky],[qx,qy]=X(q),len=Math.hypot(qx,qy);
    if(len>20000)continue;
    cellsAround(ix,(p[0]+q[0])/2,(p[1]+q[1])/2,len/2+50,i=>{
      const [ax,ay]=X(c[i]),[bx,by]=X(c[i+1]),u=segX(0,0,qx,qy,ax,ay,bx,by);
      if(u!=null){const d=cum[i]+(cum[i+1]-cum[i])*u;if(best==null||d<best)best=d;}
    });
  }
  return best;
}
/* Is this way part of the road we drive on? Returns where it starts and how long we're on it. */
function onRoute(ix,g,tol){
  let hit=0,d0=Infinity,d1=-Infinity;
  for(const p of g){const n=nearest(ix,p[0],p[1],tol+60);if(n.off<=tol){hit++;d0=Math.min(d0,n.d);d1=Math.max(d1,n.d);}}
  return g.length>=2&&hit/g.length>=.75?{d:d0,len:d1-d0}:null;
}

/* What kids see and hear for each kind of stop. s = how exciting it is, w = miles of warning before it. */
const SPOT={
  sign:{s:10,w:.3,t:()=>'',look:n=>`We're crossing into ${n}! Welcome to ${n}!`},
  tunnel:{s:9.5,w:.35,t:()=>'Tunnel!',look:()=>'Here comes a tunnel! Get ready for it to get dark!'},
  long:{k:'bridge',s:9,w:.4,t:()=>'Long bridge',look:()=>'This is a really long bridge! What can you see down below?'},
  river:{k:'bridge',s:8,w:.4,t:()=>'River bridge',look:n=>n?`We're crossing the ${n}! Look down at the water!`:"We're crossing a river! Look down at the water!"},
  park:{k:'fun',s:9,w:.8,t:()=>'Amusement park',look:n=>`Look for roller coasters! That's ${n}.`},
  zoo:{k:'fun',s:8.5,w:.8,t:()=>'Zoo',look:n=>`We're passing ${n}! What animals live there?`},
  aqua:{k:'fun',s:7.5,w:.6,t:()=>'Aquarium',look:n=>`${n} is full of fish and maybe sharks!`},
  city:{s:8,w:1.5,t:n=>n,look:n=>`Here comes ${n}! It's a big city. Look at all the tall buildings!`},
  town:{s:4.5,w:.5,t:n=>n,look:n=>`Welcome to ${n}! Wave hello!`},
  village:{k:'town',s:3,w:.3,t:n=>n,look:n=>`We're going through ${n}. Wave hello!`},
  plane:{s:8,w:1.2,t:()=>'Airport',look:()=>'There is an airport near here! Look up for airplanes!'},
  wind:{s:8,w:1.5,t:()=>'Windmills',look:()=>'Count the giant windmills! They make electricity from the wind.'},
  light:{s:8,w:1,t:()=>'Lighthouse',look:()=>'Look for the lighthouse! It helps boats find their way.'},
  stadium:{s:7.5,w:.8,t:()=>'Big stadium',look:n=>n?`Look for the giant stadium! It's called ${n}.`:'Look for the giant stadium!'},
  train:{s:7,w:.3,t:()=>'Train tracks',look:()=>"We're crossing train tracks! Can you spot a train?"},
  castle:{s:7,w:.5,t:()=>'Castle',look:n=>`Can you spot the castle? It's ${n}!`},
  monument:{k:'castle',s:5,w:.4,t:()=>'Monument',look:n=>`Look for ${n}!`},
  lake:{s:6.5,w:.5,t:n=>n.length<=14?n:'Lake',look:n=>n?`Look for ${n}! Do you see any boats?`:'Look at the lake! Do you see any boats?'},
  tower:{s:6,w:.5,t:()=>'Water tower',look:()=>'Find the tall water tower! It holds water for the whole town.'},
  peak:{s:6,w:2,t:()=>'Mountain',look:n=>`See that mountain? It's called ${n}!`}
};
const GROUP={village:'town',city:'town',long:'bridge',river:'bridge',park:'fun',zoo:'fun',aqua:'fun',monument:'castle'};
function mk(sub,name,d,o={}){
  const S=SPOT[sub];name=str(name,80);
  return {sub,k:S.k||sub,n:(sub==='sign'?name:S.t(name))||name,full:sub==='sign'?'New state':name,look:S.look(name),w:S.w,s:S.s+(o.bonus||0),d,prec:!!o.prec,fame:0,lat:o.lat,lon:o.lon,r:o.r};
}
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

function popRadius(t,kind){
  const pop=+(t.population||0);
  if(pop>0)return Math.min(6000,450+9*Math.sqrt(pop));
  return kind==='city'?3000:kind==='town'?1000:450;
}
async function osmCands(ix){
  const {c,cum,total}=ix;
  const line=sampleLine(c,cum,Math.min(300,Math.max(10,Math.round(total/1000)))).map(p=>p[0].toFixed(5)+','+p[1].toFixed(5)).join(',');
  const q=`[out:json][timeout:25];
(
node["place"~"^(city|town|village)$"](around:6000,${line});
nwr["tourism"~"^(theme_park|zoo|aquarium)$"]["name"](around:1500,${line});
nwr["aeroway"="aerodrome"]["name"]["aerodrome:type"!~"private"](around:2500,${line});
nwr["historic"~"^(castle|monument)$"]["name"](around:800,${line});
nwr["man_made"="lighthouse"](around:2500,${line});
nwr["leisure"="stadium"]["name"](around:1000,${line});
node["generator:source"="wind"](around:2500,${line});
node["natural"="peak"]["name"]["wikipedia"](around:5000,${line});
nwr["man_made"="water_tower"](around:700,${line});
);
out center tags;
(
way["waterway"="river"](around:500,${line});
way["railway"="rail"]["usage"~"^(main|branch)$"](around:500,${line});
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link)$"]["tunnel"="yes"](around:500,${line});
way["highway"~"^(motorway|trunk|primary|secondary)$"]["bridge"~"^(yes|viaduct)$"](around:500,${line});
way["natural"="water"]["water"~"^(lake|reservoir)$"]["name"](around:700,${line});
);
out geom tags;`;
  const data=await getJSON(OVERPASS,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)},30000);
  const out=[];
  for(const el of (data&&Array.isArray(data.elements)?data.elements:[]).slice(0,8000)){
    const t=el&&el.tags||{},name=str(t['name:en'],80)||str(t.name,80),famous=t.wikipedia||t.wikidata?1:0;
    if(el.type==='way'&&Array.isArray(el.geometry)){
      const g=el.geometry.filter(p=>p&&okLL(p.lat,p.lon)).map(p=>[p.lat,p.lon]);if(g.length<2)continue;
      const at=d=>{const q=pointAt(ix.c,ix.cum,d);return {lat:q[0],lon:q[1]};};
      if(t.waterway==='river'){const d=crossAt(ix,g);if(d!=null)out.push(mk('river',name,d,{prec:true,bonus:famous,...at(d),r:150}));}
      else if(t.railway==='rail'){if(t.tunnel||t.bridge)continue;const d=crossAt(ix,g);if(d!=null)out.push(mk('train','',d,{prec:true,...at(d),r:150}));}
      else if(t.tunnel==='yes'){const r=onRoute(ix,g,40);if(r&&r.len>=80)out.push(mk('tunnel',str(t['tunnel:name'],80)||'',r.d,{prec:true,bonus:Math.min(1,r.len/2000)+famous,...at(r.d),r:100}));}
      else if(t.bridge){const r=onRoute(ix,g,40);if(r&&r.len>=400)out.push(mk('long',str(t['bridge:name'],80)||'',r.d,{prec:true,bonus:Math.min(1.5,r.len/3000)+famous,...at(r.d),r:100}));}
      else if(t.natural==='water'&&name){
        let best={off:Infinity,d:0},bp=g[0];
        for(let i=0;i<g.length;i+=Math.max(1,Math.floor(g.length/400))){const n=nearest(ix,g[i][0],g[i][1],300);if(n.off<best.off){best=n;bp=g[i];}}
        if(best.off<=150)out.push(mk('lake',name,best.d,{prec:true,bonus:famous,lat:bp[0],lon:bp[1],r:200}));
      }
      continue;
    }
    const lat=el.lat??(el.center&&el.center.lat),lon=el.lon??(el.center&&el.center.lon);if(!okLL(lat,lon))continue;
    let sub=null,lim=0;
    if(t.place==='city'||t.place==='town'||t.place==='village'){
      if(!name)continue;sub=t.place;lim=popRadius(t,t.place);
      const pop=+(t.population||0),pb=pop>0?Math.max(0,Math.min(2.5,Math.log10(pop)-3)):0;
      const n=nearest(ix,lat,lon,lim);if(n.off>lim)continue;
      out.push(mk(sub,name,n.d,{prec:true,bonus:pb+famous-n.off/lim,lat,lon,r:lim}));continue;
    }
    if(t.tourism==='theme_park'){sub='park';lim=1000;}
    else if(t.tourism==='zoo'){sub='zoo';lim=800;}
    else if(t.tourism==='aquarium'){sub='aqua';lim=600;}
    else if(t.aeroway==='aerodrome'){sub='plane';lim=1800;}
    else if(t.historic==='castle'){sub='castle';lim=500;}
    else if(t.historic==='monument'){sub='monument';lim=250;}
    else if(t.man_made==='lighthouse'){sub='light';lim=2000;}
    else if(t.leisure==='stadium'){sub='stadium';lim=700;}
    else if(t['generator:source']==='wind'){sub='wind';lim=2000;}
    else if(t.natural==='peak'){sub='peak';lim=4000;}
    else if(t.man_made==='water_tower'){sub='tower';lim=400;}
    if(!sub)continue;
    if(!name&&!['wind','tower','light'].includes(sub))continue;
    const n=nearest(ix,lat,lon,lim);if(n.off>lim)continue;
    out.push(mk(sub,name,n.d,{prec:true,bonus:famous-1.5*n.off/lim,lat,lon,r:lim}));
  }
  return out;
}

function wclass(d){
  if(/^(independent |capital |consolidated )?city\b|^largest city|^county seat/.test(d))return {sub:'city',lim:3000};
  if(/^(town|borough|village)\b/.test(d))return {sub:'town',lim:1000};
  if(/amusement park|theme park/.test(d))return {sub:'park',lim:1000};
  if(/\bzoo\b/.test(d))return {sub:'zoo',lim:800};
  if(/aquarium/.test(d))return {sub:'aqua',lim:600};
  if(/\bairport\b/.test(d)&&!/heliport|seaplane/.test(d))return {sub:'plane',lim:1800};
  if(/\blighthouse\b/.test(d))return {sub:'light',lim:2000};
  if(/\bcastle\b/.test(d))return {sub:'castle',lim:500};
  if(/\b(stadium|ballpark|speedway|raceway)\b/.test(d))return {sub:'stadium',lim:700};
  if(/\btunnel\b/.test(d))return {sub:'tunnel',lim:250};
  if(/\bbridge\b/.test(d)&&!/covered bridge/.test(d))return {sub:'long',lim:120};
  if(/^(river|tributary)\b|\briver in\b/.test(d))return {sub:'river',fameOnly:true};
  if(/^((man-made|artificial) )?(lake|reservoir)\b|\b(lake|reservoir) in\b/.test(d))return {sub:'lake',fameOnly:true};
  if(/^(mountain|peak|summit)\b|\bmountain in\b/.test(d))return {sub:'peak',lim:4000};
  if(/\bwind farm\b/.test(d))return {sub:'wind',lim:2000};
  if(/\bwater tower\b/.test(d))return {sub:'tower',lim:400};
  return null;
}
async function wikiCands(ix){
  const {c,cum,total}=ix,n=Math.min(40,Math.max(2,Math.ceil(total/10000))),pts=sampleLine(c,cum,n),pages=new Map();
  const one=async p=>{const j=await getJSON(`https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${p[0].toFixed(5)}|${p[1].toFixed(5)}&ggsradius=10000&ggslimit=100&prop=coordinates|description|info&colimit=max`,{},20000);return Object.values((j&&j.query&&j.query.pages)||{});};
  for(let i=0;i<pts.length;i+=6){
    const rs=await Promise.allSettled(pts.slice(i,i+6).map(one));
    rs.forEach(r=>{if(r.status==='fulfilled')r.value.forEach(pg=>{if(pg&&pg.pageid)pages.set(pg.pageid,pg);});});
  }
  if(!pages.size)throw new Error('wikipedia');
  const out=[],fame=[];
  for(const pg of pages.values()){
    const cl=wclass(str(pg.description,200).toLowerCase());if(!cl)continue;
    const name=str(pg.title,120).replace(/\s*\(.*\)$/,'').split(',')[0].trim().slice(0,80);if(!name)continue;
    const len=fin(pg.length,1,1e8)?pg.length:1,f=Math.max(0,Math.min(2.5,(Math.log10(len)-3.7)*1.6));
    if(cl.fameOnly){fame.push({sub:cl.sub,name,f});continue;}
    const co=Array.isArray(pg.coordinates)&&pg.coordinates[0];if(!co||!okLL(co.lat,co.lon))continue;
    const nn=nearest(ix,co.lat,co.lon,cl.lim);if(nn.off>cl.lim)continue;
    const x=mk(cl.sub,name,nn.d,{bonus:-1.5*nn.off/cl.lim,lat:co.lat,lon:co.lon,r:cl.lim});x.fame=f;out.push(x);
  }
  return {out,fame};
}

/* Crossing a state line is a big moment for kids. Ask for the state at points along the route,
   then narrow down where it changes. Kept to one request a second, as the service asks. */
async function stateLines(ix){
  const {c,cum,total}=ix;if(total<30000)return [];
  const t0=Date.now(),wait=ms=>new Promise(r=>setTimeout(r,ms));
  const ask=async d=>{
    const p=pointAt(c,cum,d);
    try{const j=await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=5&lat=${p[0].toFixed(5)}&lon=${p[1].toFixed(5)}`,{headers:{'Accept-Language':'en'}},10000);
      const a=j&&j.address||{};return str(a.state||a.province||a.region||a.country,40);}
    catch(e){return '';}
    finally{await wait(1100);}
  };
  const n=Math.min(16,Math.max(2,Math.round(total/25000))),ds=[],ss=[];
  for(let k=0;k<=n;k++){if(Date.now()-t0>35000)return [];ds.push(total*k/n);ss.push(await ask(total*k/n));}
  const out=[];
  for(let k=0;k<n;k++){
    if(!ss[k]||!ss[k+1]||ss[k]===ss[k+1])continue;
    let lo=ds[k],hi=ds[k+1];
    for(let b=0;b<4&&Date.now()-t0<50000;b++){const mid=(lo+hi)/2,s=await ask(mid);if(s===ss[k])lo=mid;else if(s)hi=mid;else break;}
    const q=pointAt(c,cum,(lo+hi)/2);out.push(mk('sign',ss[k+1],(lo+hi)/2,{prec:true,lat:q[0],lon:q[1],r:3000}));
  }
  return out;
}

/* Merge the same place found by different sources, keep the best details. */
function merge(list,fame){
  const fm=new Map();fame.forEach(x=>{const k=x.sub+'|'+norm(x.name);fm.set(k,Math.max(fm.get(k)||0,x.f));});
  list.forEach(x=>{const k=x.sub+'|'+norm(x.full);if(fm.has(k))x.fame=Math.max(x.fame,fm.get(k));});
  list.sort((a,b)=>(b.prec-a.prec)||(b.s+b.fame-a.s-a.fame));
  const kept=[];
  for(const x of list){
    const g=GROUP[x.sub]||x.sub,near=(g==='town'||g==='fun')?2500:(x.sub==='wind'||x.sub==='tower'?5000:1500);
    const m=kept.find(y=>(GROUP[y.sub]||y.sub)===g&&(Math.abs(y.d-x.d)<near||(x.full&&norm(y.full)===norm(x.full))));
    if(!m){kept.push(x);continue;}
    m.fame=Math.max(m.fame,x.fame);
    if(!m.full&&x.full){m.full=x.full;}
    if(m.sub==='long'&&x.sub==='river'&&x.full){m.look=`We're on a long bridge over the ${x.full}! Look down at the water!`;m.full=m.full||x.full;}
    if(m.sub==='river'&&x.sub==='long'){m.sub='long';m.n='Long bridge';m.s=Math.max(m.s,x.s);m.look=`We're on a long bridge over the ${m.full||'river'}! Look down at the water!`;}
    if(m.sub==='tunnel'&&x.full&&!m.full)m.full=x.full;
    if(!m.prec&&x.prec){m.d=x.d;m.prec=true;m.lat=x.lat;m.lon=x.lon;m.r=x.r;}
  }
  return kept;
}
function chooseStops(cands,total,durS,customs){
  const mins=durS/60,N=mins<8?2:Math.max(3,Math.min(10,Math.round(mins/12)));
  const gap=Math.max(1200,total/(N+1)*.5),lo=Math.min(500,total*.03),hi=total-Math.min(400,total*.03);
  const pool=cands.filter(x=>x.d>lo&&x.d<hi).map(x=>({...x,score:x.s+x.fame}));
  const picked=[...customs],count={};
  for(;;){
    if(picked.length-customs.length>=N)break;
    let best=null,bv=-1e9;
    for(const x of pool){
      if(x.used||picked.some(p=>Math.abs(p.d-x.d)<gap))continue;
      const v=x.score-1.3*(count[GROUP[x.sub]||x.sub]||0);
      if(v>bv){bv=v;best=x;}
    }
    if(!best)break;
    best.used=true;picked.push(best);const g=GROUP[best.sub]||best.sub;count[g]=(count[g]||0)+1;
  }
  const ideas=pool.filter(x=>!x.used).sort((a,b)=>b.score-a.score).slice(0,15);
  return {picked:picked.sort((a,b)=>a.d-b.d),ideas:ideas.sort((a,b)=>a.d-b.d)};
}
const asStop=x=>({n:str(x.n,40)||str(x.full,40)||'Stop',full:str(x.full,80),k:x.k,m:x.d/MI,look:str(x.look,160),w:x.w||.5,c:!!x.c,lat:x.lat,lon:x.lon,r:x.r||300});
async function findStops(ix,durS){
  const customs=loadSpots().map(sp=>{const n=nearest(ix,sp.lat,sp.lon,500);return n.off<=300?{...sp,n:sp.t,full:'',d:n.d,w:.5,c:true}:null;}).filter(Boolean);
  const [o,w,s]=await Promise.allSettled([osmCands(ix),wikiCands(ix),stateLines(ix)]);
  if(o.status==='rejected'&&w.status==='rejected')return {stops:customs.sort((a,b)=>a.d-b.d).map(asStop),ideas:[],failed:true};
  const list=[...(o.status==='fulfilled'?o.value:[]),...(w.status==='fulfilled'?w.value.out:[]),...(s.status==='fulfilled'?s.value:[])];
  const fame=w.status==='fulfilled'?w.value.fame:[];
  const {picked,ideas}=chooseStops(merge(list,fame),ix.total,durS,customs);
  return {stops:picked.map(asStop),ideas:ideas.map(asStop),partial:o.status==='rejected'};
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
    const cum=cumOf(c),ix=routeIndex(c,cum);planIx=ix;
    status('Looking for fun things to spot… this can take up to a minute on long trips.');
    let found={stops:[],ideas:[]},note='';
    try{found=await findStops(ix,rt.duration);}catch(e){found={stops:[],ideas:[],failed:true};}
    if(found.failed)note='The landmark finder was busy, so only your own stops are shown. Try planning again in a minute, or add stops yourself.';
    else if(found.partial)note='Part of the landmark finder was busy, so there may be fewer stops than usual.';
    const stops=found.stops;ideas=found.ideas;
    const nick=($('nick').value.trim()||dest.name).slice(0,26);
    trip=cleanTrip({to:nick,full:dest.full,dest:[dest.lat,dest.lon],c,total:Math.max(.01,cum[cum.length-1]/MI),dur:rt.duration||1,mps:fin(rt.distance,1,1e8)&&rt.duration>0?rt.distance/rt.duration:undefined,stops,mi:0,mode:null,half:false,arrived:false,trav});
    if(!trip)throw new Error('That route could not be used. Try again.');
    const rec=loadRecent().filter(p=>Math.abs(p.lat-dest.lat)+Math.abs(p.lon-dest.lon)>.0005);
    rec.unshift(cleanPlace({nick,name:dest.name,full:dest.full,lat:dest.lat,lon:dest.lon}));store.set('awty-recent',rec.slice(0,6));renderRecent();
    status(note,!!found.failed);
    showPreview();
  }catch(e){status(e.name==='AbortError'?'That took too long. Check the connection and try again.':(e.message||'Something went wrong. Try again.'),true);}
  syncPlan();
});
function fmtDur(s){const m=Math.max(1,Math.round(s/60));return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';}
let ideas=[],planIx=null,editIdx=-1,dlgPlace=null,dlgKind='heart';
const PICS={heart:'Heart',home:'House',gas:'Gas',food:'Food',shop:'Store',park:'Park',barn:'Farm',town:'Town',fun:'Fun place',bridge:'Bridge',lake:'Water',tower:'Tower',castle:'Castle',plane:'Airport',stadium:'Stadium',star:'Star'};
function stopRow(s,buttons){
  const li=el('li'),sp=el('span');
  const sub=[s.full&&s.full!==s.n?s.full:'',s.c?'your spot':'','mile '+Math.round(s.m)].filter(Boolean).join(' · ');
  sp.append(el('b',null,s.n),el('small',null,sub));li.append(icon(s.k),sp);
  buttons.forEach(([txt,label,fn])=>{const b=el('button','x',txt);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',fn);li.append(b);});
  return li;
}
function showPreview(scroll=true){
  $('preview').hidden=false;
  $('pvTitle').textContent='Trip to '+trip.to;
  $('pvMeta').textContent=`${Math.round(trip.total)} miles, about ${fmtDur(trip.dur)} of driving. ${trip.stops.length} things to spot. Tap ✎ to rename one, × to drop it.`;
  const ol=$('pvStops');ol.replaceChildren();
  trip.stops.forEach((s,i)=>ol.append(stopRow(s,[
    ['✎','Edit '+s.n,()=>openDlg(i)],
    ['×','Remove '+s.n,()=>{const [r]=trip.stops.splice(i,1);if(!r.c){ideas.push(r);ideas.sort((a,b)=>a.m-b.m);}showPreview(false);}]
  ])));
  const il=$('pvIdeas');il.replaceChildren();
  ideas.forEach((s,i)=>il.append(stopRow(s,[['+','Add '+s.n,()=>{if(trip.stops.length>=20)return;ideas.splice(i,1);trip.stops.push(s);trip.stops.sort((a,b)=>a.m-b.m);showPreview(false);}]])));
  $('ideasBox').hidden=!ideas.length;
  if(scroll)$('preview').scrollIntoView({behavior:'smooth',block:'start'});
}
function renderPics(){
  const g=$('picGrid');g.replaceChildren();
  Object.entries(PICS).forEach(([k,label])=>{const b=el('button','pic');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(k===dlgKind));b.append(icon(k));b.addEventListener('click',()=>{dlgKind=k;renderPics();});g.append(b);});
}
function openDlg(i){
  editIdx=i;dlgPlace=null;
  const s=i>=0?trip.stops[i]:null;
  if(!planIx&&trip)planIx=routeIndex(trip.c,cumOf(trip.c));
  $('dlgTitle').textContent=s?'Edit stop':'Add your own stop';
  $('dlgWhere').hidden=!!s;$('spotQ').value='';$('spotRes').replaceChildren();$('spotInfo').hidden=true;$('dlgErr').textContent='';
  $('spotTitle').value=s?s.n:'';$('spotLook').value=s?s.look:'';
  dlgKind=s?s.k:'heart';renderPics();
  $('spotSaveRow').hidden=!!(s&&!s.c);$('spotSave').checked=true;
  $('stopDlg').hidden=false;(s?$('spotTitle'):$('spotQ')).focus();
}
async function spotSearch(){
  const q=$('spotQ').value.trim();if(!q)return;
  $('dlgErr').textContent='Searching…';
  try{
    const c=trip.c;let la0=90,la1=-90,lo0=180,lo1=-180;c.forEach(p=>{la0=Math.min(la0,p[0]);la1=Math.max(la1,p[0]);lo0=Math.min(lo0,p[1]);lo1=Math.max(lo1,p[1]);});
    const url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q='+encodeURIComponent(q)+`&viewbox=${(lo0-.2).toFixed(4)},${(la1+.2).toFixed(4)},${(lo1+.2).toFixed(4)},${(la0-.2).toFixed(4)}`;
    const r=await getJSON(url,{headers:{'Accept-Language':navigator.language||'en'}},15000);
    const list=(Array.isArray(r)?r:[]).slice(0,6).map(x=>{const full=str(x&&x.display_name,300);return cleanPlace({name:str(x&&x.name,80)||full.split(', ')[0],full,lat:+(x&&x.lat),lon:+(x&&x.lon)});}).filter(Boolean);
    $('dlgErr').textContent='';
    showResults($('spotRes'),list,p=>{
      dlgPlace=p;
      const pr=project(planIx.c,planIx.cum,p.lat,p.lon,0,planIx.c.length),off=pr.off/MI,info=$('spotInfo');
      info.hidden=false;
      info.textContent=(off<.2?`On the way, at mile ${Math.round(pr.d/MI)}.`:`About ${off<1?off.toFixed(1):Math.round(off)} miles from the route. It will pop up when you're closest, at mile ${Math.round(pr.d/MI)}.`)+' '+p.full;
      if(!$('spotTitle').value)$('spotTitle').value=p.name.slice(0,24);
    });
  }catch(e){$('dlgErr').textContent='Search did not work. Check the internet connection and try again.';}
}
$('spotSearch').addEventListener('click',spotSearch);
$('spotQ').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();spotSearch();}});
$('addStop').addEventListener('click',()=>openDlg(-1));
$('dlgCancel').addEventListener('click',()=>{$('stopDlg').hidden=true;});
$('stopForm').addEventListener('submit',e=>{
  e.preventDefault();
  const t=str($('spotTitle').value,24);if(!t){$('dlgErr').textContent='Give it a name the kids will see.';return;}
  const look=str($('spotLook').value,100)||`Look for ${t}!`;
  if(editIdx>=0){
    const s=trip.stops[editIdx];
    if(s.c&&$('spotSave').checked&&okLL(s.lat,s.lon))saveSpot({t,look,k:dlgKind,lat:s.lat,lon:s.lon},s);
    s.n=t;s.look=look;s.k=dlgKind;
  }else{
    if(!dlgPlace){$('dlgErr').textContent='Search for where it is, then pick it from the list.';return;}
    if(trip.stops.length>=20){$('dlgErr').textContent='That is the most stops one trip can hold. Remove one first.';return;}
    const pr=project(planIx.c,planIx.cum,dlgPlace.lat,dlgPlace.lon,0,planIx.c.length);
    trip.stops.push({n:t,full:dlgPlace.name,k:dlgKind,m:Math.min(trip.total,pr.d/MI),look,w:.5,c:true,lat:dlgPlace.lat,lon:dlgPlace.lon});
    trip.stops.sort((a,b)=>a.m-b.m);
    if($('spotSave').checked)saveSpot({t,look,k:dlgKind,lat:dlgPlace.lat,lon:dlgPlace.lon});
  }
  $('stopDlg').hidden=true;showPreview(false);
});
$('goBtn').addEventListener('click',()=>startTrip('gps'));
$('fakeBtn').addEventListener('click',()=>startTrip('fake'));

/* ---------- kids screen ---------- */
const sc=$('sc');
let tripGen=0,offHits=0,jumpHits=0,lastAccept=0,banner=null,lastProj=null,still=null,curO=0;
let arriveHits=0,ST=[],TOT=1,G=null,sx=1,mi=0,target=0,mode='gps',playing=false,fspd=0,arrived=false,watchId=null,moving=false,lastFix=0,wake=null,hudKey='',sound=store.get('awty-sound',true),saveT=0,lastT=0;
const FAKE=[180,60,20];
const EDGE=10; /* miles from the planned road that reach the edge of the screen */
const curDet=()=>{const d=trip&&trip.dets&&trip.dets[trip.dets.length-1];return d&&d.to==null?d:null;};

function startTrip(m){
  trip.mode=m;trip.mi=0;trip.dets=[];trip.stops.forEach(x=>{x.sd=false;x.seen=false;});trip.half=false;trip.almost=false;trip.arrived=false;trip.trav=trav;
  store.set('awty-trip',trip);
  enterKids(true);
}
/* Stops a detour went past without getting within a mile are "missed": faded, not counted. */
function layoutTrip(){
  if(!Array.isArray(trip.dets))trip.dets=[];
  trip.cum=cumOf(trip.c);TOT=Math.max(.1,trip.total);
  trip.stops.forEach(s=>{s.J=s.m;s.skip=!s.seen&&trip.dets.some(d=>s.m>d.from+1e-6&&s.m<(d.to==null?d.amax:d.to)-1e-6);});
  ST=[{n:'Start',k:'home',J:0,m:0},...trip.stops.filter(s=>!s.skip&&s.m<TOT),{n:trip.to,k:'goal',J:TOT,m:TOT}];
  for(let i=1;i<ST.length-1;i++){const w=Math.min(ST[i].w||.5,Math.max(.15,(ST[i].J-ST[i-1].J)*.6));ST[i].wb=w;ST[i].wa=Math.min(.3,w*.5);}
  hudKey='';
}
const skipSig=()=>trip.stops.map(s=>s.skip?1:0).join('');
function enterKids(fresh){
  mode=trip.mode;mi=target=trip.mi||0;arriveHits=0;arrived=!!trip.arrived;trav=trip.trav||trav;
  tripGen++;offHits=0;jumpHits=0;lastAccept=0;banner=null;lastProj=null;still=null;curO=0;
  layoutTrip();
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
function gpsNote(text){const n=$('gpsNote');n.hidden=!text;if(text)n.textContent=text;}
function idxAt(cum,d){let lo=0,hi=cum.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<d)lo=m;else hi=m;}return lo;}
/* Closest point on the planned road, and which side of it we are on (+ = left of the direction of travel). */
function projS(c,cum,lat,lon,i0,i1){
  const kx=111320*Math.cos(lat*Math.PI/180),ky=110540;
  let best={off:Infinity,d:0,sgn:1};
  i0=Math.max(0,i0|0);i1=Math.min(c.length-1,i1|0);
  for(let i=i0;i<i1;i++){
    const ax=(c[i][1]-lon)*kx,ay=(c[i][0]-lat)*ky,bx=(c[i+1][1]-lon)*kx,by=(c[i+1][0]-lat)*ky;
    const vx=bx-ax,vy=by-ay,L2=vx*vx+vy*vy;
    let u=L2?-(ax*vx+ay*vy)/L2:0;u=Math.max(0,Math.min(1,u));
    const qx=ax+vx*u,qy=ay+vy*u,off=Math.hypot(qx,qy);
    if(off<best.off)best={off,d:cum[i]+(cum[i+1]-cum[i])*u,sgn:(vy*qx-vx*qy)>=0?1:-1};
  }
  return best;
}
function advance(along,now){
  /* Never move backward, and ignore sudden jumps ahead unless the GPS keeps insisting. */
  if(along>target){
    const maxJump=((now-lastAccept)/1000*45+300)/MI;
    if(along-target<=maxJump||++jumpHits>=3){target=along;lastAccept=now;jumpHits=0;}
  }else jumpHits=0;
}
function onPos(p){
  const {latitude:lat,longitude:lon,accuracy,speed}=p.coords;
  if(!okLL(lat,lon)||!(accuracy<=150)||!trip)return; /* ignore rough fixes; car GPS is usually 5-20 m */
  const now=Date.now();lastLoc=[lat,lon];lastFix=now;moving=(speed||0)>1.5;
  const c=trip.c,cum=trip.cum,L=cum[cum.length-1];
  let pr=lastProj==null?projS(c,cum,lat,lon,0,c.length):projS(c,cum,lat,lon,idxAt(cum,lastProj*MI-40000),idxAt(cum,lastProj*MI+40000)+1);
  if(pr.off>16000)pr=projS(c,cum,lat,lon,0,c.length);
  const a=pr.d/MI,o=pr.sgn*pr.off/MI;lastProj=a;curO=Math.abs(o);
  /* Arrival needs a precise fix right at the destination, seen twice in a row (or once while stopped). */
  const dDest=hav([lat,lon],trip.dest);
  if(accuracy<=60&&(dDest<=35||(L-pr.d<=25&&dDest<=80))){
    arriveHits++;
    if(arriveHits>=2||(speed!=null&&speed<1.5)){if(curDet())endDetour(TOT,true);target=TOT;gpsNote('');return;}
  }else arriveHits=0;
  gpsNote('');
  let det=curDet();
  if(!det){
    if(pr.off>250&&dDest>300){if(++offHits<2)return;det=startDetour(a,o,[lat,lon],now);}
    else{offHits=0;advance(Math.min(a,TOT-.012),now);return;}
  }
  trackDetour(det,a,o,[lat,lon],now);
}
function setBanner(kick,text,icon,ms){banner={kick,text,icon,until:Date.now()+ms};hudKey='';}
function startDetour(a,o,pt,now){
  const from=Math.min(target,TOT);
  const det={from,to:null,pts:[[from,0,from,0]],amax:Math.max(from,a),pits:[],ll:pt,onHits:0};
  trip.dets.push(det);
  if(trip.dets.length>8)trip.dets.splice(0,trip.dets.length-8);
  offHits=0;still=null;
  layoutTrip();build();store.set('awty-trip',trip);
  setBanner('Detour!',"Ooh, a detour! Let's see where we go!",'sign',9000);speak("Ooh, a detour! Let's see where we go!");
  return det;
}
/* Follow the detour: the side road goes out as far as we really are from the planned road (10 miles
   reaches the edge of the screen), runs beside the road where we are along it, and creeps along the
   edge when we are far out. */
function trackDetour(det,a,o,pt,now){
  if(!det.ll)det.ll=pt;
  const moved=hav(det.ll,pt);
  if(moved<15){
    if(!still)still=now;
    else if(now-still>120000&&!det.pitNow&&Math.abs(o)*MI>150){det.pits.push(det.pts.length-1);det.pitNow=true;hudKey='';store.set('awty-trip',trip);}
  }else{still=null;if(det.pitNow){det.pitNow=false;hudKey='';}}
  if(Math.abs(o)*MI<=60){
    if(++det.onHits>=2){endDetour(a,false);return;}
  }else det.onHits=0;
  if(moved<40)return;
  const prev=det.pts[det.pts.length-1],dd=prev[3]+moved/MI;
  let ad;
  if(Math.abs(o)>=EDGE){const da=Math.abs(a-prev[0]);ad=Math.min(det.amax+.05*TOT,Math.max(prev[2],a)+Math.max(0,moved/MI-da)*.15);}
  else ad=Math.abs(prev[2]-prev[0])>.01?prev[2]+(a-prev[2])*.25:a;
  det.pts.push([a,o,Math.max(0,Math.min(TOT,ad)),dd]);det.ll=pt;
  if(det.pts.length>3000){det.pts.splice(1,1);if(det.turn!=null)det.turn=Math.max(0,det.turn-1);det.pits=det.pits.map(i=>Math.max(0,i-1));}
  /* Turned back? Once the distance from the road has clearly kept shrinking, the side road uses the
     whole width: it runs out to the edge, then comes back in proportion to the farthest we got. */
  if(det.turn==null){
    det.omax=Math.max(det.omax||0,Math.abs(o));
    const P=det.pts,n=P.length;let j=n-1;while(j>0&&dd-P[j][3]<.5)j--;
    const o0=Math.abs(P[j][1]),o1=Math.abs(o),steady=n>=3&&Math.abs(P[n-2][1])>=o1&&Math.abs(P[n-3][1])>=Math.abs(P[n-2][1]);
    if(steady&&dd-P[j][3]>=.3&&o0-o1>=.15&&o1<=det.omax-Math.max(.15,det.omax*.1))det.turn=n-1;
  }
  trip.stops.forEach(s=>{if(!s.seen&&Math.abs(o)<=1&&((prev[0]<s.m&&a>=s.m)||(prev[0]>s.m&&a<=s.m)))s.seen=true;});
  if(Math.abs(o)<=1)target=Math.max(target,Math.min(a,TOT-.012));
  det.amax=Math.max(det.amax,a);
  const sig=skipSig();layoutTrip();
  if(sig!==skipSig())build();else drawSides();
}
function endDetour(a,atDest){
  const det=curDet();if(!det)return;
  const to=atDest?TOT:Math.max(0,Math.min(a,TOT-.012)),last=det.pts[det.pts.length-1];
  det.pts.push([to,0,to,last[3]]);det.to=to;det.onHits=0;det.pitNow=false;still=null;
  if(to<target){target=to;}else target=Math.max(target,to);
  mi=target;lastAccept=Date.now();
  layoutTrip();build();store.set('awty-trip',trip);
  if(!atDest){setBanner('Back on our road!',"We're back on our road! Let's keep going.",'home',7000);speak("We're back on our road!");}
}

/* ---------- drawing ---------- */
function pathAt(P,fr){
  const {pts,cum,L}=P,d=Math.max(0,Math.min(1,fr))*L;
  let lo=0,hi=cum.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<d)lo=m;else hi=m;}
  const u=(d-cum[lo])/((cum[hi]-cum[lo])||1),a=pts[lo],b=pts[hi];
  const p0=pts[Math.max(0,lo-2)],p1=pts[Math.min(pts.length-1,hi+2)];
  return {x:a[0]+(b[0]-a[0])*u,y:a[1]+(b[1]-a[1])*u,dx:p1[0]-p0[0],dy:p1[1]-p0[1]};
}
function mkPath(pts){const cum=[0];for(let i=1;i<pts.length;i++)cum[i]=cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);return {pts,cum,L:cum[cum.length-1]||1};}
/* A detour sample (along, signed offset, drawn-along, driven) on screen. Left of travel is screen left
   when the road climbs the screen, and up when it runs across. */
function sideXY(q,f){
  const P=pathAt(G.main,q[2]/TOT),dir=q[1]>=0?-1:1,M=G.M;
  const wig=f>.9?5*Math.sin(q[3]*Math.PI*2/.6)*(f-.9)/.1:0;
  if(G.tall){const room=dir>0?G.W-M-P.x:P.x-M;return [P.x+dir*Math.max(0,room)*f+wig,P.y];}
  const room=dir>0?G.H-M-P.y:P.y-M;return [P.x,P.y+dir*Math.max(0,room)*f+wig];
}
/* Where we will probably meet the planned road again, once we are clearly heading back to it. */
function predictRejoin(det){
  const pts=det.pts,n=pts.length;if(n<4)return null;
  const now=pts[n-1];let j=n-1;
  while(j>0&&now[3]-pts[j][3]<.5)j--;
  const back=pts[j],o0=Math.abs(back[1]),o1=Math.abs(now[1]);
  if(now[3]-back[3]<.3||o0-o1<.15||o1<.05)return null;
  const slope=(now[0]-back[0])/(o0-o1);
  return Math.max(0,Math.min(TOT,Math.max(now[0]-3,Math.min(now[0]+15,now[0]+slope*o1))));
}
function drawSides(){
  const g=$('sides');if(!g||!G)return;
  let h='';const rw=G.rw*.85;
  trip.dets.forEach(det=>{
    const xy=[],at=[];
    det.pts.forEach((q,i)=>{
      const back=det.turn!=null&&i>det.turn,scale=back?Math.max(det.omax||0,.05):EDGE;
      at.push(xy.length);xy.push(sideXY(q,Math.min(1,Math.abs(q[1])/scale)));
      if(i===det.turn)xy.push(sideXY(q,1));
    });
    G.lastSide=xy;
    if(xy.length<2)return;
    const d='M'+xy.map(q=>f1(q[0])+' '+f1(q[1])).join('L');
    h+=`<path class="re" d="${d}" stroke-width="${f1(rw+6)}"/><path class="rd side" d="${d}" stroke-width="${f1(rw)}"/><path class="tr" d="${d}" stroke-width="${f1(rw*.42)}"/>`;
    if(det.to==null){
      const pr=predictRejoin(det);
      if(pr!=null){const A=xy[xy.length-1],B=pathAt(G.main,pr/TOT);h+=`<path class="guess" d="M${f1(A[0])} ${f1(A[1])}Q${f1(G.tall?A[0]:(A[0]+B.x)/2)} ${f1(G.tall?(A[1]+B.y)/2:A[1])} ${f1(B.x)} ${f1(B.y)}"/>`;}
    }
    det.pits.forEach(i=>{const p=det.pts[Math.min(i,det.pts.length-1)],q=det.turn!=null?sideXY(p,Math.min(1,Math.abs(p[1])/Math.max(det.omax||0,.05))):xy[Math.min(at[i]??xy.length-1,xy.length-1)],r=G.r*.8,k=(r/24*.92).toFixed(3);
      h+=`<g transform="translate(${f1(Math.max(r+6,Math.min(G.W-r-6,q[0])))},${f1(Math.max(r+6,q[1]-r-8))})"><circle class="ring" r="${f1(r+4)}"/><circle class="face" r="${f1(r)}"/><use href="#i-gas" transform="scale(${k})"/></g>`;});
  });
  g.innerHTML=h; /* numbers only */
}
function build(){
  const W=sc.clientWidth,H=sc.clientHeight;
  if(!W||!H||$('kids').hidden||!trip)return;
  const tall=W/H<1.1;
  const r=tall?Math.max(19,Math.min(26,W*.062)):Math.max(19,Math.min(27,Math.min(W,H)*.056));
  const R=r*1.3,rw=Math.max(14,Math.min(24,Math.min(W,H)*.045)),hz=tall?H*.17:H*.28;
  const pts=[],N=320,mx=R+24;
  for(let i=0;i<=N;i++){
    const t=i/N;let x,y;
    if(tall){const A=W*.12,y0=H-44,y1=2*R+30;y=y0-t*(y0-y1);x=W/2+A*Math.sin(Math.PI*2*1.25*t);}
    else{const A=H*.12;x=mx+t*(W-2*mx);y=H*.58+A*Math.sin(Math.PI*2*1.5*t+.4);}
    pts.push([x,y]);
  }
  G={W,H,tall,r,R,rw,M:22,main:mkPath(pts)};
  const mainAt=m=>pathAt(G.main,m/TOT);
  const drawn=[ST[0],...trip.stops.filter(s=>s.m<TOT),ST[ST.length-1]];
  let prevSide=0,prevY=-1e9,prevX=-1e9,flip=1;
  const B=drawn.map((st,i)=>{
    const last=i===drawn.length-1,p=mainAt(st.m),rad=last?R:r;
    let cx,cy,lx=0,ly=0,anc='middle';
    if(last){cx=p.x;cy=p.y-R-10;if(tall){lx=cx-R-8;ly=cy+5;anc='end';}else{lx=cx;ly=cy-R-10;}}
    else if(tall){
      let side=p.x>W/2+1?-1:1;
      if(side===prevSide&&Math.abs(p.y-prevY)<2*r+14)side=-side;
      prevSide=side;prevY=p.y;cx=p.x+side*(r+36);cy=p.y;
    }else{
      if(Math.abs(p.x-prevX)<2*r+16)flip=-flip;else flip=i%2?1:-1;
      prevX=p.x;cx=p.x;cy=p.y+flip*(r+30);lx=cx;ly=flip<0?cy-r-10:cy+r+20;
    }
    const name=st.n.length>14?st.n.slice(0,13).trim()+'…':st.n,w=name.length*7.6;
    if(!tall&&!last&&(ly>H-6||ly<16)){ly=cy+5;if(cx+rad+10+w<W-8){lx=cx+rad+8;anc='start';}else{lx=cx-rad-8;anc='end';}}
    if(anc==='middle')lx=Math.max(12+w/2,Math.min(W-12-w/2,lx));
    return {st,p,cx,cy,lx,ly,anc,rad,name,w,lab:!tall||last};
  });
  const rand=rng(4242+drawn.length*97+Math.round(TOT));
  let h=`<rect width="${W}" height="${H}" fill="url(#gsky)"/>`;
  for(let i=0;i<22;i++)h+=`<circle class="sk" cx="${f1(rand()*W)}" cy="${f1(8+rand()*hz*.85)}" r="${f1(.7+rand()*1.1)}"/>`;
  const sunX=W-44,sunY=40;
  h+=`<circle class="glow" cx="${sunX}" cy="${sunY}" r="28"/><circle class="sun" cx="${sunX}" cy="${sunY}" r="18"/><circle class="cr" cx="${sunX-5}" cy="${sunY-4}" r="3.6"/><circle class="cr" cx="${sunX+5}" cy="${sunY+6}" r="2.4"/>`;
  for(let i=0;i<3;i++){
    const cx=W*(.12+i*.3)+rand()*W*.1,cy=Math.max(26,hz*(.3+rand()*.35)),s=.7+rand()*.5;
    h+=`<g class="cl" transform="translate(${f1(cx)},${f1(cy)}) scale(${f1(s)})"><ellipse rx="24" ry="9"/><circle cx="-9" cy="-5" r="9"/><circle cx="6" cy="-8" r="11"/></g>`;
  }
  [[hz,14,.011],[hz+(H-hz)*.24,20,.008],[hz+(H-hz)*.55,24,.006]].forEach(([y0,a,fq],k)=>{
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
  B.forEach(b=>{h+=`<line class="post${b.st.skip?' skip':''}" x1="${f1(b.p.x)}" y1="${f1(b.p.y)}" x2="${f1(b.cx)}" y2="${f1(b.cy)}"/>`;});
  const d='M'+pts.map(q=>f1(q[0])+' '+f1(q[1])).join('L');
  h+=`<path class="re" d="${d}" stroke-width="${f1(rw+6)}"/><path class="rd" d="${d}" stroke-width="${f1(rw)}"/><path class="rc" d="${d}"/><path id="trail" class="tr" d="${d}" stroke-width="${f1(rw*.42)}" stroke-dasharray="0 ${f1(G.main.L+20)}"/><g id="sides"></g>`;
  B.forEach((b,i)=>{
    const k=(b.rad/24*.92).toFixed(3),sk=(b.rad/24*.95).toFixed(3),mid=b.st!==ST[0]&&b.st!==ST[ST.length-1];
    h+=`<g transform="translate(${f1(b.cx)},${f1(b.cy)})"><g class="bd${b.st.skip?' skip':''}" id="bd${i}"><circle class="ring" r="${f1(b.rad+4)}"/><circle class="face" r="${f1(b.rad)}"/><use href="#i-${KINDS.has(b.st.k)?b.st.k:'town'}" transform="translate(0,${f1(b.rad*.06)}) scale(${k})"/>${mid?`<use class="star" href="#star" transform="translate(${f1(b.rad*.8)},${f1(-b.rad*.8)}) scale(${sk})"/>`:''}</g></g>`;
  });
  B.forEach((b,i)=>{if(b.lab)h+=`<text class="lb${b.st.skip?' skip':''}" id="lb${i}" x="${f1(b.lx)}" y="${f1(b.ly)}" text-anchor="${b.anc}"></text>`;});
  h+=`<g id="tv"><g class="bob"><use href="#t-${DRIVERS.includes(trav)?trav:'pup'}"/></g></g>`;
  sc.innerHTML=h; /* built only from numbers and fixed names; place names are added below as plain text */
  B.forEach((b,i)=>{if(b.lab)$('lb'+i).textContent=b.name;});
  G.S=tall?Math.min(1.15,Math.max(.85,W/380)):Math.min(1.3,Math.max(.9,H/440));
  G.tv=$('tv');G.trail=$('trail');
  const at=new Map();B.forEach((b,i)=>at.set(b.st,i));
  G.bd=ST.map(st=>$('bd'+at.get(st)));G.cls=ST.map(()=>'');
  drawSides();
  const p=carPose(1);sx=p.dx<-.01?-1:1;hudKey='';
  update(p);
}
/* The car: on the planned road at our progress, or at the end of the side road during a detour. */
function carPose(dt){
  const det=curDet();
  let tx,ty,dx,dy;
  if(det&&G.lastSide&&G.lastSide.length){
    const xy=G.lastSide,A=xy[xy.length-1],P=xy[Math.max(0,xy.length-3)];
    tx=A[0];ty=A[1];dx=A[0]-P[0];dy=A[1]-P[1];
    if(Math.hypot(dx,dy)<1){const q=pathAt(G.main,det.from/TOT);dx=q.dx;dy=q.dy;}
  }else{const q=pathAt(G.main,mi/TOT);tx=q.x;ty=q.y;dx=q.dx;dy=q.dy;}
  if(!G.car||dt>=1)G.car={x:tx,y:ty};
  else{const k=Math.min(1,dt*3);G.car.x+=(tx-G.car.x)*k;G.car.y+=(ty-G.car.y)*k;}
  return {x:G.car.x,y:G.car.y,dx,dy};
}
/* Paint the planned road already driven (not the stretches a detour skipped). */
function paintTrail(){
  const L=G.main.L,iv=[];let cur=0,open=true;
  for(const d of trip.dets){
    if(d.from>cur)iv.push([cur,d.from]);
    if(d.to==null){open=false;break;}
    cur=d.to;
  }
  if(open&&mi>cur)iv.push([cur,mi]);
  const arr=[];let last=0;
  iv.forEach(([s,e],k)=>{s=s/TOT*L;e=e/TOT*L;if(k===0){if(s>0)arr.push(0,s);}else arr.push(Math.max(0,s-last));arr.push(Math.max(0,e-s));last=e;});
  arr.push(L+20);if(arr.length%2)arr.push(0);
  G.trail.setAttribute('stroke-dasharray',iv.length?arr.map(f1).join(' '):`0 ${f1(L+20)}`);
}
new ResizeObserver(()=>build()).observe(sc);

const doneAt=(st,i)=>i===0||st.seen||mi>=st.J-.001;
function nextIdx(){for(let i=1;i<ST.length;i++)if(!doneAt(ST[i],i))return i;return -1;}
function lookIdx(){
  const det=curDet();if(det&&curO>.3)return -1;
  for(let i=1;i<ST.length-1;i++){if(ST[i].seen)continue;const g=ST[i].J-mi;if(g<=ST[i].wb&&g>-ST[i].wa)return i;}return -1;
}
function fmtMi(v){return v<10?v.toFixed(1):String(Math.round(v));}

function update(p){
  if(!G||!G.tv)return;
  const LAST=ST.length-1,det=curDet();
  let a=Math.atan2(p.dy,Math.abs(p.dx)||1e-6)*180/Math.PI;a=Math.max(-28,Math.min(28,a));
  G.tv.setAttribute('transform',`translate(${f1(p.x)},${f1(p.y)}) scale(${(sx*G.S).toFixed(3)},${G.S.toFixed(3)}) rotate(${f1(a)})`);
  paintTrail();
  sc.classList.toggle('moving',(mode==='fake'&&playing)||(mode==='gps'&&moving&&Date.now()-lastFix<15000));
  const nx=nextIdx(),lk=lookIdx();
  ST.forEach((st,i)=>{
    let c='bd';
    if(doneAt(st,i))c+=' done';else if(i===nx)c+=' next';
    if(i===lk)c+=' near';
    if(G.cls[i]!==c&&G.bd[i]){G.bd[i].setAttribute('class',c);G.cls[i]=c;}
  });
  const left=Math.max(0,TOT-mi+(det?curO:0)),secs=left*MI/trip.mps,mins=Math.ceil(secs/60);
  const ban=banner&&Date.now()<banner.until?banner:null,pit=det&&det.pitNow;
  const key=[nx,lk,nx>0?fmtMi(ST[nx].J-mi):0,mins,arrived,ban&&ban.kick,pit].join('|');
  if(key===hudKey)return;
  hudKey=key;
  $('stars').textContent=ST.filter((s,i)=>i>0&&i<LAST&&doneAt(s,i)).length+' of '+(ST.length-2);
  $('eta').textContent=arrived?'Here!':fmtDur(secs);
  const c=Math.round(mins/22*2)/2;
  $('toons').textContent=arrived?'':c<=.5?'about half a cartoon':'about '+(c%1?(Math.floor(c)+'½'):c)+' cartoon'+(c>1?'s':'');
  const foot=$('foot'),set=(cls,kick,name,dist,icon)=>{foot.className=cls;$('footKick').textContent=kick;$('footName').textContent=name;$('footDist').textContent=dist;$('footIcon').setAttribute('href','#i-'+icon);};
  if(arrived)set('foot look','You did it!','We made it to '+trip.to,'','goal');
  else if(ban)set('foot look',ban.kick,ban.text,'',ban.icon);
  else if(pit)set('foot look','Pit stop!','Time for a quick break.','','gas');
  else if(lk>=0)set('foot look','Look out your window!',ST[lk].look,ST[lk].J-mi>=.05?fmtMi(ST[lk].J-mi)+' mi':'',ST[lk].k);
  else if(nx===LAST&&TOT-mi<=.3&&TOT>1&&!det)set('foot look','Almost there!','Look for '+trip.to+'!','','goal');
  else if(det)set('foot','On a detour','We will find our road again!','','sign');
  else if(nx>0)set('foot',nx===LAST?'Last stop':'Next stop',ST[nx].n,fmtMi(ST[nx].J-mi)+' mi',ST[nx].k);
}

function speak(text){
  if(!sound||!('speechSynthesis' in window))return;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.rate=.95;u.pitch=1.15;speechSynthesis.speak(u);}catch(e){}
}
function events(){
  const lk=lookIdx();
  if(lk>0&&!ST[lk].sd){ST[lk].sd=true;speak('Look out your window! '+ST[lk].look);}
  if(!trip.half&&TOT>3&&mi>=TOT/2&&mi<TOT*.9){trip.half=true;speak("We're halfway there!");}
  if(!trip.almost&&!arrived&&!curDet()&&TOT>1&&TOT-mi<=.3&&lookIdx()<0){trip.almost=true;speak(`Almost there! Look for ${trip.to}!`);}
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
    const p=carPose(dt),want=p.dx<-.01?-1:p.dx>.01?1:Math.sign(sx)||1;
    sx+=(want-sx)*Math.min(1,dt*9);if(Math.abs(sx)<.08)sx=.08*want;
    update(p);events();
    if(t-saveT>4000){saveT=t;trip.mi=target;store.set('awty-trip',trip);}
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
$('restartBtn').addEventListener('click',()=>{trip.mi=0;trip.dets=[];trip.stops.forEach(x=>{x.sd=false;x.seen=false;});trip.half=false;trip.almost=false;trip.arrived=false;store.set('awty-trip',trip);$('menu').hidden=true;enterKids(true);});
$('endBtn').addEventListener('click',()=>{try{localStorage.removeItem('awty-trip');}catch(e){}tripGen++;trip=null;exitKids();$('preview').hidden=true;});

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
  if(!clearArmed){clearArmed=true;b.textContent='Tap again to erase everything saved';setTimeout(()=>{clearArmed=false;b.textContent='Erase saved places, spots and trips';},5000);return;}
  try{localStorage.removeItem('awty-recent');localStorage.removeItem('awty-trip');localStorage.removeItem('awty-spots');}catch(e){}
  clearArmed=false;b.textContent='Erase saved places, spots and trips';trip=null;$('preview').hidden=true;renderRecent();showResume();status('Saved places, spots and trips erased from this phone.');
});
renderRecent();showResume();
const saved=loadTrip();
if(saved&&saved.mode&&!saved.arrived){trip=saved;enterKids(false);}
}
