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
const KINDS=new Set(['home','town','city','bridge','tower','wind','lake','plane','stadium','peak','castle','light','fun','goal','barn','food','train','tunnel','sign','park','heart','shop','star']);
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
      lat:okLL(x.lat,x.lon)?x.lat:undefined,lon:okLL(x.lat,x.lon)?x.lon:undefined,r:fin(x.r,10,10000)?x.r:300,sd:x.sd===true})).sort((a,b)=>a.m-b.m);
}
function cleanTrip(t){
  if(!t||typeof t!=='object'||!Array.isArray(t.c)||t.c.length<2||t.c.length>MAXPTS+1)return null;
  const c=[];
  for(const q of t.c){if(!Array.isArray(q)||!okLL(q[0],q[1]))return null;c.push([q[0],q[1]]);}
  if(!Array.isArray(t.dest)||!okLL(t.dest[0],t.dest[1])||!fin(t.total,.01,20000))return null;
  const total=t.total,stops=cleanStops(t.stops,total);
  /* Detours: side roads that branch off the planned road (and may rejoin it). */
  const dets=[];let lastTo=0;
  for(const d of (Array.isArray(t.dets)?t.dets:[]).slice(0,6)){
    if(!d||!Array.isArray(d.c)||d.c.length<2||d.c.length>4001||!fin(d.from,lastTo-1e-6,total)||!fin(d.len,.001,20000))break;
    const dc=[];for(const q of d.c){if(!Array.isArray(q)||!okLL(q[0],q[1])){dc.length=0;break;}dc.push([q[0],q[1]]);}
    if(dc.length<2)break;
    const to=d.to==null?null:fin(d.to,d.from,total)?d.to:undefined;if(to===undefined)break;
    dets.push({from:d.from,to,c:dc,len:d.len,stops:cleanStops(d.stops,d.len)});
    if(to==null)break;lastTo=to;
  }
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
const PICS={heart:'Heart',home:'House',food:'Food',shop:'Store',park:'Park',barn:'Farm',town:'Town',fun:'Fun place',bridge:'Bridge',lake:'Water',tower:'Tower',castle:'Castle',plane:'Airport',stadium:'Stadium',star:'Star'};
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
let tripGen=0,offSince=0,farHits=0,jumpHits=0,trail=[],departJ=0,lastAccept=0,lastReroute=0,rerouting=false,bannerUntil=0;
let arriveHits=0,ST=[],TOT=1,G=null,sx=1,mi=0,target=0,mode='gps',playing=false,fspd=0,arrived=false,watchId=null,lastIdx=null,moving=false,lastFix=0,wake=null,hudKey='',sound=store.get('awty-sound',true),saveT=0,lastT=0;
const FAKE=[180,60,20];

function startTrip(m){
  trip.mode=m;trip.mi=0;trip.dets=[];trip.stops.forEach(x=>{x.sd=false;});trip.half=false;trip.almost=false;trip.arrived=false;trip.trav=trav;
  store.set('awty-trip',trip);
  enterKids(true);
}
/* The journey is a chain of pieces: stretches of the planned road and side roads for detours.
   J = miles along the journey as actually driven. */
let PIECES=[],mainIx=null;
const mIx=()=>mainIx||(mainIx=routeIndex(trip.c,trip.cum));
function journey(){
  const P=[];let J=0,a=0;
  for(let i=0;i<trip.dets.length;i++){
    const d=trip.dets[i];
    P.push({seg:-1,a,b:d.from,J0:J});J+=Math.max(0,d.from-a);
    P.push({seg:i,a:0,b:d.len,J0:J});J+=d.len;
    if(d.to==null){a=null;break;}
    a=d.to;
  }
  if(a!=null){P.push({seg:-1,a,b:trip.total,J0:J});J+=Math.max(0,trip.total-a);}
  return {P,total:J};
}
function pieceAt(J){let p=PIECES[0];for(const q of PIECES)if(J>=q.J0-1e-9)p=q;return p;}
function layoutTrip(){
  if(!Array.isArray(trip.dets))trip.dets=[];
  trip.cum=cumOf(trip.c);trip.dets.forEach(d=>{d.cum=cumOf(d.c);if(!Array.isArray(d.stops))d.stops=[];});mainIx=null;
  const j=journey();PIECES=j.P;TOT=Math.max(.1,j.total);
  const list=[];
  trip.stops.forEach(s=>{
    s.seg=-1;s.J=null;s.skip=trip.dets.some(d=>s.m>d.from+1e-6&&(d.to==null||s.m<d.to-1e-6));
    if(s.skip)return;
    const p=PIECES.find(p=>p.seg===-1&&s.m>=p.a-1e-6&&s.m<=p.b+1e-6);
    if(p){s.J=p.J0+(s.m-p.a);list.push(s);}
  });
  trip.dets.forEach((d,i)=>{const p=PIECES.find(p=>p.seg===i);d.stops.forEach(s=>{s.seg=i;s.skip=false;s.J=p?p.J0+s.m:null;if(p)list.push(s);});});
  list.sort((a,b)=>a.J-b.J);
  ST=[{n:'Start',k:'home',J:0,m:0,seg:-1},...list.filter(s=>s.J<TOT),{n:trip.to,k:'goal',J:TOT,m:trip.total,seg:-1}];
  for(let i=1;i<ST.length-1;i++){const w=Math.min(ST[i].w||.5,Math.max(.15,(ST[i].J-ST[i-1].J)*.6));ST[i].wb=w;ST[i].wa=Math.min(.3,w*.5);}
  hudKey='';
}
function enterKids(fresh){
  mode=trip.mode;mi=target=trip.mi||0;arriveHits=0;arrived=!!trip.arrived;trav=trip.trav||trav;
  tripGen++;offSince=0;farHits=0;jumpHits=0;trail=[];lastAccept=0;rerouting=false;bannerUntil=0;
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
function cutAt(c,cum,d){const out=[];for(let i=0;i<c.length&&cum[i]<d;i++)out.push(c[i]);out.push(pointAt(c,cum,d));return out;}
function onPos(p){
  const {latitude:lat,longitude:lon,accuracy,speed}=p.coords;
  if(!okLL(lat,lon)||!(accuracy<=150)||!trip)return; /* ignore rough fixes; car GPS is usually 5-20 m */
  const now=Date.now();lastLoc=[lat,lon];lastFix=now;moving=(speed||0)>1.5;
  const dDest=hav([lat,lon],trip.dest),pc=pieceAt(target);
  let J,off,nearEnd=false;
  if(pc.seg===-1){
    const c=trip.c,cum=trip.cum,i0=Math.max(0,idxAt(cum,pc.a*MI-300)),i1=Math.min(c.length-1,idxAt(cum,pc.b*MI+60)+1);
    const pr=project(c,cum,lat,lon,i0,i1);off=pr.off;J=pc.J0+(pr.d/MI-pc.a);
    nearEnd=pc===PIECES[PIECES.length-1]&&cum[cum.length-1]-pr.d<=25;
  }else{
    const d=trip.dets[pc.seg],pr=project(d.c,d.cum,lat,lon,0,d.c.length),L=d.cum[d.cum.length-1];
    off=pr.off;J=pc.J0+pr.d/MI;nearEnd=d.to==null&&L-pr.d<=25;
    /* Reached the end of the side road: back on the planned road. */
    const nx=PIECES[PIECES.indexOf(pc)+1];
    if(nx&&L-pr.d<150){const m=nearest(mIx(),lat,lon,150);if(m.off<40&&m.d>=nx.a*MI-40){J=nx.J0+Math.max(0,m.d/MI-nx.a);off=m.off;}}
  }
  /* Arrival needs a precise fix right at the destination, seen twice in a row (or once while stopped). */
  if(accuracy<=60&&(dDest<=35||(nearEnd&&dDest<=80))){
    arriveHits++;
    if(arriveHits>=2||(speed!=null&&speed<1.5)){target=TOT;gpsNote('');return;}
  }else arriveHits=0;
  /* Off the road we're on: the driver waits. After a real detour (a minute away while moving,
     or half a mile off) ask for a new road, drawn as a side road off the planned one. */
  if(off>250&&dDest>400){
    if(!offSince){offSince=now;departJ=target;trail=[];farHits=0;}
    const lastT=trail[trail.length-1];
    if(!lastT||hav(lastT,[lat,lon])>25){if(trail.length<3000)trail.push([lat,lon]);}
    if(pc.seg>=0){
      /* Back on the planned road further along? Close the side road right here, no internet needed. */
      const m=nearest(mIx(),lat,lon,150);
      if(m.off<40&&m.d/MI>trip.dets[pc.seg].from+.1){closeDetour(pc,m.d,[lat,lon]);return;}
    }
    farHits=off>800?farHits+1:0;
    const due=(now-offSince>60000&&(speed==null||speed>3))||farHits>=2;
    if(!rerouting)gpsNote(due&&now-lastReroute<120000?'Off the planned road':'Taking a little detour…');
    if(due&&!rerouting&&now-lastReroute>=120000)reroute();
    return;
  }
  if(offSince){offSince=0;trail=[];farHits=0;}
  if(!rerouting)gpsNote('');
  /* Never move backward, and ignore sudden jumps ahead unless the GPS keeps insisting. */
  const along=Math.min(J,TOT-.012);
  if(along>target){
    const maxJump=((now-lastAccept)/1000*45+300)/MI;
    if(along-target<=maxJump||++jumpHits>=3){target=along;lastAccept=now;jumpHits=0;}
  }else jumpHits=0;
}
function closeDetour(pc,mainD,here){
  const d=trip.dets[pc.seg],dep=Math.max(0,(departJ-pc.J0)*MI);
  d.c=thinTo([...cutAt(d.c,d.cum,dep),...trail,here,pointAt(trip.c,trip.cum,mainD)],4000);
  d.cum=cumOf(d.c);d.len=Math.max(.01,d.cum[d.cum.length-1]/MI);d.to=mainD/MI;
  d.stops=d.stops.filter(s=>s.m*MI<=dep);
  trip.dets=trip.dets.slice(0,pc.seg+1);
  offSince=0;trail=[];farHits=0;
  layoutTrip();
  const nx=PIECES[PIECES.findIndex(p=>p.seg===pc.seg)+1];
  if(nx){target=Math.max(target,nx.J0);lastAccept=Date.now();}
  build();store.set('awty-trip',trip);gpsNote('');
}
/* Where does the new route join the planned road and stay on it? */
function findRejoin(nc,ix,minD){
  const offs=nc.map(p=>nearest(ix,p[0],p[1],120));
  for(let j=0;j<nc.length;j++){
    const o=offs[j];if(o.off>35||o.d<minD)continue;
    let ok=true;const step=Math.max(1,Math.floor((nc.length-j)/25));
    for(let k=j;k<nc.length;k+=step){if(offs[k].off>60||offs[k].d<o.d-60){ok=false;break;}}
    if(ok)return {j,d:o.d};
  }
  return null;
}
async function reroute(){
  if(rerouting||!lastLoc||!trip||mode!=='gps'||arrived)return;
  rerouting=true;lastReroute=Date.now();
  const gen=tripGen,here=lastLoc.slice(),depJ=offSince?departJ:target,pc=pieceAt(depJ);
  gpsNote('Finding a new road…');
  try{
    const ll=(la,lo)=>lo.toFixed(6)+','+la.toFixed(6);
    const r=await getJSON(`https://router.project-osrm.org/route/v1/driving/${ll(here[0],here[1])};${ll(trip.dest[0],trip.dest[1])}?overview=full&geometries=geojson`,{},20000);
    if(gen!==tripGen||!trip)return;
    const rt=r&&Array.isArray(r.routes)&&r.routes[0],gc=rt&&rt.geometry&&rt.geometry.coordinates;
    if(!Array.isArray(gc)||gc.length<2||!fin(rt.duration,1,1e7)||!fin(rt.distance,1,1e8))throw new Error('no route');
    const nc=gc.filter(q=>Array.isArray(q)&&okLL(q[1],q[0])).map(q=>[q[1],q[0]]);
    if(nc.length<2)throw new Error('no route');
    /* The side road starts where we left the planned road (or keeps the part of an earlier side road
       already driven), then follows our detour and the new route until it rejoins the planned road. */
    let anchor,prefix,idx=-1;
    if(pc.seg===-1){anchor=Math.min(trip.total,pc.a+Math.max(0,depJ-pc.J0));prefix=[pointAt(trip.c,trip.cum,anchor*MI)];}
    else{const d=trip.dets[pc.seg],dep=Math.max(0,(depJ-pc.J0)*MI);idx=pc.seg;anchor=d.from;prefix=cutAt(d.c,d.cum,dep);}
    const rj=findRejoin(nc,mIx(),(anchor+.05)*MI);
    const tail=rj?[...nc.slice(0,rj.j+1),pointAt(trip.c,trip.cum,rj.d)]:nc;
    const dc=thinTo([...prefix,...trail,...tail],4000),dcum=cumOf(dc),dix=routeIndex(dc,dcum);
    const hereD=nearest(dix,here[0],here[1],400).d;
    const det={from:anchor,to:rj?rj.d/MI:null,c:dc,len:Math.max(.01,dcum[dcum.length-1]/MI),stops:[]};
    if(idx>=0)trip.dets.splice(idx,trip.dets.length-idx,det);
    else{trip.dets=trip.dets.filter(d=>d.from<anchor);trip.dets.push(det);}
    trip.mps=Math.max(.5,Math.min(80,rt.distance/rt.duration));
    layoutTrip();
    const p=PIECES.find(q=>q.seg===trip.dets.indexOf(det));
    target=Math.max(target,p.J0+hereD/MI);lastAccept=Date.now();
    offSince=0;trail=[];farHits=0;
    build();store.set('awty-trip',trip);
    bannerUntil=Date.now()+9000;gpsNote('');speak("We're taking a different road! Hang on!");
  }catch(e){
    if(gen===tripGen){gpsNote('Off the planned road');lastReroute=Date.now()-60000;}
  }finally{if(gen===tripGen)rerouting=false;}
}

function pathAt(P,fr){
  const {pts,cum,L}=P,d=Math.max(0,Math.min(1,fr))*L;
  let lo=0,hi=cum.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<d)lo=m;else hi=m;}
  const u=(d-cum[lo])/((cum[hi]-cum[lo])||1),a=pts[lo],b=pts[hi];
  const p0=pts[Math.max(0,lo-2)],p1=pts[Math.min(pts.length-1,hi+2)];
  return {x:a[0]+(b[0]-a[0])*u,y:a[1]+(b[1]-a[1])*u,dx:p1[0]-p0[0],dy:p1[1]-p0[1]};
}
function mkPath(pts){const cum=[0];for(let i=1;i<pts.length;i++)cum[i]=cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);return {pts,cum,L:cum[cum.length-1]||1};}
function posAt(J){
  const p=pieceAt(Math.max(0,Math.min(J,TOT)));
  if(p.seg===-1)return pathAt(G.main,(p.a+(J-p.J0))/trip.total);
  return pathAt(G.br[p.seg],(J-p.J0)/trip.dets[p.seg].len);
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
  G={W,H,tall,r,R,rw,main:mkPath(pts),br:[]};
  const mainAt=m=>pathAt(G.main,m/trip.total);
  /* Planned-road badges (stops a detour skips stay, faded). */
  const drawn=[ST[0],...trip.stops,ST[ST.length-1]];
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
    return {st,p,cx,cy,lx,ly,anc,rad,lab:!tall||last};
  });
  /* Side roads for detours: a squiggle bulging toward the open side, from where we left the
     planned road to where we rejoin it (or to the destination). */
  trip.dets.forEach((d,i)=>{
    const A=mainAt(d.from),Bp=mainAt(d.to==null?trip.total:d.to),mid=mainAt((d.from+(d.to==null?trip.total:d.to))/2);
    const y0=Math.min(A.y,Bp.y)-r,y1=Math.max(A.y,Bp.y)+r,x0=Math.min(A.x,Bp.x)-r,x1=Math.max(A.x,Bp.x)+r;
    const crowd=sd=>B.filter(b=>tall?(b.cy>y0&&b.cy<y1&&Math.sign(b.cx-mid.x)===sd):(b.cx>x0&&b.cx<x1&&Math.sign(b.cy-mid.y)===sd)).length;
    const room=sd=>tall?(sd>0?W-mid.x:mid.x):(sd>0?H-mid.y:mid.y-hz*.6);
    const side=room(1)-70*crowd(1)>=room(-1)-70*crowd(-1)?1:-1;
    const bul=Math.max(48,Math.min(tall?120:105,room(side)*.55)),nx=tall?side:0,ny=tall?0:side;
    const P1=[A.x+nx*bul*1.35,A.y+ny*bul*1.35],P2=[Bp.x+nx*bul*1.35,Bp.y+ny*bul*1.35],bp=[];
    for(let k=0;k<=140;k++){
      const t=k/140,u=1-t,x=u*u*u*A.x+3*u*u*t*P1[0]+3*u*t*t*P2[0]+t*t*t*Bp.x,y=u*u*u*A.y+3*u*u*t*P1[1]+3*u*t*t*P2[1]+t*t*t*Bp.y;
      bp.push([x,y]);
    }
    const sq=bp.map((q,k)=>{
      const a=bp[Math.max(0,k-1)],b=bp[Math.min(bp.length-1,k+1)],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,t=k/140,w=7*Math.sin(Math.PI*2*2.5*t)*Math.sin(Math.PI*t);
      return [Math.max(8,Math.min(W-8,q[0]-dy/L*w)),Math.max(hz*.5,Math.min(H-8,q[1]+dx/L*w))];
    });
    G.br[i]={...mkPath(sq),nx,ny};
  });
  /* Side-road badges sit on the outer side of their road. */
  trip.dets.forEach((d,i)=>{const br=G.br[i];d.stops.forEach(st=>{
    const p=pathAt(br,st.m/d.len),cx=Math.max(r+6,Math.min(W-r-6,p.x+br.nx*(r+28))),cy=Math.max(r+6,Math.min(H-r-6,p.y+br.ny*(r+28)));
    B.push({st,p,cx,cy,lx:cx,ly:br.ny<0?cy-r-10:cy+r+20,anc:'middle',rad:r,lab:!tall});
  });});
  B.forEach(b=>{
    b.name=b.st.n.length>14?b.st.n.slice(0,13).trim()+'…':b.st.n;b.w=b.name.length*7.6;
    if(!tall&&b.st!==ST[ST.length-1]&&(b.ly>H-6||b.ly<16)){b.ly=b.cy+5;if(b.cx+b.rad+10+b.w<W-8){b.lx=b.cx+b.rad+8;b.anc='start';}else{b.lx=b.cx-b.rad-8;b.anc='end';}}
    if(b.anc==='middle')b.lx=Math.max(12+b.w/2,Math.min(W-12-b.w/2,b.lx));
  });
  const rand=rng(4242+drawn.length*97+Math.round(trip.total));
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
  const roads=[G.main,...G.br].flatMap(P=>P.pts.filter((_,k)=>k%3===0));
  const nearRoad=(x,y,m)=>roads.some(q=>Math.hypot(q[0]-x,q[1]-y)<m);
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
  const road=(P,w,id,cls)=>{const d='M'+P.pts.map(q=>f1(q[0])+' '+f1(q[1])).join('L');return `<path class="re" d="${d}" stroke-width="${f1(w+6)}"/><path class="rd${cls}" d="${d}" stroke-width="${f1(w)}"/><path class="rc" d="${d}"/><path id="${id}" class="tr" d="${d}" stroke-width="${f1(w*.42)}" stroke-dasharray="0 ${f1(P.L+20)}"/>`;};
  h+=road(G.main,rw,'trail','');
  G.br.forEach((P,i)=>{h+=road(P,rw*.85,'trailb'+i,' side');});
  B.forEach((b,i)=>{
    const k=(b.rad/24*.92).toFixed(3),sk=(b.rad/24*.95).toFixed(3),mid=b.st!==ST[0]&&b.st!==ST[ST.length-1];
    h+=`<g transform="translate(${f1(b.cx)},${f1(b.cy)})"><g class="bd${b.st.skip?' skip':''}" id="bd${i}"><circle class="ring" r="${f1(b.rad+4)}"/><circle class="face" r="${f1(b.rad)}"/><use href="#i-${KINDS.has(b.st.k)?b.st.k:'town'}" transform="translate(0,${f1(b.rad*.06)}) scale(${k})"/>${mid?`<use class="star" href="#star" transform="translate(${f1(b.rad*.8)},${f1(-b.rad*.8)}) scale(${sk})"/>`:''}</g></g>`;
  });
  B.forEach((b,i)=>{if(b.lab)h+=`<text class="lb${b.st.skip?' skip':''}" id="lb${i}" x="${f1(b.lx)}" y="${f1(b.ly)}" text-anchor="${b.anc}"></text>`;});
  h+=`<g id="tv"><g class="bob"><use href="#t-${DRIVERS.includes(trav)?trav:'pup'}"/></g></g>`;
  sc.innerHTML=h; /* built only from numbers and fixed names; place names are added below as plain text */
  B.forEach((b,i)=>{if(b.lab)$('lb'+i).textContent=b.name;});
  G.S=tall?Math.min(1.15,Math.max(.85,W/380)):Math.min(1.3,Math.max(.9,H/440));
  G.tv=$('tv');G.trail=$('trail');G.btr=G.br.map((_,i)=>$('trailb'+i));
  const at=new Map();B.forEach((b,i)=>at.set(b.st,i));
  G.bd=ST.map(st=>$('bd'+at.get(st)));G.cls=ST.map(()=>'');
  const p=posAt(mi);sx=p.dx<-.01?-1:1;hudKey='';
  update(p);
}
/* Paint the road already driven: planned-road stretches up to now, and each side road. */
function paintTrail(){
  const L=G.main.L,iv=[];
  PIECES.forEach(p=>{if(p.seg===-1&&mi>p.J0){const e=Math.min(p.b,p.a+(mi-p.J0));if(e>p.a)iv.push([p.a/trip.total*L,e/trip.total*L]);}});
  const arr=[];let cur=0;
  iv.forEach(([s,e],k)=>{if(k===0){if(s>0)arr.push(0,s);}else arr.push(Math.max(0,s-cur));arr.push(e-s);cur=e;});
  arr.push(L+20);if(arr.length%2)arr.push(0);
  G.trail.setAttribute('stroke-dasharray',iv.length?arr.map(f1).join(' '):`0 ${f1(L+20)}`);
  PIECES.forEach(p=>{if(p.seg>=0&&G.btr[p.seg]){const P=G.br[p.seg],f=Math.max(0,Math.min(1,(mi-p.J0)/trip.dets[p.seg].len));G.btr[p.seg].setAttribute('stroke-dasharray',`${f1(f*P.L)} ${f1(P.L+20)}`);}});
}
new ResizeObserver(()=>build()).observe(sc);

function nextIdx(){for(let i=1;i<ST.length;i++)if(ST[i].J>mi+.001)return i;return -1;}
function lookIdx(){for(let i=1;i<ST.length-1;i++){const g=ST[i].J-mi;if(g<=ST[i].wb&&g>-ST[i].wa)return i;}return -1;}
function fmtMi(v){return v<10?v.toFixed(1):String(Math.round(v));}

function update(p){
  if(!G||!G.tv)return;
  const LAST=ST.length-1;p=p||posAt(mi);
  let a=Math.atan2(p.dy,Math.abs(p.dx)||1e-6)*180/Math.PI;a=Math.max(-28,Math.min(28,a));
  G.tv.setAttribute('transform',`translate(${f1(p.x)},${f1(p.y)}) scale(${(sx*G.S).toFixed(3)},${G.S.toFixed(3)}) rotate(${f1(a)})`);
  paintTrail();
  sc.classList.toggle('moving',(mode==='fake'&&playing)||(mode==='gps'&&moving&&Date.now()-lastFix<15000));
  const nx=nextIdx(),lk=lookIdx();
  ST.forEach((st,i)=>{
    let c='bd';
    if(i===0||mi>=st.J-.001)c+=' done';else if(i===nx)c+=' next';
    if(i===lk)c+=' near';
    if(G.cls[i]!==c&&G.bd[i]){G.bd[i].setAttribute('class',c);G.cls[i]=c;}
  });
  const left=Math.max(0,TOT-mi),secs=left*MI/trip.mps,mins=Math.ceil(secs/60),ban=Date.now()<bannerUntil;
  const key=[nx,lk,nx>0?fmtMi(ST[nx].J-mi):0,mins,arrived,ban].join('|');
  if(key===hudKey)return;
  hudKey=key;
  $('stars').textContent=ST.filter((s,i)=>i>0&&i<LAST&&mi>=s.J-.001).length+' of '+(ST.length-2);
  $('eta').textContent=arrived?'Here!':fmtDur(secs);
  const c=Math.round(mins/22*2)/2;
  $('toons').textContent=arrived?'':c<=.5?'about half a cartoon':'about '+(c%1?(Math.floor(c)+'½'):c)+' cartoon'+(c>1?'s':'');
  const foot=$('foot');
  if(ban&&!arrived){foot.className='foot look';$('footKick').textContent='New road!';$('footName').textContent="We're taking a different road. Hang on!";$('footDist').textContent='';$('footIcon').setAttribute('href','#i-sign');}
  else if(arrived){foot.className='foot look';$('footKick').textContent='You did it!';$('footName').textContent='We made it to '+trip.to;$('footDist').textContent='';$('footIcon').setAttribute('href','#i-goal');}
  else if(lk>=0){foot.className='foot look';$('footKick').textContent='Look out your window!';$('footName').textContent=ST[lk].look;$('footDist').textContent=ST[lk].J-mi>=.05?fmtMi(ST[lk].J-mi)+' mi':'';$('footIcon').setAttribute('href','#i-'+ST[lk].k);}
  else if(nx===LAST&&TOT-mi<=.3&&TOT>1){foot.className='foot look';$('footKick').textContent='Almost there!';$('footName').textContent='Look for '+trip.to+'!';$('footDist').textContent='';$('footIcon').setAttribute('href','#i-goal');}
  else if(nx>0){foot.className='foot';$('footKick').textContent=nx===LAST?'Last stop':'Next stop';$('footName').textContent=ST[nx].n;$('footDist').textContent=fmtMi(ST[nx].J-mi)+' mi';$('footIcon').setAttribute('href','#i-'+ST[nx].k);}
}

function speak(text){
  if(!sound||!('speechSynthesis' in window))return;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.rate=.95;u.pitch=1.15;speechSynthesis.speak(u);}catch(e){}
}
function events(){
  const lk=lookIdx();
  if(lk>0&&!ST[lk].sd){ST[lk].sd=true;speak('Look out your window! '+ST[lk].look);}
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
    const p=posAt(mi),want=p.dx<-.01?-1:p.dx>.01?1:Math.sign(sx)||1;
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
  document.querySelectorAll('#fakeCtl .seg button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.s===fspd)));
  $('rerouteBtn').hidden=mode!=='gps'||arrived;};
gear.addEventListener('pointerdown',e=>{e.preventDefault();try{gear.setPointerCapture(e.pointerId);}catch(x){}gear.classList.add('holding');holdT=setTimeout(openMenu,900);});
['pointerup','pointercancel'].forEach(ev=>gear.addEventListener(ev,()=>{clearTimeout(holdT);gear.classList.remove('holding');}));
gear.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openMenu();}});
gear.addEventListener('contextmenu',e=>e.preventDefault());
$('closeMenu').addEventListener('click',()=>{$('menu').hidden=true;});
$('sound').addEventListener('change',e=>{sound=e.target.checked;store.set('awty-sound',sound);if(!sound)try{speechSynthesis.cancel();}catch(x){}});
document.querySelectorAll('#fakeCtl .seg button').forEach(b=>b.addEventListener('click',()=>{fspd=+b.dataset.s;document.querySelectorAll('#fakeCtl .seg button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(!arrived)playing=true;}));
$('rerouteBtn').addEventListener('click',()=>{$('menu').hidden=true;if(mode==='gps'&&!arrived){offSince=0;trail=[];lastReroute=0;reroute();}});
$('hereBtn').addEventListener('click',()=>{$('menu').hidden=true;if(!arrived){target=TOT;mi=TOT;}});
$('restartBtn').addEventListener('click',()=>{trip.mi=0;trip.dets=[];trip.stops.forEach(x=>{x.sd=false;});trip.half=false;trip.almost=false;trip.arrived=false;store.set('awty-trip',trip);$('menu').hidden=true;enterKids(true);});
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
