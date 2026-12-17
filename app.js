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
const rng=seed=>{let s=seed%2147483646+1;return()=>(s=s*16807%2147483647)/2147483647;};
/* Most stops one trip can hold (a stop every mile on a long drive). */
const MAXS=150;
const KINDS=new Set(['home','town','city','bridge','tower','wind','lake','plane','stadium','peak','castle','light','fun','goal','barn','food','train','tunnel','sign','park','heart','shop','star','gas','signal','donut','ice','fire','field']);
const DRIVERS=['dino','pup','kitty','monkey','giraffe'];
const DNAME={dino:'Dino',pup:'Pup',kitty:'Kitty',monkey:'Monkey',giraffe:'Giraffe'};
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
  return (Array.isArray(list)?list:[]).filter(x=>x&&KINDS.has(x.k)&&fin(x.m,0,max)).slice(0,MAXS)
    .map(x=>({n:str(x.n,40)||'Stop',full:str(x.full,80),k:x.k,m:x.m,look:str(x.look,160)||'Look out your window!',w:fin(x.w,.05,3)?x.w:.5,c:x.c===true,
      lat:okLL(x.lat,x.lon)?x.lat:undefined,lon:okLL(x.lat,x.lon)?x.lon:undefined,r:fin(x.r,10,10000)?x.r:300,sd:x.sd===true,seen:x.seen===true,
      sub:typeof x.sub==='string'&&/^[a-z]{2,12}$/.test(x.sub)?x.sub:undefined})).sort((a,b)=>a.m-b.m);
}
function cleanTrip(t){
  if(!t||typeof t!=='object'||!Array.isArray(t.c)||t.c.length<2||t.c.length>MAXPTS+1)return null;
  const c=[];
  for(const q of t.c){if(!Array.isArray(q)||!okLL(q[0],q[1]))return null;c.push([q[0],q[1]]);}
  if(!Array.isArray(t.dest)||!okLL(t.dest[0],t.dest[1])||!fin(t.total,.01,20000))return null;
  const total=t.total,stops=cleanStops(t.stops,total);
  /* Stoplights along the planned road, in miles, for the counting game. */
  const lights=(Array.isArray(t.lights)?t.lights:[]).filter(v=>fin(v,0,total)).slice(0,300).sort((a,b)=>a-b);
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
    dur:fin(t.dur,1,1e7)?t.dur:total*65,stops,dets,lights,ls:Number.isInteger(t.ls)&&t.ls>=0&&t.ls<=lights.length?t.ls:0,mi:fin(t.mi,0,40000)?t.mi:0,
    mps:fin(t.mps,.5,80)?t.mps:Math.max(.5,Math.min(80,total*MI/(fin(t.dur,1,1e7)?t.dur:total*65))),
    mode:t.mode==='fake'||t.mode==='gps'?t.mode:null,
    half:t.half===true,almost:t.almost===true,arrived:t.arrived===true,trav:DRIVERS.includes(t.trav)?t.trav:'dino',ride:t.ride==='jeep'?'jeep':'car'};
}
const loadRecent=()=>(Array.isArray(store.get('awty-recent',[]))?store.get('awty-recent',[]):[]).map(cleanPlace).filter(Boolean).slice(0,6);
const loadTrip=()=>cleanTrip(store.get('awty-trip',null));
/* The talking voice: which of the phone's voices, how fast, how high. Names come from the phone and are shown as text only. */
const RATES=[.8,.95,1.1],PITCHES=[.9,1.15,1.35];
function loadVoice(){
  const o=store.get('awty-voice',{})||{};
  return {engine:o.engine==='phone'?'phone':'heart',uri:str(o.uri,300),name:str(o.name,200),rate:RATES.includes(o.rate)?o.rate:.95,pitch:PITCHES.includes(o.pitch)?o.pitch:1.15};
}
/* The built-in voice's own speeds for Slower / Normal / Faster. */
const kSpeed=r=>r<.9?.85:r>1?1.15:1;
function voiceList(){
  if(!('speechSynthesis' in window))return [];
  let all=[];try{all=speechSynthesis.getVoices()||[];}catch(e){}
  const lang=(navigator.language||'en').slice(0,2).toLowerCase(),mine=all.filter(v=>String(v.lang||'').toLowerCase().startsWith(lang));
  return (mine.length?mine:all).slice(0,80);
}
function findVoice(V){const L=voiceList();return (V.uri&&L.find(v=>v.voiceURI===V.uri))||(V.name&&L.find(v=>v.name===V.name))||null;}
function renderVoices(){
  const L=voiceList(),sel=$('voiceSel'),V=loadVoice();
  $('voiceCard').hidden=false;
  sel.replaceChildren();
  const h=document.createElement('option');h.value='heart';h.textContent='Heart (built into the app)';sel.append(h);
  if('speechSynthesis' in window){
    const d=document.createElement('option');d.value='';d.textContent="Phone's usual voice";sel.append(d);
    L.forEach((v,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=str(v.name,60)+(v.lang?' ('+str(v.lang,12)+')':'');sel.append(o);});
  }
  const cur=findVoice(V);sel.value=V.engine==='heart'?'heart':cur?String(L.indexOf(cur)):'';
  for(const [id,val] of [['voiceRate',V.rate],['voicePitch',V.pitch]])$(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.v===val)));
  $('pitchRow').hidden=V.engine==='heart';
  voiceNote();
}
function saveVoice(ch){store.set('awty-voice',{...loadVoice(),...ch});renderVoices();}

/* What this family likes: kinds of stops they keep or drop, and nicknames they gave found stops. */
function loadLikes(){
  const o=store.get('awty-likes',{}),adj={};
  if(o&&typeof o==='object'&&o.adj&&typeof o.adj==='object')for(const [k,v] of Object.entries(o.adj))if(/^[a-z]{2,12}$/.test(k)&&fin(v,-3,3))adj[k]=v;
  const nick=(o&&Array.isArray(o.nick)?o.nick:[]).filter(x=>x&&okLL(x.lat,x.lon)&&typeof x.s==='string'&&/^[a-z]{2,12}$/.test(x.s))
    .map(x=>({s:x.s,lat:x.lat,lon:x.lon,t:str(x.t,24),look:str(x.look,100)})).filter(x=>x.t).slice(0,60);
  return {adj,nick};
}
const grpOf=sub=>(Finder.GROUP&&Finder.GROUP[sub])||sub;
function like(sub,delta){
  if(!sub||sub==='custom')return;
  const L=loadLikes(),g=grpOf(sub);L.adj[g]=Math.max(-3,Math.min(3,(L.adj[g]||0)+delta));store.set('awty-likes',L);
}
function rememberNick(s,t,look){
  if(!s.sub||!okLL(s.lat,s.lon))return;
  const L=loadLikes();L.nick=L.nick.filter(n=>!(grpOf(n.s)===grpOf(s.sub)&&hav([n.lat,n.lon],[s.lat,s.lon])<300));
  L.nick.unshift({s:s.sub,lat:s.lat,lon:s.lon,t,look});L.nick=L.nick.slice(0,60);store.set('awty-likes',L);
}
const nickFinder=L=>x=>{if(!okLL(x.lat,x.lon))return null;const n=L.nick.find(n=>grpOf(n.s)===grpOf(x.sub)&&hav([n.lat,n.lon],[x.lat,x.lon])<300);return n?{t:n.t,look:n.look}:null;};
/* "My spots": places a parent added by hand, remembered for future trips that pass them. */
const cleanSpot=x=>{if(!x||typeof x!=='object'||!okLL(x.lat,x.lon)||!KINDS.has(x.k))return null;const t=str(x.t,24);return t?{t,look:str(x.look,100)||`Look for ${t}!`,k:x.k,lat:x.lat,lon:x.lon}:null;};
const loadSpots=()=>{const a=store.get('awty-spots',[]);return (Array.isArray(a)?a:[]).map(cleanSpot).filter(Boolean).slice(0,40);};
function saveSpot(sp,old){
  const a=loadSpots().filter(x=>!(old&&Math.abs(x.lat-old.lat)<1e-6&&Math.abs(x.lon-old.lon)<1e-6)&&!(Math.abs(x.lat-sp.lat)<1e-6&&Math.abs(x.lon-sp.lon)<1e-6));
  const c=cleanSpot(sp);if(c)a.unshift(c);store.set('awty-spots',a.slice(0,40));
}
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v,(key,val)=>key==='cum'?undefined:val));}catch(e){}}};
/* Voice picker on the setup screen (needs store, so it starts here). */
if('speechSynthesis' in window){try{speechSynthesis.addEventListener('voiceschanged',renderVoices);}catch(e){}}
$('voiceSel').addEventListener('change',e=>{
  if(e.target.value==='heart'){saveVoice({engine:'heart'});if(Voice.state==='off'||Voice.state==='failed')Voice.load();prepVoice();testVoice('Hi! I will tell you what to look for.');return;}
  const v=voiceList()[+e.target.value];saveVoice({engine:'phone',...(v?{uri:str(v.voiceURI,300),name:str(v.name,200)}:{uri:'',name:''})});speak('Hi! I will tell you what to look for.',true);
});
$('voiceRate').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&RATES.includes(+b.dataset.v)){saveVoice({rate:+b.dataset.v});prepVoice();}});
$('voicePitch').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&PITCHES.includes(+b.dataset.v))saveVoice({pitch:+b.dataset.v});});
$('voiceTest').addEventListener('click',()=>testVoice("Look out your window! Here comes a really long bridge! What can you see down below?"));
$('voiceGet').addEventListener('click',()=>{Voice.load();});
/* Try the voice. With the built-in voice it also shows how long this phone takes to make a line. */
let testNote='';
async function testVoice(text){
  const V=loadVoice();
  if(V.engine!=='heart'||Voice.state!=='ready'){testNote='';speak(text,true);return;}
  testNote='Making it…';voiceNote();
  const r=await Voice.sayNow(text,kSpeed(V.rate));
  testNote=r?(r.ms?`This phone took ${(r.ms/1000).toFixed(1)} s to make ${r.sec.toFixed(1)} s of talking.`:''):'That did not work, so the phone\'s voice will talk instead.';
  if(!r||r.silent)speak(text,true);
  voiceNote();
}
function voiceNote(){
  const V=loadVoice(),st=Voice.state,n=$('voiceState'),g=$('voiceGet');
  if(V.engine!=='heart'){n.textContent='';g.hidden=true;return;}
  g.hidden=!(st==='off'||st==='failed');g.textContent=st==='failed'?'Try again':`Download it (about ${Voice.MB} MB)`;
  n.textContent=st==='ready'?'The Heart voice is on this phone and ready.'+(testNote?' '+testNote:'')
    :st==='loading'?`Downloading the Heart voice: ${Voice.pct}%. This happens once; the phone's voice talks until it's done.`
    :st==='failed'?"The Heart voice didn't load, so the phone's voice will talk for now."
    :`The Heart voice is a one-time download of about ${Voice.MB} MB. Wi-Fi is best. Until then the phone's voice talks.`;
}
/* Every line this trip will say, in the order it will be heard, so the built-in voice can make them ahead of time. */
const startLine=()=>`Let's go to ${trip.to}! Watch for ${trip.stops.length?trip.stops.length+' fun things on the way':'the road'}.${ride==='jeep'?" Let's pick up all our friends!":''}`;
const arriveLine=()=>`We made it to ${trip.to}!${ride==='jeep'?' Everybody made it!':''}`;
function tripLines(){
  if(!trip)return [];
  const PK=pickups(),ev=[...trip.stops.map(s=>[s.m,stopLine(s,PK)]),...(trip.lights||[]).map((l,i,a)=>i===0||l-a[i-1]>.3?[l,`Stoplight number ${i+1}! Is it red or green?`]:null).filter(Boolean),[trip.total/2,"We're halfway there!"]];
  ev.sort((a,b)=>a[0]-b[0]);
  return [startLine(),...ev.map(e=>e[1]),`Almost there! Look for ${trip.to}!`,arriveLine(),"Ooh, a detour! Let's see where we go!","We're back on our road!"];
}
let prepT=null;
function prepVoice(){clearTimeout(prepT);prepT=setTimeout(()=>{const V=loadVoice();if(V.engine==='heart'&&trip)Voice.prepare(tripLines(),kSpeed(V.rate));voiceLinesNote();},400);}
function voiceLinesNote(){
  const p=$('pvVoice');if(!p)return;const V=loadVoice(),c=Voice.count();
  p.textContent=V.engine!=='heart'||!trip||!c.all?'':Voice.state==='ready'?(c.ready>=c.all?'Heart voice: all lines ready.':`Heart voice: getting lines ready, ${c.ready} of ${c.all}. You can start any time; the phone's voice fills in until they're done.`)
    :Voice.state==='loading'?`Heart voice: downloading, ${Voice.pct}%.`:'';
}
Voice.on(()=>{voiceNote();voiceLinesNote();});
renderVoices();
/* Sound can only start after a tap, so wake the built-in voice's speaker on the first one. */
document.addEventListener('pointerdown',()=>Voice.unlock(),{capture:true,passive:true});
/* Built-in voice: load the copy already on the phone; download it on its own only when the phone says it's on Wi-Fi.
   iPhones (and some others) don't say, so there the parent taps "Download it" instead of losing 105 MB of mobile data. */
if(loadVoice().engine==='heart')Voice.checkCached().then(have=>{
  if(have)return;const c=navigator.connection;
  if(c&&!c.saveData&&(c.type==='wifi'||c.type==='ethernet'))Voice.load();
});

/* ---------- geography helpers ---------- */
function here(timeout=15000){
  return new Promise((res,rej)=>{
    if(!navigator.geolocation)return rej(new Error('This phone does not share location with the browser.'));
    navigator.geolocation.getCurrentPosition(p=>{lastLoc=[p.coords.latitude,p.coords.longitude];res(lastLoc);},e=>rej(new Error(e.code===1?'Location is blocked. Allow location for this site, or pick "Somewhere else".':'Could not get a GPS fix. Try again outside, or pick "Somewhere else".')),{enableHighAccuracy:true,timeout,maximumAge:60000});
  });
}
let lastLoc=null;

/* ---------- setup screen ---------- */
let dest=null,from=null,trav=store.get('awty-driver','dino'),ride=store.get('awty-ride','car'),trip=null;
if(!DRIVERS.includes(trav))trav='dino';
if(ride!=='jeep')ride='car';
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
/* A name that fits the kids' screen: no "(…)" and cut at a whole word. */
function shortName(s){
  s=String(s||'').replace(/\s*\([^)]*\)\s*/g,' ').replace(/\s+/g,' ').trim();if(s.length<=26)return s;
  const c=s.slice(0,27),i=c.lastIndexOf(' ');return (i>=8?c.slice(0,i):s.slice(0,26)).replace(/[\s,;:–-]+$/,'');
}
/* One destination at a time: once picked, the search and recent places step aside until "Change". */
function pickDest(p){
  dest=p;$('destSearch').hidden=true;$('destPicked').hidden=false;$('destTitle').textContent=p.nick||p.name;$('destFull').textContent=p.full;$('nick').value=p.nick||shortName(p.name);
  $('preview').hidden=true;syncPlan();
}
$('destChange').addEventListener('click',()=>{
  dest=null;$('destPicked').hidden=true;$('destSearch').hidden=false;$('destRes').replaceChildren();$('destQ').value='';$('preview').hidden=true;syncPlan();$('destQ').focus();
});
function syncPlan(){
  const other=document.querySelector('input[name=from]:checked').value==='other';
  $('planBtn').disabled=!dest||(other&&!from);
}
function renderRecent(){
  const rec=loadRecent(),box=$('recent');box.replaceChildren();
  rec.forEach(p=>{const b=el('button','chip',p.nick);b.type='button';b.addEventListener('click',()=>{$('destRes').replaceChildren();pickDest(p);});box.appendChild(b);});
  $('recentBox').hidden=!rec.length;
  $('clearData').hidden=!rec.length&&!store.get('awty-trip',null)&&!loadSpots().length&&!store.get('awty-likes',null);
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
  b.addEventListener('click',()=>{if(!DRIVERS.includes(b.dataset.t))return;trav=b.dataset.t;store.set('awty-driver',trav);document.querySelectorAll('.trv').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderRides();prepVoice();});
});
document.querySelectorAll('.ride').forEach(b=>b.addEventListener('click',()=>{ride=b.dataset.r==='jeep'?'jeep':'car';store.set('awty-ride',ride);renderRides();prepVoice();}));
/* Safari jeep: the driver up front and friends behind, nearest seat first. Built only from fixed names. */
const SEATS=[[-24,-17],[-35,-27],[-46,-17],[-57,-27]];
function jeepSvg(drv,riders,hop){
  const s=.84;let h='<use href="#jeepback"/>';
  /* Back bench (higher) first, so the front bench sits in front of it. */
  for(const i of [3,1,2,0]){
    if(i>=riders.length||!DRIVERS.includes(riders[i]))continue;const [cx,cy]=SEATS[i];
    h+=`<g${i===hop?' class="hop"':''}><use href="#h-${riders[i]}" transform="translate(${(cx+5*s).toFixed(2)},${(cy+21*s).toFixed(2)}) scale(${s})"/></g>`;
  }
  return h+`<use href="#h-${DRIVERS.includes(drv)?drv:'dino'}" transform="translate(0,2)"/><use href="#jeepbody"/>`;
}
function renderRides(){
  $('rideCar').innerHTML=`<use href="#t-${trav}"/>`; /* fixed names only */
  $('rideJeep').innerHTML=jeepSvg(trav,DRIVERS.filter(d=>d!==trav),-1);
  document.querySelectorAll('.ride').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.r===ride)));
}
renderRides();
/* Who hops into the jeep where: the other four, at stops spread over the trip (the last about four-fifths of the way).
   With no stops they ride from the start. */
function pickups(){
  const out=new Map();if(ride!=='jeep'||!trip)return out;
  const mids=trip.stops.filter(s=>s.m<trip.total),others=DRIVERS.filter(d=>d!==trav);
  others.forEach((a,k)=>{const st=mids.length?mids[Math.min(mids.length-1,Math.floor((k+1)*mids.length/(others.length+1)))]:null;if(!out.has(st))out.set(st,[]);out.get(st).push(a);});
  return out;
}
const andList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
function stopLine(st,PK){
  const names=PK.get(st);let t='Look out your window! '+st.look;
  if(names){const all=[...PK.values()].flat(),last=names.includes(all[all.length-1]);t+=` ${andList(names.map(n=>DNAME[n]))} hopped into the jeep!${last?' Everybody is here!':''}`;}
  return t;
}
function aboard(PK,at){const a=[];for(const [st,names] of PK)if(!st||at>=st.m-.001)a.push(...names);return a;}


$('planBtn').addEventListener('click',async()=>{
  $('planBtn').disabled=true;$('preview').hidden=true;
  try{
    let start;
    if(document.querySelector('input[name=from]:checked').value==='other')start=[from.lat,from.lon];
    else{status('Finding where we are…');start=await here();}
    status('Finding the route…');
    if(!okLL(start[0],start[1])||!okLL(dest.lat,dest.lon))throw new Error('That place has no usable location. Try another search.');
    const ll=(lat,lon)=>lon.toFixed(6)+','+lat.toFixed(6);
    const r=await getJSON(`https://router.project-osrm.org/route/v1/driving/${ll(start[0],start[1])};${ll(dest.lat,dest.lon)}?overview=full&geometries=geojson&annotations=duration`,{},25000);
    const rt=r&&Array.isArray(r.routes)&&r.routes[0],gc=rt&&rt.geometry&&rt.geometry.coordinates;
    if(!Array.isArray(gc)||gc.length<2||!fin(rt.duration,0,1e7))throw new Error('No driving route found to that place.');
    const c=thin(gc.filter(q=>Array.isArray(q)&&okLL(q[1],q[0])).map(q=>[q[1],q[0]]));
    if(c.length<2)throw new Error('No driving route found to that place.');
    const cum=cumOf(c),ix=routeIndex(c,cum);planIx=ix;
    /* Driving time along the route (from the routing service), so call-outs can be spaced in seconds, not just miles. */
    let timeAt=null;
    const an=rt.legs&&rt.legs[0]&&rt.legs[0].annotation&&rt.legs[0].annotation.duration;
    if(Array.isArray(an)&&an.length===gc.length-1&&an.every(v=>fin(v,0,1e5))&&gc.every(q=>Array.isArray(q)&&okLL(q[1],q[0]))){
      const rc=cumOf(gc.map(q=>[q[1],q[0]])),tt=[0];for(let i=0;i<an.length;i++)tt.push(tt[i]+an[i]);
      const k=rc[rc.length-1]/Math.max(1,cum[cum.length-1]);
      timeAt=d=>{const x=Math.max(0,Math.min(rc[rc.length-1],d*k));let lo=0,hi=rc.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(rc[m]<=x)lo=m;else hi=m;}return tt[lo]+(x-rc[lo])/((rc[hi]-rc[lo])||1)*(tt[hi]-tt[lo]);};
    }
    const nick=($('nick').value.trim()||shortName(dest.name)).slice(0,26),gen=++planGen;
    trip=cleanTrip({to:nick,full:dest.full,dest:[dest.lat,dest.lon],c,total:Math.max(.01,cum[cum.length-1]/MI),dur:rt.duration||1,mps:fin(rt.distance,1,1e8)&&rt.duration>0?rt.distance/rt.duration:undefined,stops:[],mi:0,mode:null,half:false,arrived:false,trav,ride});
    if(!trip)throw new Error('That route could not be used. Try again.');
    const rec=loadRecent().filter(p=>Math.abs(p.lat-dest.lat)+Math.abs(p.lon-dest.lon)>.0005);
    rec.unshift(cleanPlace({nick,name:dest.name,full:dest.full,lat:dest.lat,lon:dest.lon}));store.set('awty-recent',rec.slice(0,6));renderRecent();
    /* The parent's own saved spots on this route always come along. */
    const customs=loadSpots().map(sp=>{const n=nearest(ix,sp.lat,sp.lon,500);return n.off<=300?{...sp,n:sp.t,full:'',d:n.d,w:.5,c:true,sub:'custom',r:300}:null;}).filter(Boolean);
    ideas=[];touched=false;finding=true;trip.stops=cleanStops(customs.map(x=>({...x,m:x.d/MI})),trip.total);
    status('');showPreview();
    /* Stops fill in as each map service answers. Once the parent edits the list, it is left alone. */
    const apply=res=>{
      if(gen!==planGen||!trip||trip.mode)return;
      trip.lights=(res.lights||[]).filter(v=>fin(v,0,trip.total)).slice(0,300);
      if(touched){const have=new Set([...trip.stops,...ideas].map(x=>x.n+'|'+Math.round(x.m*10)));ideas.push(...cleanStops(res.stops.concat(res.ideas),trip.total).filter(x=>x.sub!=='game'&&!have.has(x.n+'|'+Math.round(x.m*10))));ideas.sort((a,b)=>a.m-b.m);ideas=ideas.slice(0,20);}
      else{trip.stops=cleanStops(res.stops,trip.total);ideas=cleanStops(res.ideas,trip.total);}
      showPreview(false);
    };
    const L=loadLikes();let found=null;
    repick=()=>{};
    try{found=await Finder.findStops(ix,rt.duration,{customs,adj:L.adj,nick:nickFinder(L),every:everyMi,timeAt,onUpdate:apply});}catch(e){found=null;}
    if(gen!==planGen)return;
    finding=false;
    if(found)apply(found);else showPreview(false);
    repick=()=>{if(found&&found.repick&&gen===planGen)apply(found.repick());};
    if(!found||found.failed)status('The landmark finder could not reach the map services, so only your own stops are shown. Try planning again in a minute, or add stops yourself.',true);
    else if(found.status&&found.status.tiles==='failed')status('Part of the landmark finder was busy, so there may be fewer stops than usual.');
    else if(found.status&&found.status.details==='failed')status('The stoplight and water tower finder was busy, so there is no stoplight game this time. Plan again later to try for it.');
  }catch(e){status(e.name==='AbortError'?'That took too long. Check the connection and try again.':(e.message||'Something went wrong. Try again.'),true);}
  syncPlan();
});
function fmtDur(s){const m=Math.max(1,Math.round(s/60));return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';}
let ideas=[],planIx=null,editIdx=-1,dlgPlace=null,dlgKind='heart',planGen=0,touched=false,finding=false,repick=()=>{};
/* "At least one stop every … miles": 1 to 20, normally 5. */
function everyMi(){const v=store.get('awty-every',5);return fin(v,1,20)?v:5;}
$('every').value=String(everyMi());
$('every').addEventListener('change',()=>{
  let v=parseFloat($('every').value);if(!Number.isFinite(v))v=5;v=Math.round(Math.max(1,Math.min(20,v))*10)/10;
  $('every').value=String(v);store.set('awty-every',v);
  if(trip&&!trip.mode&&!$('preview').hidden){if(touched)status('Your list has your changes, so the new spacing will apply next time you plan.');else repick();}
});
const PICS={heart:'Heart',home:'House',gas:'Gas',food:'Food',donut:'Donut',ice:'Ice cream',shop:'Store',park:'Park',barn:'Farm',field:'Fields',town:'Town',fun:'Fun place',bridge:'Bridge',lake:'Water',tower:'Tower',castle:'Castle',plane:'Airport',stadium:'Stadium',train:'Train',fire:'Fire truck',signal:'Stoplight',star:'Star'};
function stopRow(s,buttons){
  const li=el('li'),sp=el('span');
  const sub=[s.full&&s.full!==s.n?s.full:'',s.c?'your spot':'','mile '+Math.round(s.m)].filter(Boolean).join(' · ');
  sp.append(el('b',null,s.n),el('small',null,sub));li.append(icon(s.k),sp);
  /* Where is it? Opens the spot in the phone's map app so a parent can check it before the trip. */
  if(okLL(s.lat,s.lon)&&s.sub!=='game'){
    const a=el('a','x where','📍');a.href=`https://www.google.com/maps/search/?api=1&query=${s.lat.toFixed(6)},${s.lon.toFixed(6)}`;
    a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.setAttribute('aria-label','See '+s.n+' on a map');li.append(a);
  }
  buttons.forEach(([txt,label,fn])=>{const b=el('button','x',txt);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',fn);li.append(b);});
  return li;
}
function showPreview(scroll=true){
  $('preview').hidden=false;
  $('pvTitle').textContent='Trip to '+trip.to;
  const nl=(trip.lights||[]).length;
  $('pvMeta').textContent=`${Math.round(trip.total)} miles, about ${fmtDur(trip.dur)} of driving. `+(finding&&!trip.stops.length?'Looking for things to spot…':`${trip.stops.length} things to spot (at least one every ${everyMi()} mile${everyMi()===1?'':'s'})${finding?', still looking…':'.'} Tap 📍 to see one on a map, ✎ to rename it, × to drop it.`)+(nl?` Stoplight game: ${nl} stoplight${nl>1?'s':''} to count.`:'');
  const ol=$('pvStops');ol.replaceChildren();
  trip.stops.forEach((s,i)=>ol.append(stopRow(s,[
    ['✎','Edit '+s.n,()=>openDlg(i)],
    ['×','Remove '+s.n,()=>{touched=true;const [r]=trip.stops.splice(i,1);if(!r.c){ideas.push(r);ideas.sort((a,b)=>a.m-b.m);like(r.sub,-.5);}showPreview(false);}]
  ])));
  const il=$('pvIdeas');il.replaceChildren();
  ideas.forEach((s,i)=>il.append(stopRow(s,[['+','Add '+s.n,()=>{if(trip.stops.length>=MAXS)return;touched=true;ideas.splice(i,1);trip.stops.push(s);trip.stops.sort((a,b)=>a.m-b.m);like(s.sub,.5);showPreview(false);}]])));
  $('ideasBox').hidden=!ideas.length;
  if(scroll)$('preview').scrollIntoView({behavior:'smooth',block:'start'});
  if(!finding)prepVoice();else voiceLinesNote();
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
  $('spotSaveRow').hidden=!!(s&&!s.c&&(!s.sub||!okLL(s.lat,s.lon)));$('spotSave').checked=true;
  $('spotSaveText').textContent=s&&!s.c?'Remember this name for future trips':'Remember this spot for future trips';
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
    if(!s.c&&(t!==s.n||look!==s.look)){like(s.sub,.25);if($('spotSave').checked)rememberNick(s,t,look);}
    s.n=t;s.look=look;s.k=dlgKind;
  }else{
    if(!dlgPlace){$('dlgErr').textContent='Search for where it is, then pick it from the list.';return;}
    if(trip.stops.length>=MAXS){$('dlgErr').textContent='That is the most stops one trip can hold. Remove one first.';return;}
    const pr=project(planIx.c,planIx.cum,dlgPlace.lat,dlgPlace.lon,0,planIx.c.length);
    trip.stops.push({n:t,full:dlgPlace.name,k:dlgKind,m:Math.min(trip.total,pr.d/MI),look,w:.5,c:true,lat:dlgPlace.lat,lon:dlgPlace.lon});
    trip.stops.sort((a,b)=>a.m-b.m);
    if($('spotSave').checked)saveSpot({t,look,k:dlgKind,lat:dlgPlace.lat,lon:dlgPlace.lon});
  }
  touched=true;$('stopDlg').hidden=true;showPreview(false);
});
$('goBtn').addEventListener('click',()=>startTrip('gps'));
$('fakeBtn').addEventListener('click',()=>startTrip('fake'));

/* ---------- kids screen ---------- */
const sc=$('sc');
let tripGen=0,offHits=0,jumpHits=0,lastAccept=0,banner=null,lastProj=null,still=null,curO=0;
const LEAD=150/5280;
let gpsMps=0,lastSpeak=0,arriveHits=0,ST=[],TOT=1,G=null,sx=1,mi=0,target=0,mode='gps',playing=false,fspd=0,arrived=false,watchId=null,moving=false,lastFix=0,wake=null,hudKey='',sound=store.get('awty-sound',true),saveT=0,lastT=0;
const FAKE=[180,60,20];
const EDGE=10; /* miles from the planned road that reach the edge of the screen */
const curDet=()=>{const d=trip&&trip.dets&&trip.dets[trip.dets.length-1];return d&&d.to==null?d:null;};

function startTrip(m){
  trip.mode=m;trip.mi=0;trip.ls=0;trip.dets=[];trip.stops.forEach(x=>{x.sd=false;x.seen=false;});trip.half=false;trip.almost=false;trip.arrived=false;trip.trav=trav;trip.ride=ride;
  store.set('awty-trip',trip);
  enterKids(true);
}
/* Stops a detour went past without getting within a mile are "missed": faded, not counted. */
function layoutTrip(){
  if(!Array.isArray(trip.dets))trip.dets=[];
  trip.cum=cumOf(trip.c);TOT=Math.max(.1,trip.total);
  trip.stops.forEach(s=>{s.J=s.m;s.skip=!s.seen&&trip.dets.some(d=>s.m>d.from+1e-6&&s.m<(d.to==null?d.amax:d.to)-1e-6);});
  ST=[{n:'Start',k:'home',J:0,m:0},...trip.stops.filter(s=>!s.skip&&s.m<TOT),{n:trip.to,k:'goal',J:TOT,m:TOT}];
  /* Call out each stop about 150 feet before it, and keep its banner up a little after. */
  for(let i=1;i<ST.length-1;i++){ST[i].wb=LEAD;ST[i].wa=Math.min(.15,Math.max(.05,(ST[i+1].J-ST[i].J)*.5));}
  PKS=pickups();hudKey='';
}
let PKS=new Map();
const skipSig=()=>trip.stops.map(s=>s.skip?1:0).join('');
function enterKids(fresh){
  mode=trip.mode;mi=target=trip.mi||0;arriveHits=0;arrived=!!trip.arrived;trav=trip.trav||trav;ride=trip.ride||ride;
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
  prepVoice();
  if(fresh)speak(startLine());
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
  const now=Date.now();lastLoc=[lat,lon];lastFix=now;moving=(speed||0)>1.5;gpsMps=fin(speed,0,90)?speed:0;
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
  /* Lots of stops (a stop every mile or two): full pictures only for the next few, small dots for the rest. */
  const roadPx=G.main.L,dense=drawn.length-2>Math.floor(roadPx/(1.3*r+12)),focus=new Set();
  G.dense=dense;G.denseNx=nextIdx();
  if(dense){let prev=null;for(let i=Math.max(1,G.denseNx);i<ST.length-1&&focus.size<4;i++){const st=ST[i];if(prev&&(st.J-prev.J)/TOT*roadPx<(tall?1.3*r:Math.max(1.3*r,90)))continue;focus.add(st);prev=st;}}
  let prevSide=0,prevY=-1e9,prevX=-1e9,flip=1;
  const B=drawn.map((st,i)=>{
    const last=i===drawn.length-1,p=mainAt(st.m);
    if(dense&&i>0&&!last&&!focus.has(st))return {st,p,cx:p.x,cy:p.y,lx:0,ly:0,anc:'middle',rad:Math.max(5,r*.3),name:'',w:0,lab:false,dot:true};
    const rad=last?R:r;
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
  /* Dots never sit on top of each other or a picture: one that would moves off to the side of the road, on a little post. */
  if(dense){
    const placed=B.filter(b=>!b.dot).map(b=>[b.cx,b.cy,b.rad+6]);
    B.forEach(b=>{
      if(!b.dot)return;
      const R0=b.rad+2.5,len=Math.hypot(b.p.dx,b.p.dy)||1,nx=-b.p.dy/len,ny=b.p.dx/len,step=2*R0+4;
      /* Try the road itself, then further and further to either side; if nothing is clear, take the roomiest spot. */
      let best=null;
      for(const k of [0,1,-1,2,-2,3,-3,4,-4,5,-5]){
        const x=Math.max(R0+2,Math.min(W-R0-2,b.p.x+nx*k*step)),y=Math.max(R0+2,Math.min(H-R0-2,b.p.y+ny*k*step));
        const room=Math.min(...placed.map(([px,py,pr])=>Math.hypot(px-x,py-y)-pr-R0-2),1e9);
        if(!best||room>best.room)best={x,y,k,room};
        if(room>=0)break;
      }
      b.cx=best.x;b.cy=best.y;b.off=best.k!==0;
      placed.push([b.cx,b.cy,R0]);
    });
  }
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
  B.forEach(b=>{if(!b.dot||b.off)h+=`<line class="post${b.st.skip?' skip':''}" x1="${f1(b.p.x)}" y1="${f1(b.p.y)}" x2="${f1(b.cx)}" y2="${f1(b.cy)}"/>`;});
  const d='M'+pts.map(q=>f1(q[0])+' '+f1(q[1])).join('L');
  h+=`<path class="re" d="${d}" stroke-width="${f1(rw+6)}"/><path class="rd" d="${d}" stroke-width="${f1(rw)}"/><path class="rc" d="${d}"/><path id="trail" class="tr" d="${d}" stroke-width="${f1(rw*.42)}" stroke-dasharray="0 ${f1(G.main.L+20)}"/><g id="sides"></g>`;
  B.forEach((b,i)=>{
    if(b.dot){h+=`<g transform="translate(${f1(b.cx)},${f1(b.cy)})"><g class="bd dot${b.st.skip?' skip':''}" id="bd${i}"><circle class="ring" r="${f1(b.rad+2.5)}"/><circle class="face" r="${f1(b.rad)}"/></g></g>`;return;}
    const k=(b.rad/24*.92).toFixed(3),sk=(b.rad/24*.95).toFixed(3),mid=b.st!==ST[0]&&b.st!==ST[ST.length-1];
    h+=`<g transform="translate(${f1(b.cx)},${f1(b.cy)})"><g class="bd${b.st.skip?' skip':''}" id="bd${i}"><circle class="ring" r="${f1(b.rad+4)}"/><circle class="face" r="${f1(b.rad)}"/><use href="#i-${KINDS.has(b.st.k)?b.st.k:'town'}" transform="translate(0,${f1(b.rad*.06)}) scale(${k})"/>${mid?`<use class="star" href="#star" transform="translate(${f1(b.rad*.8)},${f1(-b.rad*.8)}) scale(${sk})"/>`:''}</g></g>`;
  });
  B.forEach((b,i)=>{if(b.lab)h+=`<text class="lb${b.st.skip?' skip':''}" id="lb${i}" x="${f1(b.lx)}" y="${f1(b.ly)}" text-anchor="${b.anc}"></text>`;});
  const rd=aboard(PKS,mi);G.nRiders=rd.length;
  h+=`<g id="tv"><g class="bob" id="tvb">${ride==='jeep'?jeepSvg(trav,rd,-1):`<use href="#t-${DRIVERS.includes(trav)?trav:'dino'}"/>`}</g></g>`;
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
/* Where the car really is now: the last GPS fix is a moment old, so move it ahead by the current speed. */
function nowMi(){
  if(mode!=='gps')return mi;
  const age=Math.min(3,(Date.now()-lastFix)/1000+.5);
  return Math.min(TOT,Math.max(mi,target+Math.min(.08,gpsMps/MI*age)));
}
function lookIdx(){
  const det=curDet();if(det&&curO>.3)return -1;const at=nowMi();
  for(let i=1;i<ST.length-1;i++){if(ST[i].seen)continue;const g=ST[i].J-at;if(g<=ST[i].wb&&g>-ST[i].wa)return i;}return -1;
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
  if(G.dense&&nx!==G.denseNx){build();return;}
  if(ride==='jeep'){const rd=aboard(PKS,mi);if(rd.length!==G.nRiders){$('tvb').innerHTML=jeepSvg(trav,rd,rd.length>G.nRiders?rd.length-1:-1);G.nRiders=rd.length;}}
  ST.forEach((st,i)=>{
    let c='bd';
    if(doneAt(st,i))c+=' done';else if(i===nx)c+=' next';
    if(i===lk)c+=' near';
    if(G.cls[i]!==c&&G.bd[i]){G.bd[i].setAttribute('class',c);G.cls[i]=c;}
  });
  const left=Math.max(0,TOT-mi+(det?curO:0)),secs=left*MI/trip.mps,mins=Math.ceil(secs/60);
  const ban=banner&&Date.now()<banner.until?banner:null,pit=det&&det.pitNow;
  const NL=(trip.lights||[]).length,passed=NL?trip.lights.filter(v=>mi>=v-.005).length:0;
  const key=[nx,lk,nx>0?fmtMi(ST[nx].J-mi):0,mins,arrived,ban&&ban.kick,pit,passed].join('|');
  if(key===hudKey)return;
  hudKey=key;
  $('stars').textContent=ST.filter((s,i)=>i>0&&i<LAST&&doneAt(s,i)).length+' of '+(ST.length-2);
  $('lightPill').hidden=!NL;if(NL)$('lights').textContent=passed+' of '+NL;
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

/* One voice at a time: a new line waits for the one being said to finish instead of cutting it off.
   A line that would come too late (the spot is already behind us) is dropped; opt.skip lines are only said if it's quiet. */
let talk=null,talkId=0;const sayQ=[];
const talking=()=>!!talk&&Date.now()<talk.until;
function speak(text,force,opt={}){
  if(!sound&&!force)return;
  if(force){sayQ.length=0;hush();startTalk(text);return;}
  if(talking()){if(!opt.skip)sayQ.push({text,at:Date.now(),max:opt.max||12000});return;}
  startTalk(text);
}
function hush(){talk=null;Voice.stop();try{speechSynthesis.cancel();}catch(e){}}
function talkDone(id){if(!talk||talk.id!==id)return;talk=null;setTimeout(nextTalk,350);}
function nextTalk(){if(talking())return;while(sayQ.length){const q=sayQ.shift();if(Date.now()-q.at<=q.max){startTalk(q.text);return;}}}
function startTalk(text){
  lastSpeak=Date.now();
  const id=++talkId,V0=loadVoice(),words=text.split(/\s+/).length;
  /* A safety net in case the phone never says it finished. */
  talk={id,until:Date.now()+(words*380+1500)/Math.min(1,V0.rate||1)};
  if(V0.engine==='heart'){const sec=Voice.play(text,kSpeed(V0.rate),()=>talkDone(id));if(sec){try{speechSynthesis.cancel();}catch(e){}talk.until=Date.now()+sec*1000+1500;return;}}
  Voice.stop();
  if(!('speechSynthesis' in window)){talk=null;return;}
  try{
    speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text),v=findVoice(V0);
    if(v)try{u.voice=v;u.lang=v.lang;}catch(e){}
    u.rate=V0.rate;u.pitch=V0.pitch;u.onend=u.onerror=()=>talkDone(id);speechSynthesis.speak(u);
  }catch(e){talk=null;}
}
function events(){
  const lk=lookIdx();
  if(talk&&Date.now()>=talk.until){talk=null;nextTalk();}
  if(lk>0&&!ST[lk].sd){ST[lk].sd=true;speak(stopLine(ST[lk],PKS),false,{max:10000});}
  /* Stoplight game: call out each light just before we reach it, unless lights come too thick and fast. */
  const LT=trip.lights||[];
  const at=nowMi();
  while((trip.ls|0)<LT.length&&at>=LT[trip.ls|0]-LEAD){
    const i=trip.ls|0,L=LT[i];trip.ls=i+1;
    if(!curDet()&&at<=L+.02&&(i===0||L-LT[i-1]>.3)&&Date.now()-lastSpeak>6000)speak(`Stoplight number ${i+1}! Is it red or green?`,false,{skip:true});
  }
  if(!trip.half&&TOT>3&&mi>=TOT/2&&mi<TOT*.9){trip.half=true;speak("We're halfway there!");}
  if(!trip.almost&&!arrived&&!curDet()&&TOT>1&&TOT-mi<=.3&&lookIdx()<0){trip.almost=true;speak(`Almost there! Look for ${trip.to}!`);}
  if(!arrived&&mi>=TOT-.001){
    arrived=trip.arrived=true;playing=false;$('arrive').hidden=false;confetti();speak(arriveLine(),false,{max:30000});store.set('awty-trip',trip);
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
let downAt=0,hintT=null;
gear.addEventListener('pointerdown',e=>{e.preventDefault();downAt=Date.now();try{gear.setPointerCapture(e.pointerId);}catch(x){}gear.classList.add('holding');holdT=setTimeout(()=>{$('gearHint').hidden=true;openMenu();},900);});
['pointerup','pointercancel'].forEach(ev=>gear.addEventListener(ev,e=>{clearTimeout(holdT);gear.classList.remove('holding');
  /* A quick tap: tell grown-ups how to get in (kids can't end the trip by tapping). */
  if(e.type==='pointerup'&&Date.now()-downAt<850&&$('menu').hidden){$('gearHint').hidden=false;clearTimeout(hintT);hintT=setTimeout(()=>{$('gearHint').hidden=true;},3500);}}));
gear.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openMenu();}});
gear.addEventListener('contextmenu',e=>e.preventDefault());
$('closeMenu').addEventListener('click',()=>{$('menu').hidden=true;});
$('sound').addEventListener('change',e=>{sound=e.target.checked;store.set('awty-sound',sound);if(!sound){sayQ.length=0;hush();}});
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
  try{['awty-recent','awty-trip','awty-spots','awty-likes','awty-voice','awty-every'].forEach(k=>localStorage.removeItem(k));}catch(e){}renderVoices();$('every').value='5';
  Voice.prepare([],1);
  clearArmed=false;b.textContent='Erase saved places, spots and trips';trip=null;$('preview').hidden=true;renderRecent();showResume();status('Saved places, spots and trips erased from this phone.');
});
renderRecent();showResume();
const saved=loadTrip();
if(saved&&saved.mode&&!saved.arrived){trip=saved;enterKids(false);}
}
