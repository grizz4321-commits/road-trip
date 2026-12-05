'use strict';
/* TEMPORARY TEST PAGE: fakes GPS to drive a planned route with a side trip (for example a gas stop).
   Places come from the address bar (#s=lat,lon&e=lat,lon&g=lat,lon&j=lat,lon&q=destination text);
   nothing personal is stored in this file. */
(function(){
const P=new URLSearchParams(location.hash.slice(1)),ll=k=>(P.get(k)||'').split(',').map(Number);
const S=ll('s'),E=ll('e'),G=ll('g'),JCT=ll('j'),Q=P.get('q')||'';
let pos={lat:S[0],lon:S[1],speed:0},watchers=[],appOsrm=0,phase='setup',banners=0;
const mk=()=>({coords:{latitude:pos.lat,longitude:pos.lon,accuracy:8,speed:pos.speed},timestamp:Date.now()});
Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
  getCurrentPosition(ok){setTimeout(()=>ok(mk()),200);},
  watchPosition(ok){watchers.push(ok);setTimeout(()=>ok(mk()),300);return watchers.length;},
  clearWatch(){}
}});
const realFetch=window.fetch.bind(window);
window.fetch=(u,o)=>{if(String(u).includes('project-osrm')){appOsrm++;note('app asked for a new route (#'+appOsrm+')');}return realFetch(u,o);};
const lines=[];let box,pre;
function note(t){lines.push(`${new Date().toTimeString().slice(0,8)} [${phase}] ${t}`);if(box){box.textContent=lines.slice(-5).join('\n');pre.textContent=lines.join('\n');}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hav=(a,b)=>{const R=6371008,t=Math.PI/180,dl=(b[0]-a[0])*t,dn=(b[1]-a[1])*t,h=Math.sin(dl/2)**2+Math.cos(a[0]*t)*Math.cos(b[0]*t)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));};
const cumOf=c=>{const o=[0];for(let i=1;i<c.length;i++)o[i]=o[i-1]+hav(c[i-1],c[i]);return o;};
const ptAt=(c,cum,d)=>{let i=1;while(i<c.length-1&&cum[i]<d)i++;const u=Math.max(0,Math.min(1,(d-cum[i-1])/((cum[i]-cum[i-1])||1)));return [c[i-1][0]+(c[i][0]-c[i-1][0])*u,c[i-1][1]+(c[i][1]-c[i-1][1])*u];};
async function route(a,b){const j=await (await realFetch(`https://router.project-osrm.org/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`,{credentials:'omit'})).json();return j.routes[0].geometry.coordinates.map(p=>[p[1],p[0]]);}
const emit=()=>watchers.forEach(w=>{try{w(mk());}catch(e){note('error '+e.message);}});
async function drive(c,speed,maxM){const cum=cumOf(c),L=Math.min(cum[cum.length-1],maxM||1e9);let d=0;while(d<L){const sp=speed(d,L);d=Math.min(L,d+sp);const p=ptAt(c,cum,d);pos={lat:p[0],lon:p[1],speed:sp};emit();await sleep(1000);}}
const $=id=>document.getElementById(id);
async function waitFor(fn,ms=90000){const t=Date.now();while(Date.now()-t<ms){if(fn())return true;await sleep(300);}return false;}
let lastKick='',lastNote='';
setInterval(()=>{const k=$('footKick')?.textContent||'',gn=$('gpsNote'),n=gn&&!gn.hidden?gn.textContent:'';
  if(k==='New road!'&&lastKick!=='New road!'){banners++;note('KIDS SEE "New road!" banner (#'+banners+')');}
  if(n!==lastNote)note('tag on screen: '+(n||'(none)'));lastKick=k;lastNote=n;},400);
window.addEventListener('DOMContentLoaded',async()=>{
  box=document.createElement('div');Object.assign(box.style,{position:'fixed',left:'4px',right:'4px',bottom:'4px',zIndex:99,font:'11px/1.3 monospace',background:'#000c',color:'#0f0',whiteSpace:'pre-wrap',padding:'4px',pointerEvents:'none'});
  pre=document.createElement('pre');pre.id='simlog';pre.hidden=true;document.body.append(box,pre);
  if(S.length<2||E.length<2||G.length<2||JCT.length<2||!Q){note('missing places in the address bar');return;}
  try{localStorage.clear();}catch(e){}
  note('planning the trip');
  $('destQ').value=Q;$('destForm').requestSubmit();
  await waitFor(()=>document.querySelector('#destRes button'));document.querySelector('#destRes button').click();
  $('nick').value='Destination';$('planBtn').click();
  await waitFor(()=>!$('preview').hidden,120000);
  note('stops picked: '+[...document.querySelectorAll('#pvStops li b')].map(b=>b.textContent).join(', '));
  const main=await route(S,E),mcum=cumOf(main);
  let ji=0,best=1e9;main.forEach((p,i)=>{const d=hav(p,JCT);if(d<best){best=d;ji=i;}});
  const p0=ptAt(main,mcum,mcum[ji]-3000);
  pos={lat:p0[0],lon:p0[1],speed:20};
  $('goBtn').click();phase='on route';note('trip started, 3 km before the turn-off');
  await sleep(3000);emit();await sleep(2000);
  const toGas=await route(p0,G);
  phase='to gas';await drive(toGas,(d,L)=>L-d<700?9:22);
  phase='getting gas';note('parked at the gas station for 150 s');pos.speed=0;
  for(let i=0;i<150;i++){emit();await sleep(1000);}
  const after=await route(G,E);
  phase='after gas';note('leaving the gas station');await drive(after,(d)=>d<500?9:22,9000);
  phase='done';note(`finished. app route requests: ${appOsrm}, "New road" banners: ${banners}. Footer: ${$('footKick').textContent} / ${$('footName').textContent}`);
});
})();
